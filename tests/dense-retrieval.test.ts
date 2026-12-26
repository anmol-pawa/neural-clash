import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { GOLDEN_QUESTIONS, type GoldenQuestion } from "../lib/datasets/golden";
import { retrievable, scoreGolden, summarise, type QuestionScore } from "../lib/datasets/goldenEval";
import { HANDBOOK_DOCS, handbookDoc } from "../lib/datasets/handbook";
import { handbookEngine, type PipelineConfig } from "../lib/datasets/handbookPipeline";
import {
  cosineOrZero, dateInQuestion, eigSym, inForceOn, lsaEmbed, lsaFactor, lsaModel, lsaScores, RERANK_FEATURES, rerank, rerankFeatures, rrf, sparseDot,
  tfidfModel, tfidfScores, tfidfVector, trainReranker,
} from "../lib/solvers/denseRetrieval";
import { mcnemar } from "../lib/solvers/prompting";
import { bm25Index, bm25Scores, chunkStructure, contentTokens, indexedText, type Chunk } from "../lib/solvers/retrieval";

const CHUNKS = HANDBOOK_DOCS.flatMap((d) => chunkStructure(d, 120));
const TOKENS = CHUNKS.map((c) => contentTokens(indexedText(c)));

/** Small deterministic noise source for property tests. */
function noise(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32 - 0.5;
  };
}

describe("TF-IDF", () => {
  it("weights a repeat by 1 + ln tf, rare terms more, and scales to unit length", () => {
    const m = tfidfModel([["a", "a", "b"], ["a", "c"]]);
    const common = 1, rare = Math.log(3 / 2) + 1;
    expect(m.idf).toEqual([common, rare, rare]);
    const len = Math.hypot((1 + Math.log(2)) * common, rare);
    expect(m.rows[0].get(0)).toBeCloseTo(((1 + Math.log(2)) * common) / len, 12);
    expect(m.rows[0].get(1)).toBeCloseTo(rare / len, 12);
    expect(sparseDot(m.rows[1], m.rows[1])).toBeCloseTo(1, 12);
    expect(tfidfVector(m, ["zzz"]).size).toBe(0);
    expect(tfidfScores(m, ["zzz"])).toEqual([0, 0]);
  });
});

describe("symmetric eigenproblem", () => {
  const check = (a: number[][]) => {
    const { values, vectors } = eigSym(a);
    const scale = Math.max(1, ...a.flat().map(Math.abs));
    vectors.forEach((v, i) => {
      a.forEach((row, r) => expect(Math.abs(row.reduce((s, x, j) => s + x * v[j], 0) - values[i] * v[r])).toBeLessThan(1e-10 * scale * a.length));
      vectors.forEach((u, j) => expect(Math.abs(u.reduce((s, x, k) => s + x * v[k], 0) - Number(i === j))).toBeLessThan(1e-10));
      if (i > 0) expect(values[i]).toBeLessThanOrEqual(values[i - 1]);
    });
    return values;
  };

  it("solves random, repeated, diagonal, rank-one and tiny matrices", () => {
    const r = noise(7);
    for (const n of [2, 3, 5, 12, 30]) {
      const a = Array.from({ length: n }, () => new Array<number>(n).fill(0));
      for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) a[i][j] = a[j][i] = 10 * r();
      check(a);
    }
    const one = Array.from({ length: 6 }, () => new Array<number>(6).fill(1));
    expect(check(one)[0]).toBeCloseTo(6, 10);
    expect(check([[2, 0, 0], [0, 5, 0], [0, 0, 5]])).toEqual([5, 5, 2]);
    expect(check([[0, 0], [0, 0]])).toEqual([0, 0]);
    expect(check([[3]])).toEqual([3]);
    expect(eigSym([]).values).toEqual([]);
    expect(() => eigSym([[1, 2]])).toThrow(RangeError);
  });
});

