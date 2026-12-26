import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { GOLDEN_QUESTIONS, relevantUnits } from "../lib/datasets/golden";
import { retrievable, scoreGolden, summarise } from "../lib/datasets/goldenEval";
import { HANDBOOK_DOCS } from "../lib/datasets/handbook";
import {
  bm25Idf, bm25Index, bm25Scores, bm25Tf, chunkFixed, chunkSentences, contentTokens, indexedText, rankPositive, textUnits, withTitles, type Chunk, type SourceDoc,
} from "../lib/solvers/retrieval";

const python = findPython() as string;
const LAB = join(process.cwd(), "content/labs/forge-bm25");
const lesson = readFileSync(join(LAB, "lesson.md"), "utf8");

/** Runs Python with the Lab reference loaded; `script` reads JSON from stdin and prints JSON. */
function runReference(script: string, input: unknown): unknown {
  const prelude = `import json, sys\nexec(open(${JSON.stringify(join(LAB, "reference/solution.py"))}).read())\n`;
  const r = spawnSync(python, ["-I", "-c", prelude + script], { input: JSON.stringify(input), encoding: "utf8", timeout: 120_000, maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

const dev = GOLDEN_QUESTIONS.filter((q) => q.split === "dev");
const questions = retrievable(dev);
const PIPELINES: { row: string; chunk: (d: SourceDoc) => Chunk[] }[] = [
  { row: "30 words, no overlap", chunk: (d) => chunkFixed(d, 30) },
  { row: "30 words, overlap 15", chunk: (d) => chunkFixed(d, 30, 15) },
  { row: "whole sentences, up to 30", chunk: (d) => chunkSentences(d, 30) },
];

type Run = { chunks: [string, number, number][]; scores: number[][]; ranked: number[][]; recall: number[]; mrr: number };

describe("forge-bm25 Lab agrees with the A2 solver (lib/solvers/retrieval.ts) on the whole handbook", () => {
  const out = runReference(
    `inp = json.load(sys.stdin)
docs, qs = inp["docs"], inp["questions"]
res = {"units": [text_units(d["body"]) for d in docs], "tokens": [tokenize(d["body"]) for d in docs], "runs": []}
chunkers = [lambda t: chunk_fixed(t, 30), lambda t: chunk_fixed(t, 30, 15), lambda t: pack_units(t, text_units(t), 30)]
for chunker in chunkers:
    chunks = [(d["id"], s, e, d["title"] + "\\n" + d["body"][s:e]) for d in docs for s, e in chunker(d["body"])]
    index = build_index([tokenize(c[3]) for c in chunks])
    spans = [c[:3] for c in chunks]
    ranked = [search(index, tokenize(q["text"]), len(chunks)) for q in qs]
    stated = [stated_facts(spans, [[tuple(p) for p in f] for f in q["facts"]]) for q in qs]
    res["runs"].append({
        "chunks": spans, "ranked": ranked, "scores": [bm25_scores(index, tokenize(q["text"])) for q in qs],
        "recall": [recall_at_k(r, s, len(q["facts"]), 5) for r, s, q in zip(ranked, stated, qs)],
        "mrr": mean_reciprocal_rank(ranked, stated)})
print(json.dumps(res))`,
    {
      docs: HANDBOOK_DOCS.map((d) => ({ id: d.id, title: d.title, body: d.body })),
      questions: questions.map((q) => ({ text: q.question, facts: relevantUnits(q).map((ps) => ps.map((p) => [p.doc, p.start, p.end])) })),
    },
  ) as { units: [number, number][][]; tokens: string[][]; runs: Run[] };

  it("the given helpers are the solver's tokenizer and unit splitter", () => {
    HANDBOOK_DOCS.forEach((d, i) => {
      expect(out.units[i], d.id).toEqual(textUnits(d.body).map((u) => [u.start, u.end]));
      expect(out.tokens[i], d.id).toEqual(contentTokens(d.body));
    });
  });

  PIPELINES.forEach(({ row, chunk }, p) => {
    it(`${row}: same chunks, scores, rankings and metrics, and the lesson's table row`, () => {
      const run = out.runs[p];
      const chunks = withTitles(HANDBOOK_DOCS.flatMap(chunk), HANDBOOK_DOCS);
      expect(run.chunks).toEqual(chunks.map((c) => [c.doc, c.start, c.end]));
      const index = bm25Index(chunks.map((c) => contentTokens(indexedText(c))));
      const rank = (q: string) => rankPositive(bm25Scores(index, contentTokens(q)));
      questions.forEach((q, i) => {
        const want = bm25Scores(index, contentTokens(q.question));
        expect(Math.max(...want.map((s, c) => Math.abs(s - run.scores[i][c]))), q.id).toBeLessThan(1e-9);
        expect(run.ranked[i], q.id).toEqual(rank(q.question));
      });
      const scores = scoreGolden(chunks, rank, questions, { k: 5 });
      scores.forEach((s, i) => expect(run.recall[i], s.id).toBeCloseTo(s.recall, 12));
      const sum = summarise(scores);
      expect(run.mrr).toBeCloseTo(sum.mrr, 12);
      expect(lesson).toContain(`| ${row} | ${sum.cut.toFixed(2)} | ${sum.recall.toFixed(2)} |`);
    });
  });
});

describe("numbers quoted in the lesson", () => {
  it("question counts", () => {
    expect(lesson).toContain(`(${dev.length} practice questions, ${questions.length} of them answerable from it;`);
  });

  it("idf and saturation", () => {
    const [a, b, c] = [1, 2, 3].map((df) => bm25Idf(3, df).toFixed(2));
    expect(lesson).toContain(`df = 1, 2 and 3 give ${a}, ${b} and ${c}`);
    const tf = [1, 2, 3, 10].map((n) => bm25Tf(n, 1, 1).toFixed(2));
    expect(lesson).toContain(`counts of 1, 2, 3 and 10 are worth ${tf.slice(0, 3).join(", ")} and ${tf[3]}`);
  });

  it("the three-document example", () => {
    const docs = [...lesson.matchAll(/^\d\. `(.+)`$/gm)].map((m) => m[1]);
    expect(docs).toHaveLength(3);
    const s = bm25Scores(bm25Index(docs.map(contentTokens)), contentTokens("travel visa"));
    expect(s[0]).toBe(0);
    expect(lesson).toContain(`document 2 scores ${s[1].toFixed(2)} and document 3 scores ${s[2].toFixed(2)}`);
  });
});
