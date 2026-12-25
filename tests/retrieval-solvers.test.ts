import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { GOLDEN_QUESTIONS, relevantUnits, type GoldenQuestion } from "../lib/datasets/golden";
import { retrievable, scoreGolden, summarise, type Cutoff } from "../lib/datasets/goldenEval";
import { HANDBOOK_DOCS } from "../lib/datasets/handbook";
import { mcnemar } from "../lib/solvers/prompting";
import {
  BM25_DEFAULTS, bm25Explain, bm25Idf, bm25Index, bm25Scores, bm25Tf, chunkFixed, chunkRecursive, chunkSentences, chunkStructure, contentTokens,
  factMetrics, factsPerChunk, fitBudget, indexedText, rankPositive, textUnits, withTitles, wordCount, type Chunk, type SourceDoc,
} from "../lib/solvers/retrieval";

const doc = (body: string, title = "Doc"): SourceDoc => ({ id: "d", title, body });
const texts = (cs: readonly Chunk[]) => cs.map((c) => c.text);

describe("text units", () => {
  it("splits sentences, list items and table rows, and keeps list markers with their item", () => {
    const body = "# Title\n\nIt costs 3.5 credits. Ask first! Why? Because.\n\n1. Stop it. Then wait.\n2. Start it.\n\n| A | B |\n| --- | --- |\n| x. | y |\n";
    const units = textUnits(body);
    expect(units.map((u) => body.slice(u.start, u.end))).toEqual([
      "# Title", "It costs 3.5 credits.", "Ask first!", "Why?", "Because.", "1. Stop it.", "Then wait.", "2. Start it.", "| A | B |", "| --- | --- |", "| x. | y |",
    ]);
    expect(textUnits(" \n\n")).toEqual([]);
  });

  it("every fact of the golden set lies inside one unit", () => {
    for (const q of retrievable(GOLDEN_QUESTIONS)) for (const places of relevantUnits(q)) expect(places.length, q.id).toBeGreaterThan(0);
  });
});