describe("LSA", () => {
  // "car" and "auto" never meet, but both keep company with "engine" and "wheel".
  const docs = ["car engine wheel", "auto engine wheel", "car engine", "auto wheel", "soup spoon bowl", "soup bowl"].map((s) => s.split(" "));
  const tfidf = tfidfModel(docs);

  it("links words that share neighbours, which exact matching cannot", () => {
    expect(tfidfScores(tfidf, ["car"])[3]).toBe(0);
    const s = lsaScores(lsaModel(tfidf, 2), ["car"]);
    expect(s[3]).toBeGreaterThan(0.9);
    expect(Math.abs(s[4])).toBeLessThan(1e-9);
  });

  it("folding in a document of the corpus gives back its embedding; an unknown text has no direction", () => {
    const m = lsaModel(tfidf, 3);
    docs.forEach((d, i) => lsaEmbed(m, d).forEach((x, c) => expect(x).toBeCloseTo(m.embeddings[i][c], 12)));
    expect(lsaScores(m, ["zebra"])).toEqual(docs.map(() => 0));
  });

  it("with every dimension kept, LSA is TF-IDF cosine again, so any gain comes from truncation", () => {
    const f = lsaFactor(tfidf), full = f.take(99);
    expect(full.singularValues.length).toBe(f.rank);
    expect(full.energy).toBeCloseTo(1, 12);
    for (const q of [docs[0], docs[4]]) lsaScores(full, q).forEach((s, i) => expect(s).toBeCloseTo(tfidfScores(tfidf, q)[i], 9));
    expect(f.take(1).energy).toBeLessThan(f.take(2).energy);
    expect(() => f.take(0)).toThrow(RangeError);
    expect(lsaFactor(tfidfModel([])).rank).toBe(0);
    expect(cosineOrZero([0, 0], [1, 2])).toBe(0);
    expect(() => cosineOrZero([1], [1, 2])).toThrow(RangeError);
  });

  it("matches numpy's SVD on the whole handbook: weights, singular values and query cosines", () => {
    const queries = GOLDEN_QUESTIONS.slice(0, 30).map((q) => contentTokens(q.question));
    const dims = [25, 100];
    const script = [
      "import json, sys, numpy as np", "from collections import Counter", "p = json.load(sys.stdin); D = p['docs']; N = len(D)",
      "V = sorted({t for d in D for t in d}); at = {t: i for i, t in enumerate(V)}",
      "df = Counter(t for d in D for t in set(d)); idf = np.array([np.log((1 + N) / (1 + df[t])) + 1 for t in V])",
      "def vec(d):", "    x = np.zeros(len(V))", "    for t, n in Counter(d).items():", "        if t in at: x[at[t]] = 1 + np.log(n)",
      "    x = x * idf; n = np.linalg.norm(x); return x / n if n else x",
      "A = np.array([vec(d) for d in D]); Q = np.array([vec(q) for q in p['queries']])",
      "U, S, Vt = np.linalg.svd(A, full_matrices=False); out = []",
      "for k in p['dims']:", "    E = U[:, :k] * S[:k]; F = Q @ Vt[:k].T",
      "    out.append((F @ E.T / np.maximum(np.linalg.norm(F, axis=1)[:, None] * np.linalg.norm(E, axis=1), 1e-300)).tolist())",
      "json.dump({'S': S.tolist(), 'cos': out, 'tfidf': (Q @ A.T).tolist(), 'energy': [float((S[:k]**2).sum() / (A**2).sum()) for k in p['dims']]}, sys.stdout)",
    ].join("\n");
    const r = spawnSync(findPython() as string, ["-I", "-c", script], { input: JSON.stringify({ docs: TOKENS, queries, dims }), encoding: "utf8", maxBuffer: 1 << 28 });
    expect(r.status, r.stderr).toBe(0);
    const want = JSON.parse(r.stdout) as { S: number[]; cos: number[][][]; tfidf: number[][]; energy: number[] };
    const tf = tfidfModel(TOKENS), f = lsaFactor(tf);
    const worst = (got: readonly number[], w: readonly number[]) => Math.max(...got.map((x, i) => Math.abs(x - w[i])));
    expect(worst(f.take(300).singularValues, want.S)).toBeLessThan(1e-8);
    queries.forEach((q, i) => expect(worst(tfidfScores(tf, q), want.tfidf[i])).toBeLessThan(1e-12));
    dims.forEach((k, d) => {
      const m = f.take(k);
      expect(m.energy).toBeCloseTo(want.energy[d], 9);
      queries.forEach((q, i) => expect(worst(lsaScores(m, q), want.cos[d][i]), `${k} dims, query ${i}`).toBeLessThan(1e-7));
    });
  }, 60_000);
});

