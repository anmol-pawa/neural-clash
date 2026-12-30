import { describe, expect, it } from "vitest";
import { relevantUnits, GOLDEN_QUESTIONS } from "../lib/datasets/golden";
import { createBench } from "../lib/reef/bench";
import { CHUNKERS, compareRuns, CUTOFFS, cutoffId, describeConfig, MAX_SHOWN, RETRIEVERS, SIZES, START, type BenchConfig } from "../lib/reef/config";

const bench = createBench();
const byId = new Map(GOLDEN_QUESTIONS.map((q) => [q.id, q]));
const SECTIONS: BenchConfig = { ...START, chunker: "structure", size: 120 };

describe("Retrieval Reef bench", () => {
  it("agrees with the numbers measured in the solver tests", () => {
    const r2 = (x: number) => Math.round(x * 100) / 100;
    expect(r2(bench.run(START, "dev").overall.recall)).toBe(0.58);
    expect(r2(bench.run(SECTIONS, "dev").overall.recall)).toBe(0.82);
    const full: BenchConfig = { ...SECTIONS, retriever: "hybrid", versions: true, rerank: true };
    const o = bench.run(full, "test").overall;
    expect([r2(o.recall), r2(o.mrr)]).toEqual([0.84, 0.79]);
    expect(r2(bench.run({ ...full, cutoff: { k: 1 } }, "test").overall.complete)).toBe(0.67);
  });

  it("each question's detail agrees with its score, for every chunker, retriever and cutoff", () => {
    const configs = [
      ...CHUNKERS.flatMap((c) => SIZES.map((size) => ({ ...START, chunker: c.id, size }))),
      ...RETRIEVERS.flatMap((r) => CUTOFFS.map((c) => ({ ...SECTIONS, retriever: r.id, cutoff: c.value }))),
    ];
    for (const config of configs) {
      const r = bench.run(config, "dev");
      const name = describeConfig(config);
      expect(r.types.reduce((s, t) => s + t.n, 0)).toBe(r.questions.length);
      expect(r.questions.reduce((s, q) => s + q.recall, 0) / r.questions.length).toBeCloseTo(r.overall.recall, 12);
      if ("words" in config.cutoff) expect(r.wordsShown, name).toBeLessThanOrEqual(config.cutoff.words);
      for (const q of r.questions) {
        expect(byId.get(q.id)!.split).toBe("dev");
        expect(q.facts.length).toBe(relevantUnits(byId.get(q.id)!).length);
        expect(q.facts.filter((f) => f.status === "shown").length / q.facts.length, `${name} ${q.id}`).toBeCloseTo(q.recall, 12);
        expect(q.complete).toBe(q.facts.every((f) => f.status === "shown"));
        expect(q.chunks.length).toBe(Math.min(q.shown, MAX_SHOWN));
        q.facts.forEach((f, i) => {
          if (f.status === "cut") expect(f.rank).toBeNull();
          if (f.status === "shown" && f.rank! <= MAX_SHOWN) expect(q.chunks[f.rank! - 1].states).toContain(i);
        });
      }
    }
  });

  it("the version filter removes every stale chunk", () => {
    const stale = (versions: boolean) => bench.run({ ...SECTIONS, versions }, "dev").questions.flatMap((q) => q.chunks).filter((c) => c.stale).length;
    expect(stale(false)).toBeGreaterThan(0);
    expect(stale(true)).toBe(0);
  });

  it("RRF's k changes a hybrid run and nothing else", () => {
    const rank = (c: BenchConfig) => JSON.stringify(bench.run(c, "dev").questions);
    expect(rank({ ...SECTIONS, retriever: "hybrid", rrfK: 1 })).not.toBe(rank({ ...SECTIONS, retriever: "hybrid", rrfK: 60 }));
    expect(rank({ ...SECTIONS, rrfK: 1 })).toBe(rank({ ...SECTIONS, rrfK: 60 }));
  });

  it("compares two runs question by question, and only on the same questions", () => {
    const a = bench.run(START, "dev"), b = bench.run(SECTIONS, "dev");
    const up = compareRuns(a, b), down = compareRuns(b, a);
    expect([down.aOnly, down.bOnly, down.pValue]).toEqual([up.bOnly, up.aOnly, up.pValue]);
    expect(up.verdict).toMatch(/^Better/);
    expect(down.verdict).toMatch(/^Worse/);
    expect(compareRuns(a, a)).toMatchObject({ aOnly: 0, bOnly: 0, pValue: 1, verdict: "No question changed." });
    expect(compareRuns(b, bench.run({ ...SECTIONS, retriever: "tfidf" }, "dev")).pValue).toBeGreaterThan(0.05);
    expect(() => compareRuns(a, bench.run(START, "test"))).toThrow(RangeError);
  });

  it("names a run, and every cutoff has a label", () => {
    expect(describeConfig(START)).toBe("Fixed windows 30 · BM25 · Top 5");
    expect(describeConfig({ ...START, chunker: "document", retriever: "hybrid", versions: true, rerank: true, cutoff: { words: 150 } }))
      .toBe("Whole documents · Hybrid (BM25 + LSA), k = 60 · version filter · reranked · 150 words");
    for (const c of CUTOFFS) expect(cutoffId(c.value)).toBe(c.id);
  });
});