describe("chunkers", () => {
  const sizes = [10, 30, 60, 500];
  const chunkers = {
    fixed: (d: SourceDoc, n: number) => chunkFixed(d, n), overlap: (d: SourceDoc, n: number) => chunkFixed(d, n, Math.floor(n / 2)),
    sentences: chunkSentences, recursive: chunkRecursive, structure: chunkStructure,
  };

  it("every chunk is an exact slice, and together they keep every word of every document", () => {
    for (const [name, chunk] of Object.entries(chunkers)) for (const n of sizes) for (const d of HANDBOOK_DOCS) {
      const cs = chunk(d, n);
      const kept = new Array<boolean>(d.body.length).fill(false);
      cs.forEach((c, i) => {
        expect(c.text).toBe(d.body.slice(c.start, c.end));
        expect(c.text).toBe(c.text.trim());
        if (i > 0) expect(c.start, `${name} ${n} ${d.id}`).toBeGreaterThan(cs[i - 1].start);
        if (i > 0 && name !== "overlap") expect(c.start).toBeGreaterThanOrEqual(cs[i - 1].end);
        kept.fill(true, c.start, c.end);
      });
      expect([...d.body].every((ch, i) => kept[i] || /\s/.test(ch)), `${name} ${n} ${d.id}`).toBe(true);
    }
  });

  it("fixed windows obey the size; the others exceed it only for a single long unit", () => {
    for (const n of sizes) for (const d of HANDBOOK_DOCS) {
      for (const c of [...chunkers.fixed(d, n), ...chunkers.overlap(d, n)]) expect(wordCount(c.text)).toBeLessThanOrEqual(n);
      for (const c of [...chunkSentences(d, n), ...chunkRecursive(d, n), ...chunkStructure(d, n)]) {
        if (wordCount(c.text) > n) expect(textUnits(c.text).length, `${d.id} ${n}`).toBe(1);
      }
    }
  });

  it("fixed: worked example with overlap, and no trailing window that repeats the last one", () => {
    expect(texts(chunkFixed(doc("a b c d e f g"), 3, 1))).toEqual(["a b c", "c d e", "e f g"]);
    expect(texts(chunkFixed(doc("a b c d"), 3))).toEqual(["a b c", "d"]);
    expect(chunkFixed(doc(""), 3)).toEqual([]);
    expect(() => chunkFixed(doc("a"), 3, 3)).toThrow(RangeError);
    expect(() => chunkSentences(doc("a"), 0)).toThrow(RangeError);
  });

  it("recursive: prefers section and paragraph breaks, and merges small neighbours", () => {
    const body = "## One\n\nAlpha beta.\n\n## Two\n\nGamma delta epsilon. Zeta eta theta.";
    expect(texts(chunkRecursive(doc(body), 8))).toEqual(["## One\n\nAlpha beta.", "## Two\n\nGamma delta epsilon. Zeta eta theta."]);
    expect(texts(chunkRecursive(doc(body), 5))).toEqual(["## One\n\nAlpha beta.", "## Two\n\nGamma delta epsilon.", "Zeta eta theta."]);
    expect(texts(chunkRecursive(doc(body), 100))).toEqual([body]);
  });

  it("structure: a split table keeps its header, title and heading as context", () => {
    const body = "## Plans\n\n| Plan | Price |\n| --- | --- |\n| Starter | 20 |\n| Team | 95 |\n\nAsk us.";
    const cs = chunkStructure(doc(body, "Glowpad"), 10);
    expect(cs.map((c) => [c.text, c.context])).toEqual([
      ["## Plans\n\n| Plan | Price |", "Glowpad"],
      ["| --- | --- |\n| Starter | 20 |", "Glowpad\nPlans\n| Plan | Price |"],
      ["| Team | 95 |\n\nAsk us.", "Glowpad\nPlans\n| Plan | Price |"],
    ]);
    expect(indexedText(cs[2])).toBe("Glowpad\nPlans\n| Plan | Price |\n| Team | 95 |\n\nAsk us.");
    expect(chunkStructure(doc(body, "Glowpad"), 100).map((c) => c.context)).toEqual(["Glowpad"]);
  });

  it("withTitles adds a missing title once", () => {
    const d = doc("## H\n\none two three", "T");
    const once = withTitles(chunkFixed(d, 3), [d]);
    expect(once.map((c) => c.context)).toEqual(["T", "T"]);
    expect(withTitles(once, [d])).toEqual(once);
    expect(() => withTitles(once, [])).toThrow();
  });
});