describe("reciprocal rank fusion", () => {
  it("worked example: second place in both lists beats first place in one", () => {
    // Item 1: 2/62. Item 0: 1/61. Item 2: 1/61. Items 0 and 2 tie, so the lower index comes first.
    expect(rrf([[0, 1], [2, 1]])).toEqual([1, 0, 2]);
    // With k = 0 the top ranks dominate: 1/1 against 1/2 + 1/2.
    expect(rrf([[0, 1], [2, 1]], 0)).toEqual([0, 1, 2]);
    expect(rrf([[0, 1], [2, 1]], 60, [1, 3])).toEqual([1, 2, 0]);
    expect(rrf([[], [4, 3]])).toEqual([4, 3]);
  });
  it("rejects repeats, a negative k and missing weights", () => {
    expect(() => rrf([[1, 1]])).toThrow(RangeError);
    expect(() => rrf([[1]], -1)).toThrow(RangeError);
    expect(() => rrf([[1], [2]], 60, [1])).toThrow(RangeError);
  });
});

describe("reranker", () => {
  it("features: worked example", () => {
    const chunk = (text: string, context: string): Chunk => ({ doc: "d", start: 0, end: text.length, text, context });
    const chunks = [chunk("## Limits\n\nRed apples cost two. Green pears cost three.", "Fruit"), chunk("Blue sky.", "Weather")];
    const index = bm25Index(chunks.map((c) => contentTokens(indexedText(c))));
    const q = contentTokens("red apples three");
    const [a, b] = rerankFeatures(q, [0, 1], chunks, index, bm25Scores(index, q), [0.5, 0]);
    const f = Object.fromEntries(RERANK_FEATURES.map((n, i) => [n, a[i]]));
    // The three words have the same idf. No sentence holds all of them, and only "red apple" is kept together.
    expect(f).toEqual({ bm25: 1, cosine: 0.5, coverage: 1, title: 0, phrase: 0.5, sentence: expect.closeTo(2 / 3, 12) });
    expect(b).toEqual([0, 0, 0, 0, 0, 0]);
    expect(rerankFeatures([], [0], chunks, index, [0, 0], [0, 0])).toEqual([[0, 0, 0, 0, 0, 0]]);
  });

  it("learns the feature that separates, its loss never rises, and the gradient is zero at the end", () => {
    const r = noise(3);
    const groups = Array.from({ length: 20 }, () => {
      const relevant = [true, false, false, false];
      return { relevant, features: relevant.map((y) => [Number(y) * 0.5 + 0.4 * r(), r()]) };
    });
    const { weights, losses } = trainReranker(groups);
    expect(weights[0]).toBeGreaterThan(5 * Math.abs(weights[1]));
    for (let i = 1; i < losses.length; i++) expect(losses[i]).toBeLessThanOrEqual(losses[i - 1] + 1e-12);
    expect(losses[0]).toBeCloseTo(Math.log(2), 12);
    // Finite differences of an independent loss: the trained weights are its minimum.
    const loss = (w: number[]) => 0.005 * w.reduce((s, v) => s + v * v, 0) + groups.reduce((s, { features: [g, ...bad] }) =>
      s + bad.reduce((t, b) => t + Math.log(1 + Math.exp(-g.reduce((m, v, j) => m + (v - b[j]) * w[j], 0))), 0) / bad.length, 0) / groups.length;
    expect(loss(weights)).toBeCloseTo(losses.at(-1)!, 12);
    weights.forEach((_, j) => {
      const at = (h: number) => loss(weights.map((v, i) => (i === j ? v + h : v)));
      expect(Math.abs((at(1e-5) - at(-1e-5)) / 2e-5)).toBeLessThan(1e-4);
    });
    expect(() => trainReranker([{ features: [[1]], relevant: [true] }])).toThrow(RangeError);
  });

  it("reorders by score and keeps the order of ties", () => {
    expect(rerank([7, 3, 5], [[0], [1], [0]], [2])).toEqual([3, 7, 5]);
  });
});

describe("versions", () => {
  it("exactly one version of each replaced document is in force on any day after the first took effect", () => {
    for (const old of HANDBOOK_DOCS.filter((d) => d.supersededBy)) {
      const next = handbookDoc(old.supersededBy!);
      const on = (date: string) => { const s = inForceOn(HANDBOOK_DOCS, date); return [s.has(old.id), s.has(next.id)]; };
      expect(on(old.effective), old.id).toEqual([true, false]);
      expect(on(next.effective), old.id).toEqual([false, true]);
      expect(on("2020-01-01"), old.id).toEqual([false, false]);
    }
    expect(() => inForceOn(HANDBOOK_DOCS, "June 2025")).toThrow(RangeError);
    expect(() => inForceOn([{ id: "a", effective: "2025-01-01", supersededBy: "b" }], "2025-02-01")).toThrow();
  });

  it("reads the date from every dated question of the golden set and from no other retrievable question", () => {
    for (const q of retrievable(GOLDEN_QUESTIONS)) expect(dateInQuestion(q.question), q.id).toBe(q.asOf ?? null);
    expect(dateInQuestion("rules on 2024-02-10?")).toBe("2024-02-10");
    expect(dateInQuestion("In February 2024, who paid?")).toBe("2024-02-29");
    expect(dateInQuestion("What was the rule last summer?")).toBeNull();
  });
});

