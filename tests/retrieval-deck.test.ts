import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { RETRIEVAL_DECK } from "../lib/cards/samples";
import { GOLDEN_QUESTIONS, type GoldenQuestion } from "../lib/datasets/golden";
import { retrievable, scoreGolden, summarise, type Cutoff } from "../lib/datasets/goldenEval";
import { HANDBOOK_DOCS } from "../lib/datasets/handbook";
import { handbookEngine, type PipelineConfig } from "../lib/datasets/handbookPipeline";
import { LABS } from "../lib/labs/catalog";
import { RETRIEVAL_LESSONS } from "../lib/lessons/lessons";
import { LOOPS, SKILLS, scoreSkill } from "../lib/readiness/readiness";
import * as A from "../lib/solvers/ann";
import { inForceOn, lsaModel, lsaScores, rrf, tfidfModel } from "../lib/solvers/denseRetrieval";
import { mcnemar } from "../lib/solvers/prompting";
import * as R from "../lib/solvers/retrieval";

type Card = { choices?: string[]; answer?: number | number[]; answers?: number[] };
const byId = (id: string) => RETRIEVAL_DECK.cards.find((c) => c.id === id) as unknown as Card;
const predict = (id: string) => { const c = byId(id); return c.choices![c.answer as number]; };
const nums = (s: string) => (s.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
const derive = (id: string) => byId(id).answers!;
const r = (v: number, p = 2) => Math.round(v * 10 ** p) / 10 ** p;
const section = (id: string, heading: string) => RETRIEVAL_LESSONS.find((l) => l.id === id)!.sections.find((s) => s.heading === heading)!;
const doc = (body: string): R.SourceDoc => ({ id: "d", title: "D", body });
const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(" ");
const pValue = (lost: number, won: number) => mcnemar([...Array<boolean>(lost).fill(true), ...Array<boolean>(won).fill(false)], [...Array<boolean>(lost).fill(false), ...Array<boolean>(won).fill(true)]).pValue;

describe("ANN solvers", () => {
  const points = [[0, 0], [1, 0], [0, 2], [9, 9], [8, 9]], centroids = [[0, 0], [9, 9]];
  it("IVF with every list open is exact search; with one it stays inside that list", () => {
    const cells = A.ivfAssign(centroids, points);
    expect(cells).toEqual([0, 0, 0, 1, 1]);
    expect(A.ivfSearch(centroids, cells, points, [5, 5], 2, 3).ids).toEqual(A.nearest(points, [5, 5], 3));
    expect(A.ivfSearch(centroids, cells, points, [0.4, 0], 1, 5)).toEqual({ ids: [0, 1, 2], scanned: 3 });
  });
  it("PQ distance is the exact distance to the decoded vector", () => {
    const books = [[[0, 0], [4, 4]], [[0, 0], [2, 6]]];
    expect(A.pqEncode(books, [3.5, 4.2, 0.3, 0.1])).toEqual([1, 0]);
    expect(A.pqDistance(books, [4, 3, 1, 0], [1, 0])).toBe(A.sqDist([4, 3, 1, 0], [4, 4, 0, 0]));
    expect(() => A.pqEncode(books, [1, 2, 3])).toThrow(RangeError);
  });
  it("rejects bad input", () => {
    expect(() => A.nearest(points, [0, 0], 0)).toThrow(RangeError);
    expect(() => A.sqDist([1], [1, 2])).toThrow(RangeError);
    expect(() => A.expectedAfterFilter(40, 1.1)).toThrow(RangeError);
  });
});

describe("Retrieval Reef deck agrees with the solvers", () => {
  it("has enough unique cards, and every topic has a lesson", () => {
    expect(RETRIEVAL_DECK.cards.length).toBeGreaterThanOrEqual(55);
    expect(new Set(RETRIEVAL_DECK.cards.map((c) => c.id)).size).toBe(RETRIEVAL_DECK.cards.length);
    for (const t of new Set(RETRIEVAL_DECK.cards.map((c) => c.topic))) expect(RETRIEVAL_LESSONS.some((l) => l.topics.includes(t)), t).toBe(true);
  });

  it("chunking", () => {
    const starts = R.chunkFixed(doc(words(100)), 30, 10).map((c) => Number(c.text.split(" ")[0].slice(1)));
    expect(nums(predict("rr-overlap"))).toEqual(starts);
    const text = doc("Refunds are paid within ten working days of approval");
    const kept = [0, 3].map((o) => R.chunkFixed(text, 5, o).some((c) => c.text.includes("within ten working days")));
    expect(predict("rr-cut-fact")).toBe(kept.map((k) => (k ? "True" : "False")).join(" "));
    // The same formula at a size that is cheap to build: 200-word windows, 50 overlap.
    const n = 200 + 150 * 9;
    expect(R.chunkFixed(doc(words(n)), 200, 50)).toHaveLength(1 + (n - 200) / 150);
    expect(derive("rr-derive-overlap")[0]).toBeCloseTo(200 / 150, 5);
    expect(derive("rr-derive-overlap")[1]).toBe(1 + (1_500_050 - 200) / 150);
  });

  it("BM25", () => {
    expect(nums(predict("rr-idf"))).toEqual([1, 100, 1000].map((df) => r(R.bm25Idf(1000, df))));
    expect(R.bm25Idf(1000, 1000)).toBeCloseTo(0.0005, 5);
    expect(nums(predict("rr-saturation"))).toEqual([1, 2, 10, 100].map((tf) => r(R.bm25Tf(tf, 100, 100))));
    expect(nums(predict("rr-length"))).toEqual([50, 100, 200].map((n) => r(R.bm25Tf(2, n, 100))));
    const index = R.bm25Index(["refund refund refund policy", "refund within ten days", "parcel lost in transit"].map((s) => s.split(" ")));
    const s = R.bm25Scores(index, ["refund", "days"]);
    expect(predict("rr-bm25-rank")).toBe(R.rankPositive(s).map((i) => "ABC"[i]).join(" then "));
    expect(section("retrieval-match-lesson", "Score three documents").output!.split("\n").map((l) => Number(l.slice(2)))).toEqual(s.map((x) => r(x, 3)));
  });

  it("LSA", () => {
    const docs = ["car engine wheel", "auto engine wheel", "car engine", "auto wheel", "soup spoon bowl", "soup bowl"].map((d) => d.split(" "));
    const got = [2, 6].map((k) => lsaScores(lsaModel(tfidfModel(docs), k), ["car"])[3]);
    nums(predict("rr-lsa")).forEach((x, i) => expect(x).toBeCloseTo(got[i], 2));
  });

  it("vector indexes", () => {
    expect(nums(predict("rr-flat-size"))).toEqual([4, 2].map((b) => r((1e6 * A.flatBytes(1536, b)) / 1e9)));
    expect(nums(predict("rr-pq-size"))).toEqual([A.flatBytes(1536), A.pqBytes(96), A.flatBytes(1536) / A.pqBytes(96)]);
    const pts = [1, 4, 5.1, 9].map((x) => [x]), centres = [[0], [10]], cells = A.ivfAssign(centres, pts);
    expect(nums(predict("rr-ivf-edge"))).toEqual([1, 2].map((p) => pts[A.ivfSearch(centres, cells, pts, [4.9], p, 1).ids[0]][0]));
    expect(derive("rr-derive-filter")).toEqual([A.expectedAfterFilter(40, 0.1), 100]);
    const sizes = section("retrieval-ann-lesson", "Do the memory sum first").output!.split("\n").map((l) => Number(/([\d.]+) GB/.exec(l)![1]));
    [A.flatBytes(1536), A.flatBytes(1536, 2), A.hnswBytes(1536, 16), A.pqBytes(96)].forEach((b, i) => expect(sizes[i]).toBeCloseTo((1e6 * b) / 1e9, 2));
    const books = [[[0, 0], [4, 4]], [[0, 0], [2, 6]]], x = [3.5, 4.2, 0.3, 0.1], q = [4, 3, 1, 0], code = A.pqEncode(books, x);
    expect(nums(section("retrieval-ann-lesson", "PQ: shrink the vectors").output!)).toEqual([...code, A.pqDistance(books, q, code), r(A.sqDist(x, q))]);
  });

  it("the IVF experiment gives the same recall and work when the solver searches the same vectors", () => {
    const s = section("retrieval-ann-lesson", "IVF: search a few lists");
    const setup = s.code!.slice(0, s.code!.findIndex((l) => l.startsWith("dist =")));
    const res = spawnSync(findPython() as string, ["-I", "-c", ["import numpy as np, json", ...setup, "print(json.dumps([X.tolist(), Q.tolist(), C.tolist()]))"].join("\n")], { encoding: "utf8", maxBuffer: 1 << 27 });
    expect(res.status, res.stderr).toBe(0);
    const [X, Q, C] = JSON.parse(res.stdout) as number[][][];
    const cells = A.ivfAssign(C, X), exact = Q.map((q) => new Set(A.nearest(X, q, 10)));
    const lines = [1, 4, 8, 70].map((probes) => {
      const found = Q.map((q) => A.ivfSearch(C, cells, X, q, probes, 10));
      const hits = found.reduce((n, f, i) => n + f.ids.filter((d) => exact[i].has(d)).length, 0);
      return [probes, 10, hits / 2000, found.reduce((n, f) => n + f.scanned, 0) / 200, 5000];
    });
    s.output!.split("\n").forEach((l, i) => nums(l).forEach((x, j) => expect(Math.abs(x - lines[i][j]), l).toBeLessThanOrEqual(j === 3 ? 0.5 : 0.0051)));
  }, 60_000);

  it("fusion, metrics and tests", () => {
    const ids = "abcd", lists = [[0, 1, 2], [3, 1, 0]];
    expect(predict("rr-rrf")).toBe(`[${rrf(lists).map((i) => `'${ids[i]}'`).join(", ")}]`);
    expect(rrf([[0, 1, 2], [2, 1, 0]])).toEqual([0, 2, 1]); // rr-score-sum: A and C tie above B
    expect(predict("rr-score-sum")).toBe("A by sum; A and C by RRF");
    // rr-metrics: facts 0 and 1 are stated by documents 4 and 9.
    const stated = Array.from({ length: 10 }, (_, d) => (d === 4 ? [0] : d === 9 ? [1] : []));
    const m = R.factMetrics([2, 9, 7, 1, 5, 4], stated, 2, 5);
    expect(nums(predict("rr-metrics"))).toEqual([m.recall, m.reciprocalRank]);
    const six = R.factMetrics([2, 9, 7, 1, 5, 4], stated, 2, 6);
    expect(nums(section("retrieval-pipeline-lesson", "Measure retrieval on its own").output!)).toEqual([5, 0.5, 6, six.recall, six.reciprocalRank, 6, r(six.ndcg, 3)]);
    expect(derive("rr-derive-ndcg")[1]).toBeCloseTo(R.factMetrics([0, 1, 2], [[0], [], [1]], 2, 3).ndcg, 5);
    expect(nums(predict("rr-budget"))).toEqual([[450, 400, 380], [120, 90, 150, 110, 80, 130]].map((s) => R.fitBudget(s.map((_, i) => i), s, 600)));
    expect(Number(predict("rr-mcnemar"))).toBe(r(pValue(11, 3), 3));
    const p = section("retrieval-pipeline-lesson", "Ask whether the gain is real").output!.split("\n").map((l) => Number(l.split("p = ")[1]));
    [[11, 3], [0, 11], [1, 4]].forEach(([l, w], i) => expect(Math.abs(p[i] - pValue(l, w))).toBeLessThanOrEqual(0.00051));
  });

  it("the generated JSON is not stale and mcq answers use all four slots", () => {
    const res = spawnSync("node", ["scripts/gen-retrieval.mjs", "--check"], { encoding: "utf8" });
    expect(res.status, res.stderr).toBe(0);
    expect(new Set(RETRIEVAL_DECK.cards.filter((c) => c.kind === "mcq").map((c) => (c as unknown as Card).answer)).size).toBe(4);
  }, 60_000);
});

describe("handbook results quoted in the lessons are the measured ones", () => {
  const all = retrievable(GOLDEN_QUESTIONS), dev = all.filter((q) => q.split === "dev"), test = all.filter((q) => q.split === "test");
  const chunk = (f: (d: R.SourceDoc) => R.Chunk[]) => R.withTitles(HANDBOOK_DOCS.flatMap(f), HANDBOOK_DOCS);
  const run = (chunks: readonly R.Chunk[], qs: readonly GoldenQuestion[], cutoff: Cutoff) => {
    const index = R.bm25Index(chunks.map((c) => R.contentTokens(R.indexedText(c))));
    return scoreGolden(chunks, (q) => R.rankPositive(R.bm25Scores(index, R.contentTokens(q))), qs, cutoff);
  };
  const pass = (s: ReturnType<typeof run>) => s.map((x) => x.complete === 1);

  it("chunking lesson", () => {
    const cut = section("retrieval-chunk-lesson", "Cut along the structure").text, fair = section("retrieval-chunk-lesson", "Compare sizes fairly").text;
    const blind = summarise(run(chunk((d) => R.chunkFixed(d, 30)), dev, { k: 5 }));
    const lap = summarise(run(chunk((d) => R.chunkFixed(d, 30, 15)), dev, { k: 5 })), sent = summarise(run(chunk((d) => R.chunkSentences(d, 30)), dev, { k: 5 }));
    expect(cut).toContain(`lost ${r(blind.cut)} facts per question to cuts, and recall in the top five was ${r(blind.recall)}`);
    expect(cut).toContain(`brought it to ${r(lap.recall)} and cutting between sentences to ${r(sent.recall)}, with no fact cut`);
    expect([lap.cut, sent.cut]).toEqual([0, 0]);
    const whole = chunk((d) => R.chunkFixed(d, 500)), parts = chunk((d) => R.chunkStructure(d, 120));
    const rec = (c: R.Chunk[], k: Cutoff) => r(summarise(run(c, dev, k)).recall);
    expect(fair).toContain(`in the top five, ${rec(whole, { k: 5 })} to ${rec(parts, { k: 5 })}, but at an equal 150 words the order flips to ${rec(whole, { words: 150 })} against ${rec(parts, { words: 150 })}`);
    expect(fair).toContain(`(p = ${r(mcnemar(pass(run(whole, test, { words: 150 })), pass(run(parts, test, { words: 150 }))).pValue)})`);
    expect(section("retrieval-chunk-lesson", "Pick the tool by the kind of question")).toBeDefined();
    expect(RETRIEVAL_LESSONS[0].intro).toContain(`${HANDBOOK_DOCS.length} made-up`);
  });

  it("pipeline lesson: versions, fusion and reranking", () => {
    const chunks = HANDBOOK_DOCS.flatMap((d) => R.chunkStructure(d, 120)), engine = handbookEngine(chunks, HANDBOOK_DOCS);
    expect(section("retrieval-match-lesson", "What it did on real questions").text).toContain(`${chunks.length} short sections`);
    const today = "2026-12-01", bm25: PipelineConfig = { retriever: "bm25", dims: 100 }, hybrid: PipelineConfig = { retriever: "hybrid", dims: 100 };
    const full: PipelineConfig = { ...hybrid, versions: { today } };
    const reranked = { ...full, weights: engine.fitReranker(dev, full) };
    const first = (c: PipelineConfig) => pass(scoreGolden(chunks, (q) => engine.rank(q, c), test, { k: 1 }));
    const text = section("retrieval-pipeline-lesson", "Ask whether the gain is real").text;
    const plain = mcnemar(first(bm25), first(hybrid)), added = mcnemar(first(full), first(reranked)), over = mcnemar(first({ ...bm25, versions: { today } }), first(reranked));
    expect(text).toContain(`it won ${plain.bOnly} questions and lost ${plain.aOnly} (p = ${r(plain.pValue, 3)})`);
    expect([added.bOnly, added.aOnly]).toEqual([11, 0]);
    expect(text).toContain(`(${over.bOnly} to ${over.aOnly})`);
    const outdated = all.filter((q) => q.type === "outdated");
    const stale = outdated.filter((q) => !inForceOn(HANDBOOK_DOCS, q.asOf ?? today).has(chunks[engine.rank(q.question, bm25)[0]].doc)).length;
    expect(section("retrieval-pipeline-lesson", "Filter before the cut").text).toContain(`${stale} of ${outdated.length} version questions`);
    expect(summarise(scoreGolden(chunks, (q) => engine.rank(q, { ...bm25, versions: { today } }), outdated, { k: 5 })).complete).toBe(1);
  }, 60_000);
});

describe("rag-retrieval Readiness skill", () => {
  const skill = SKILLS.find((s) => s.id === "rag-retrieval")!;
  it("credits the deck, Labs 25 and 26 and the guardian a quarter each", () => {
    const score = (cleared: string[]) => scoreSkill(skill, {
      labIds: new Set(LABS.map((l) => l.id)), labs: { "forge-bm25": { passed: true, assisted: false }, "forge-hybrid": { passed: true, assisted: false } },
      decks: { retrieval: RETRIEVAL_DECK.cards.map((c) => c.id) }, srs: {}, cleared, journalRuns: 0, now: 0,
    });
    expect(skill.evidence).toHaveLength(4);
    expect(score([]).score).toBeCloseTo(1 / 2, 6);
    expect(score([]).coverage).toBeCloseTo(1, 6);
    expect(score(["guardian:retrieval-reef"]).score).toBeCloseTo(3 / 4, 6);
  });
  it("counts in the applied-AI screen, take-home and design rounds; evals stay a separate, planned skill", () => {
    const loop = LOOPS.find((l) => l.id === "applied-ai")!;
    for (const id of ["screen", "takehome", "design"]) expect(loop.rounds.find((x) => x.id === id)!.skills.some((s) => s.skill === skill.id), id).toBe(true);
    expect(SKILLS.find((s) => s.id === "llm-evals")!.evidence[0].kind).toBe("planned");
    const known = new Set(SKILLS.map((s) => s.id));
    for (const l of LOOPS) for (const x of l.rounds) for (const s of x.skills) expect(known.has(s.skill), s.skill).toBe(true);
  });
});