describe("BM25", () => {
  const docs = ["red apple tree", "red red red apple", "green pear tree in the long garden of trees", "blue sky"].map(contentTokens);

  it("contentTokens keeps repeats and order", () => {
    expect(contentTokens("The release of releases, and error 429")).toEqual(["releas", "releas", "error", "429"]);
  });

  it("idf falls with document frequency and never goes negative", () => {
    const idf = [0, 1, 2, 3, 4].map((df) => bm25Idf(4, df));
    for (let i = 1; i < idf.length; i++) expect(idf[i]).toBeLessThan(idf[i - 1]);
    expect(idf[4]).toBeGreaterThan(0);
    expect(() => bm25Idf(4, 5)).toThrow(RangeError);
  });

  it("the tf factor is 1 for one mention at average length, saturates below k1 + 1, and long documents need more mentions", () => {
    expect(bm25Tf(1, 10, 10)).toBeCloseTo(1, 12);
    expect(bm25Tf(2, 10, 10) - bm25Tf(1, 10, 10)).toBeGreaterThan(bm25Tf(3, 10, 10) - bm25Tf(2, 10, 10));
    expect(bm25Tf(1000, 10, 10)).toBeLessThan(BM25_DEFAULTS.k1 + 1);
    expect(bm25Tf(2, 40, 10)).toBeLessThan(bm25Tf(2, 10, 10));
    expect(bm25Tf(2, 40, 10, { k1: 1.2, b: 0 })).toBe(bm25Tf(2, 10, 10, { k1: 1.2, b: 0 }));
    expect(bm25Tf(7, 40, 10, { k1: 0, b: 1 })).toBe(1);
  });

  it("the explanation sums to the score, and unmatched documents are not returned", () => {
    const index = bm25Index(docs);
    const q = contentTokens("a red tree, a purple tree");
    const scores = bm25Scores(index, q);
    scores.forEach((s, d) => expect(bm25Explain(index, q, d).reduce((a, t) => a + t.score, 0)).toBeCloseTo(s, 12));
    expect(rankPositive(scores)).not.toContain(3);
    expect(rankPositive([1, 0, 2, 1])).toEqual([2, 0, 3]);
    expect(() => bm25Explain(index, q, 9)).toThrow(RangeError);
    expect(() => bm25Index(docs, { b: 2 })).toThrow(RangeError);
    expect(bm25Scores(bm25Index([]), q)).toEqual([]);
  });

  it("matches an independent python implementation on the whole handbook", () => {
    const corpus = HANDBOOK_DOCS.map((d) => contentTokens(d.body));
    const queries = GOLDEN_QUESTIONS.slice(0, 40).map((q) => contentTokens(q.question));
    const cases = [BM25_DEFAULTS, { k1: 2, b: 0.3 }];
    const script = [
      "import json, sys, math", "from collections import Counter", "p = json.load(sys.stdin)", "D = p['corpus']; N = len(D); out = []",
      "avg = sum(map(len, D)) / N", "tfs = [Counter(d) for d in D]",
      "def idf(t):", "    n = sum(1 for c in tfs if t in c)", "    return math.log((N + 1) / (n + 0.5))",
      "for c in p['cases']:", "    for q in p['queries']:",
      "        out.append([sum(idf(t) * tf[t] * (c['k1'] + 1) / (tf[t] + c['k1'] * ((1 - c['b']) + c['b'] * len(d) / avg)) for t in q) for tf, d in zip(tfs, D)])",
      "json.dump(out, sys.stdout)",
    ].join("\n");
    const r = spawnSync(findPython() as string, ["-I", "-c", script], { input: JSON.stringify({ corpus, queries, cases }), encoding: "utf8", maxBuffer: 1 << 26 });
    expect(r.status, r.stderr).toBe(0);
    const want = JSON.parse(r.stdout) as number[][];
    const got = cases.flatMap((c) => { const index = bm25Index(corpus, c); return queries.map((q) => bm25Scores(index, q)); });
    got.forEach((row, i) => row.forEach((s, d) => expect(Math.abs(s - want[i][d])).toBeLessThan(1e-9)));
  });
});