describe("measured on the golden set (sections, title as context)", () => {
  const all = retrievable(GOLDEN_QUESTIONS);
  const dev = all.filter((q) => q.split === "dev"), test = all.filter((q) => q.split === "test");
  const engine = handbookEngine(CHUNKS, HANDBOOK_DOCS);
  const today = "2026-12-01";
  const run = (c: PipelineConfig, qs: readonly GoldenQuestion[], k: number) => scoreGolden(CHUNKS, (q) => engine.rank(q, c), qs, { k });
  const r2 = (x: number) => Math.round(x * 100) / 100;

  // Chosen on dev by recall@5, ties to fewer dimensions. RRF's k = 60 and the reranker's settings were never tuned.
  const pick = (retriever: "lsa" | "hybrid") => [25, 50, 100, 150, 200, 300]
    .map((dims) => ({ dims, recall: summarise(run({ retriever, dims }, dev, 5)).recall }))
    .reduce((a, b) => (b.recall > a.recall + 1e-12 ? b : a)).dims;
  const LSA: PipelineConfig = { retriever: "lsa", dims: 200 }, HYBRID: PipelineConfig = { retriever: "hybrid", dims: 100 };
  const BM25: PipelineConfig = { retriever: "bm25", dims: 100 };
  const dated = (c: PipelineConfig): PipelineConfig => ({ ...c, versions: { today } });
  const learned = (c: PipelineConfig): PipelineConfig => ({ ...c, weights: engine.fitReranker(dev, c) });
  const pipelines = {
    "BM25": BM25, "TF-IDF cosine": { ...BM25, retriever: "tfidf" }, "LSA": LSA, "hybrid": HYBRID, "hybrid, reranked": learned(HYBRID),
    "BM25, versions": dated(BM25), "hybrid, versions": dated(HYBRID), "hybrid, versions, reranked": learned(dated(HYBRID)),
  } satisfies Record<string, PipelineConfig>;
  type Name = keyof typeof pipelines;
  const pass = (s: readonly QuestionScore[]) => s.map((x) => x.complete === 1);
  const compare = (a: Name, b: Name, k: number, qs: readonly GoldenQuestion[] = test) => {
    const m = mcnemar(pass(run(pipelines[a], qs, k)), pass(run(pipelines[b], qs, k)));
    return { ...m, pValue: Number(m.pValue.toPrecision(2)) };
  };

  it("the dimensions are the ones dev picks", () => {
    expect([pick("lsa"), pick("hybrid")]).toEqual([LSA.dims, HYBRID.dims]);
  });

  it("the reranker refuses held-out questions", () => {
    expect(() => engine.fitReranker(test, HYBRID)).toThrow(/dev/);
  });

  it("held-out questions: recall@5, MRR, and how often the first result alone is enough", () => {
    const table = Object.fromEntries(Object.entries(pipelines).map(([n, c]) => {
      const five = summarise(run(c, test, 5));
      return [n, `recall@5 ${r2(five.recall)} | MRR ${r2(five.mrr)} | complete@1 ${r2(summarise(run(c, test, 1)).complete)}`];
    }));
    expect(table).toMatchInlineSnapshot(`
      {
        "BM25": "recall@5 0.81 | MRR 0.76 | complete@1 0.63",
        "BM25, versions": "recall@5 0.82 | MRR 0.77 | complete@1 0.64",
        "LSA": "recall@5 0.79 | MRR 0.7 | complete@1 0.55",
        "TF-IDF cosine": "recall@5 0.81 | MRR 0.69 | complete@1 0.49",
        "hybrid": "recall@5 0.77 | MRR 0.7 | complete@1 0.55",
        "hybrid, reranked": "recall@5 0.82 | MRR 0.74 | complete@1 0.58",
        "hybrid, versions": "recall@5 0.83 | MRR 0.72 | complete@1 0.57",
        "hybrid, versions, reranked": "recall@5 0.84 | MRR 0.79 | complete@1 0.67",
      }
    `);
  });

  it("LSA does not clearly help, not even on paraphrases, and plain hybrid fusion does not beat BM25", () => {
    const para = (qs: readonly GoldenQuestion[]) => qs.filter((q) => q.type === "paraphrased");
    const results = {
      "BM25 / LSA @5": compare("BM25", "LSA", 5), "BM25 / LSA @5, paraphrased": compare("BM25", "LSA", 5, para(test)),
      "BM25 / LSA @5, paraphrased, dev too": compare("BM25", "LSA", 5, para(all)),
      "BM25 / hybrid @5": compare("BM25", "hybrid", 5), "BM25 / hybrid @1": compare("BM25", "hybrid", 1),
      "BM25 / hybrid @5, paraphrased": compare("BM25", "hybrid", 5, para(test)),
    };
    expect(results).toMatchInlineSnapshot(`
      {
        "BM25 / LSA @5": {
          "aOnly": 3,
          "bOnly": 2,
          "pValue": 1,
        },
        "BM25 / LSA @5, paraphrased": {
          "aOnly": 1,
          "bOnly": 2,
          "pValue": 1,
        },
        "BM25 / LSA @5, paraphrased, dev too": {
          "aOnly": 2,
          "bOnly": 4,
          "pValue": 0.69,
        },
        "BM25 / hybrid @1": {
          "aOnly": 11,
          "bOnly": 3,
          "pValue": 0.057,
        },
        "BM25 / hybrid @5": {
          "aOnly": 6,
          "bOnly": 2,
          "pValue": 0.29,
        },
        "BM25 / hybrid @5, paraphrased": {
          "aOnly": 3,
          "bOnly": 2,
          "pValue": 1,
        },
      }
    `);
    for (const [n, r] of Object.entries(results)) expect(r.pValue, n).toBeGreaterThan(0.05);
  });

  it("reranking repairs the order that fusion spoils, but the full pipeline is not proven better than BM25 with the same filter", () => {
    const fixed = compare("hybrid, versions", "hybrid, versions, reranked", 1);
    const overall = compare("BM25, versions", "hybrid, versions, reranked", 1), overall5 = compare("BM25, versions", "hybrid, versions, reranked", 5);
    expect({ fixed, overall, overall5 }).toMatchInlineSnapshot(`
      {
        "fixed": {
          "aOnly": 0,
          "bOnly": 11,
          "pValue": 0.00098,
        },
        "overall": {
          "aOnly": 1,
          "bOnly": 4,
          "pValue": 0.38,
        },
        "overall5": {
          "aOnly": 1,
          "bOnly": 3,
          "pValue": 0.62,
        },
      }
    `);
    expect(fixed.pValue).toBeLessThan(0.005);
    expect(fixed.bOnly).toBeGreaterThan(fixed.aOnly);
    for (const r of [overall, overall5]) expect(r.pValue).toBeGreaterThan(0.05);
  });

  it("the version filter never shows a rule that was not in force, and answers every question about versions", () => {
    const outdated = all.filter((q) => q.type === "outdated");
    const config = pipelines["BM25, versions"];
    for (const q of outdated) {
      const live = inForceOn(HANDBOOK_DOCS, q.asOf ?? today);
      expect(engine.rank(q.question, config).every((c) => live.has(CHUNKS[c].doc)), q.id).toBe(true);
    }
    const stale = outdated.filter((q) => {
      const live = inForceOn(HANDBOOK_DOCS, q.asOf ?? today);
      return !live.has(CHUNKS[engine.rank(q.question, BM25)[0]].doc);
    });
    const five = (c: PipelineConfig) => summarise(run(c, outdated, 5)).complete;
    expect({ questions: outdated.length, staleFirst: stale.length, before: r2(five(BM25)), after: five(config) }).toMatchInlineSnapshot(`
      {
        "after": 1,
        "before": 0.96,
        "questions": 24,
        "staleFirst": 5,
      }
    `);
    expect(five(config)).toBe(1);
    // Conflicts are between two current documents, so the filter cannot help them.
    const conflict = all.filter((q) => q.type === "conflict");
    expect(compare("BM25", "BM25, versions", 5, conflict)).toMatchObject({ aOnly: 0, bOnly: 0 });
  });

  it("filtering after the cut instead of before returns fewer results than asked for", () => {
    const short = all.filter((q) => {
      const live = inForceOn(HANDBOOK_DOCS, dateInQuestion(q.question) ?? today);
      return engine.rank(q.question, BM25).slice(0, 5).filter((c) => live.has(CHUNKS[c].doc)).length < 5;
    });
    expect(short.length).toBeGreaterThan(all.length / 4);
  });
});
