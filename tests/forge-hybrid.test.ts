import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { GOLDEN_QUESTIONS } from "../lib/datasets/golden";
import { retrievable, scoreGolden, summarise } from "../lib/datasets/goldenEval";
import { HANDBOOK_DOCS } from "../lib/datasets/handbook";
import { handbookEngine, type PipelineConfig } from "../lib/datasets/handbookPipeline";
import { dateInQuestion, inForceOn, lsaModel, lsaScores, rrf, tfidfModel, tfidfScores } from "../lib/solvers/denseRetrieval";
import { mcnemar } from "../lib/solvers/prompting";
import { bm25Index, bm25Scores, chunkStructure, contentTokens, indexedText } from "../lib/solvers/retrieval";

const python = findPython() as string;
const LAB = join(process.cwd(), "content/labs/forge-hybrid");
const lesson = readFileSync(join(LAB, "lesson.md"), "utf8");

/** Runs Python with the Lab reference loaded; `script` reads JSON from stdin and prints JSON. */
function runReference(script: string, input: unknown): unknown {
  const prelude = `import json, sys\nexec(open(${JSON.stringify(join(LAB, "reference/solution.py"))}).read())\ninp = json.load(sys.stdin)\n`;
  const r = spawnSync(python, ["-I", "-c", prelude + script], { input: JSON.stringify(input), encoding: "utf8", timeout: 120_000, maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

const worst = (got: readonly number[], want: readonly number[]) => Math.max(...got.map((x, i) => Math.abs(x - want[i])));

describe("forge-hybrid Lab agrees with the A2 solver (lib/solvers/denseRetrieval.ts) on the whole handbook", () => {
  const chunks = HANDBOOK_DOCS.flatMap((d) => chunkStructure(d, 120));
  const tokens = chunks.map((c) => contentTokens(indexedText(c)));
  const questions = retrievable(GOLDEN_QUESTIONS).filter((q) => q.split === "test");
  const queries = questions.map((q) => contentTokens(q.question));
  const index = bm25Index(tokens);
  const today = "2026-12-01";
  const allowed = questions.map((q) => {
    const live = inForceOn(HANDBOOK_DOCS, dateInQuestion(q.question) ?? today);
    return chunks.flatMap((c, i) => (live.has(c.doc) ? [i] : []));
  });
  const out = runReference(
    `docs, qs, lexical = inp["docs"], inp["queries"], inp["lexical"]
vocab, idf = fit_tfidf(docs)
X, Q = tfidf_matrix(vocab, idf, docs), tfidf_matrix(vocab, idf, qs)
live = [set(a) for a in inp["allowed"]]
n = len(docs)
res = {"terms": len(vocab), "tfidf": cosine_scores(Q, X).tolist(), "lsa": {}, "energy": {}, "ranked": {}}
for dims in (100, 200):
    C, energy = fit_lsa(X, dims)
    res["energy"][dims] = energy
    res["lsa"][dims] = cosine_scores(embed(C, Q), embed(C, X)).tolist()
R = res["ranked"]
R["bm25"] = [top_k(s, n) for s in lexical]
R["lsa"] = [top_k(s, n) for s in res["lsa"][200]]
R["hybrid"] = [hybrid_search(b, d, n) for b, d in zip(lexical, res["lsa"][100])]
R["bm25 dated"] = [top_k(s, n, a) for s, a in zip(lexical, live)]
R["hybrid dated"] = [hybrid_search(b, d, n, allowed=a) for b, d, a in zip(lexical, res["lsa"][100], live)]
print(json.dumps(res))`,
    { docs: tokens, queries, lexical: queries.map((q) => bm25Scores(index, q)), allowed },
  ) as { terms: number; tfidf: number[][]; lsa: Record<string, number[][]>; energy: Record<string, number>; ranked: Record<string, number[][]> };
  const engine = handbookEngine(chunks, HANDBOOK_DOCS);

  it("same TF-IDF cosines, LSA cosines and energy", () => {
    const tfidf = tfidfModel(tokens);
    expect(out.terms).toBe(tfidf.idf.length);
    queries.forEach((q, i) => expect(worst(out.tfidf[i], tfidfScores(tfidf, q))).toBeLessThan(1e-12));
    for (const dims of [100, 200]) {
      const model = engine.lsa(dims);
      expect(out.energy[dims]).toBeCloseTo(model.energy, 9);
      queries.forEach((q, i) => expect(worst(out.lsa[dims][i], lsaScores(model, q)), `${dims} dims, ${questions[i].id}`).toBeLessThan(1e-7));
    }
    expect(lesson).toContain(`${chunks.length} sections and ${out.terms.toLocaleString("en-US")} distinct terms`);
    expect(lesson).toContain(`100 dimensions keep ${Math.round(out.energy[100] * 100)}% of the energy and 200 keep ${Math.round(out.energy[200] * 100)}%`);
  });

  const versions = { today };
  const ROWS: { row: string; key: string; config: PipelineConfig }[] = [
    { row: "BM25", key: "bm25", config: { retriever: "bm25", dims: 100 } },
    { row: "LSA, 200 dimensions", key: "lsa", config: { retriever: "lsa", dims: 200 } },
    { row: "BM25 + LSA, fused", key: "hybrid", config: { retriever: "hybrid", dims: 100 } },
    { row: "BM25, version filter", key: "bm25 dated", config: { retriever: "bm25", dims: 100, versions } },
    { row: "Fused, version filter", key: "hybrid dated", config: { retriever: "hybrid", dims: 100, versions } },
  ];
  const score = (rankings: readonly number[][], k: number) => {
    const at = new Map(questions.map((q, i) => [q.question, rankings[i]]));
    return scoreGolden(chunks, (q) => at.get(q)!, questions, { k });
  };

  ROWS.forEach(({ row, key, config }) => {
    it(`${row}: same first ten results as the pipeline, and the lesson's table row`, () => {
      questions.forEach((q, i) => expect(out.ranked[key][i].slice(0, 10), q.id).toEqual(engine.rank(q.question, config).slice(0, 10)));
      const sum = summarise(score(out.ranked[key], 5));
      const first = summarise(score(out.ranked[key], 1)).complete;
      expect(lesson).toContain(`| ${row} | ${sum.recall.toFixed(2)} | ${sum.mrr.toFixed(2)} | ${first.toFixed(2)} |`);
    });
  });

  it("the lesson's comparison of first places", () => {
    const pass = (key: string) => score(out.ranked[key], 1).map((s) => s.complete === 1);
    const m = mcnemar(pass("bm25"), pass("hybrid"));
    expect(lesson).toContain(`fusion gains ${m.bOnly} questions and loses ${m.aOnly} (exact McNemar p = ${m.pValue.toFixed(3)})`);
    expect(lesson).toContain(`${questions.length} held-out questions`);
  });
});

describe("numbers quoted in the lesson", () => {
  it("the car and auto example", () => {
    const docs = [...lesson.matchAll(/^\d\. `(.+)`$/gm)].map((m) => m[1].split(" "));
    expect(docs).toHaveLength(6);
    const tfidf = tfidfModel(docs);
    expect(tfidfScores(tfidf, ["car"])[3]).toBe(0);
    for (const row of lesson.matchAll(/^\| (\d) \| (-?\d\.\d\d) \| (-?\d\.\d\d) \|$/gm)) {
      const s = lsaScores(lsaModel(tfidf, Number(row[1])), ["car"]);
      expect([row[2], row[3]], `${row[1]} dimensions`).toEqual([s[3], s[2]].map((x) => (Math.abs(x) < 0.005 ? 0 : x).toFixed(2)));
    }
    expect([...lesson.matchAll(/^\| \d \| -?\d\.\d\d \|/gm)]).toHaveLength(4);
    expect(lsaScores(lsaModel(tfidf, 2), ["car"])[5]).toBeCloseTo(0, 9);
  });

  it("the fusion example", () => {
    expect(rrf([[0, 1], [2, 1]])).toEqual([1, 0, 2]);
    expect(rrf([[0, 1], [2, 1]], 0)).toEqual([0, 1, 2]);
    expect(lesson).toContain(`2/62 = ${(2 / 62).toFixed(4)}`);
    expect(lesson).toContain(`1/61 = ${(1 / 61).toFixed(4)}`);
  });
});