describe("fact metrics", () => {
  it("counts facts, not chunks: a repeat earns nothing", () => {
    // Chunks 0 and 1 overlap and both state fact 0; chunk 3 states fact 1.
    const stated = [[0], [0], [], [1]];
    const m = factMetrics([0, 1, 3], stated, 2, 2);
    expect(m).toMatchObject({ recall: 0.5, complete: 0, reciprocalRank: 1, lost: ["missed"] });
    expect(m.ndcg).toBeCloseTo(1 / (1 + 1 / Math.log2(3)), 12);
    expect(factMetrics([3, 0], stated, 2, 2)).toEqual({ recall: 1, complete: 1, reciprocalRank: 1, ndcg: 1, lost: [] });
    expect(factMetrics([2, 1, 3], stated, 2, 3).reciprocalRank).toBe(0.5);
    expect(factMetrics([2], stated, 2, 3)).toMatchObject({ recall: 0, reciprocalRank: 0, ndcg: 0 });
  });

  it("one chunk that states both facts is a perfect answer", () => {
    expect(factMetrics([1], [[0], [0, 1], [1]], 2, 5)).toMatchObject({ recall: 1, ndcg: 1 });
  });

  it("a fact that chunking destroyed is reported as cut and still lowers nDCG", () => {
    const m = factMetrics([0], [[0], []], 2, 5);
    expect(m).toMatchObject({ recall: 0.5, lost: ["cut"] });
    expect(m.ndcg).toBeLessThan(0.7);
    expect(factMetrics([0], [[], []], 1, 5)).toMatchObject({ recall: 0, ndcg: 0, lost: ["cut"] });
  });

  it("rejects questions without facts and a bad k", () => {
    expect(() => factMetrics([0], [[]], 0, 5)).toThrow(RangeError);
    expect(() => factMetrics([0], [[0]], 1, 0)).toThrow(RangeError);
  });

  it("factsPerChunk needs the whole statement, in the right document", () => {
    const at = (d: string, start: number, end: number) => ({ doc: d, start, end });
    expect(factsPerChunk([at("a", 0, 10), at("a", 5, 30), at("b", 0, 99)], [[at("a", 8, 12)], [at("a", 0, 4), at("b", 1, 2)]])).toEqual([[1], [0], [1]]);
  });

  it("fitBudget takes whole chunks in order", () => {
    expect(fitBudget([2, 0, 1], [5, 5, 10], 15)).toBe(2);
    expect(fitBudget([2, 0, 1], [5, 5, 10], 9)).toBe(0);
    expect(fitBudget([2, 0, 1], [5, 5, 10], 99)).toBe(3);
  });
});

describe("measured on the golden set", () => {
  const all = retrievable(GOLDEN_QUESTIONS);
  const dev = all.filter((q) => q.split === "dev"), test = all.filter((q) => q.split === "test");
  const chunk = (f: (d: SourceDoc) => Chunk[]) => withTitles(HANDBOOK_DOCS.flatMap(f), HANDBOOK_DOCS);
  const run = (chunks: readonly Chunk[], qs: readonly GoldenQuestion[], cutoff: Cutoff) => {
    const index = bm25Index(chunks.map((c) => contentTokens(indexedText(c))));
    return scoreGolden(chunks, (q) => rankPositive(bm25Scores(index, contentTokens(q))), qs, cutoff);
  };
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const pipelines = {
    "fixed 30": chunk((d) => chunkFixed(d, 30)),
    "fixed 30, overlap 15": chunk((d) => chunkFixed(d, 30, 15)),
    "sentences 30": chunk((d) => chunkSentences(d, 30)),
    "recursive 30": chunk((d) => chunkRecursive(d, 30)),
    "sections": chunk((d) => chunkStructure(d, 120)),
    "whole documents": chunk((d) => chunkFixed(d, 500)),
  };

  it("recall per chunker on the dev split, at five chunks and at a budget of 150 words", () => {
    const table = Object.fromEntries(Object.entries(pipelines).map(([name, cs]) => {
      const five = summarise(run(cs, dev, { k: 5 })), words = summarise(run(cs, dev, { words: 150 }));
      return [name, `${cs.length} chunks | k=5: ${r2(five.recall)} | 150 words: ${r2(words.recall)} in ${r2(words.shown)} chunks | cut ${r2(five.cut)}`];
    }));
    expect(table).toMatchInlineSnapshot(`
      {
        "fixed 30": "549 chunks | k=5: 0.58 | 150 words: 0.56 in 4.55 chunks | cut 0.37",
        "fixed 30, overlap 15": "877 chunks | k=5: 0.77 | 150 words: 0.73 in 4.14 chunks | cut 0",
        "recursive 30": "652 chunks | k=5: 0.79 | 150 words: 0.79 in 5.3 chunks | cut 0",
        "sections": "608 chunks | k=5: 0.82 | 150 words: 0.82 in 5.21 chunks | cut 0",
        "sentences 30": "589 chunks | k=5: 0.78 | 150 words: 0.8 in 4.97 chunks | cut 0",
        "whole documents": "142 chunks | k=5: 0.92 | 150 words: 0.69 in 1 chunks | cut 0",
      }
    `);
  });

  it("whole documents lead at a fixed k and sections lead at an equal word budget, but the held-out questions do not settle it", () => {
    const at = (name: keyof typeof pipelines, cutoff: Cutoff) => summarise(run(pipelines[name], dev, cutoff)).recall;
    expect(at("whole documents", { k: 5 })).toBeGreaterThan(at("sections", { k: 5 }));
    expect(at("sections", { words: 150 })).toBeGreaterThan(at("whole documents", { words: 150 }) + 0.1);
    // The same comparison on the held-out questions, paired per question: same direction, half the gap, not significant.
    const a = run(pipelines["whole documents"], test, { words: 150 }), b = run(pipelines.sections, test, { words: 150 });
    const m = mcnemar(a.map((s) => s.complete === 1), b.map((s) => s.complete === 1));
    expect({ whole: r2(summarise(a).complete), sections: r2(summarise(b).complete), ...m, pValue: Number(m.pValue.toPrecision(2)) }).toMatchInlineSnapshot(`
      {
        "aOnly": 7,
        "bOnly": 14,
        "pValue": 0.19,
        "sections": 0.78,
        "whole": 0.71,
      }
    `);
    expect(m.pValue).toBeGreaterThan(0.05);
  });

  it("blind cuts destroy facts, overlap of half a window repairs them here, and sentence-aware chunkers never cut one", () => {
    const cut = (name: keyof typeof pipelines) => summarise(run(pipelines[name], all, { k: 5 })).cut;
    expect(cut("fixed 30")).toBeGreaterThan(0.2);
    for (const name of ["fixed 30, overlap 15", "sentences 30", "recursive 30", "sections"] as const) expect(cut(name), name).toBe(0);
  });

  it("k1 and b hardly matter here: every setting tried stays within a few points of the defaults", () => {
    const tokens = pipelines.sections.map((c) => contentTokens(indexedText(c)));
    const recall = (p: { k1: number; b: number }) => {
      const index = bm25Index(tokens, p);
      return summarise(scoreGolden(pipelines.sections, (q) => rankPositive(bm25Scores(index, contentTokens(q))), dev, { k: 5 })).recall;
    };
    const base = recall(BM25_DEFAULTS);
    for (const k1 of [0.5, 1.2, 2]) for (const b of [0, 0.4, 0.75, 1]) expect(Math.abs(recall({ k1, b }) - base), `${k1} ${b}`).toBeLessThan(0.05);
  });

  it("BM25 over sections, all questions, per type at five chunks", () => {
    const scores = run(pipelines.sections, all, { k: 5 });
    const by = Object.fromEntries([...new Set(all.map((q) => q.type))].map((t) => {
      const s = summarise(scores.filter((x) => x.type === t));
      return [t, `recall ${r2(s.recall)}, complete ${r2(s.complete)}, MRR ${r2(s.mrr)}, nDCG ${r2(s.ndcg)}`];
    }));
    expect(by).toMatchInlineSnapshot(`
      {
        "conflict": "recall 0.71, complete 0.71, MRR 0.5, nDCG 0.54",
        "direct": "recall 1, complete 1, MRR 0.96, nDCG 0.97",
        "exact": "recall 0.95, complete 0.95, MRR 0.87, nDCG 0.89",
        "family": "recall 1, complete 1, MRR 0.96, nDCG 0.97",
        "multihop": "recall 0.61, complete 0.33, MRR 0.68, nDCG 0.56",
        "outdated": "recall 0.96, complete 0.96, MRR 0.85, nDCG 0.88",
        "paraphrased": "recall 0.44, complete 0.44, MRR 0.34, nDCG 0.34",
      }
    `);
  });
});
