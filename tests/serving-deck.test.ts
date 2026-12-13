import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { SERVING_DECK } from "../lib/cards/samples";
import { LABS } from "../lib/labs/catalog";
import { SERVING_LESSONS } from "../lib/lessons/lessons";
import { LOOPS, SKILLS, scoreSkill } from "../lib/readiness/readiness";
import { serving } from "../lib/solvers";

type Card = { id: string; kind: string; topic: string; choices?: string[]; answer?: number | number[]; answers?: number[] };
const byId = (id: string) => SERVING_DECK.cards.find((c) => c.id === id) as unknown as Card;
const predict = (id: string) => { const c = byId(id); return c.choices![c.answer as number]; };
const nums = (id: string) => predict(id).replace(/[[\](),]/g, " ").trim().split(/\s+/).filter((t) => !Number.isNaN(Number(t))).map(Number);
const derive = (id: string) => byId(id).answers!;
const r = (v: number, p: number) => Math.round(v * 10 ** p) / 10 ** p;

// The illustrative model and chip the deck uses: 8B params, 32 layers, d_model 4096, GQA with 8 K/V heads of 128.
const M: serving.ServedModel = { params: 8e9, layers: 32, dModel: 4096, kvHeads: 8, headDim: 128 };
const HW: serving.Accelerator = { peakFlops: 1000e12, bandwidth: 4e12, memory: 80e9 };

describe("Inference Interchange deck", () => {
  it("has enough cards over six topics, with unique ids", () => {
    expect(SERVING_DECK.cards.length).toBeGreaterThanOrEqual(40);
    expect(new Set(SERVING_DECK.cards.map((c) => c.id)).size).toBe(SERVING_DECK.cards.length);
    expect(new Set(SERVING_DECK.cards.map((c) => c.topic))).toEqual(new Set(["sv-kv", "sv-roofline", "sv-batching", "sv-quant", "sv-spec", "sv-cost"]));
    for (const t of ["sv-kv", "sv-roofline", "sv-batching", "sv-quant", "sv-spec", "sv-cost"]) {
      expect(SERVING_LESSONS.some((l) => l.topics.includes(t)), t).toBe(true);
    }
  });

  it("KV-cache answers agree with kvHeadsFor, kvBytesPerToken, kvTokenBudget and maxBatch", () => {
    const perTok = (variant: serving.AttentionVariant) => serving.kvBytesPerToken({ ...M, kvHeads: serving.kvHeadsFor(variant, 32, 8) }) / 1024;
    expect(nums("sv-kv-variants")).toEqual([perTok("mha"), perTok("gqa"), perTok("mqa")]);
    expect(Number(predict("sv-kv-long"))).toBe(r((serving.kvBytesPerToken(M) * 32768) / 1e9, 2));
    expect(nums("sv-max-batch")).toEqual([
      serving.kvTokenBudget(M, 80e9, 0.1),
      serving.maxBatch(M, 80e9, 8192, 0.1),
      serving.maxBatch({ ...M, kvBytes: 1 }, 80e9, 8192, 0.1),
    ]);
    const big = { params: 70e9, layers: 80, dModel: 8192, kvHeads: 8, headDim: 128 };
    const [kib, gb] = derive("sv-derive-kv");
    expect(kib).toBe(serving.kvBytesPerToken(big) / 1024);
    expect(gb).toBeCloseTo((serving.kvBytesPerToken(big) * 16 * 4096) / 1e9, 5);
  });

  it("roofline answers agree with ridgePoint, roofline, prefillCost and decodeCriticalBatch", () => {
    expect(nums("sv-ridge")).toEqual([serving.ridgePoint(HW), serving.arithmeticIntensity(2 * M.params, serving.weightMemory(M))]);
    expect(nums("sv-critical-batch")).toEqual([serving.decodeCriticalBatch(M, HW), serving.decodeCriticalBatch({ ...M, weightBytes: 0.5 }, HW)]);
    const step = serving.roofline(2 * M.params, serving.weightMemory(M), HW);
    expect(step.bound).toBe("memory");
    expect(nums("sv-tpot")).toEqual([r(step.memorySeconds * 1e3, 3), r(step.computeSeconds * 1e3, 3)]);
    const pre = serving.prefillCost(M, 2000);
    const pr = serving.roofline(pre.flops, pre.bytes, HW);
    expect(predict("sv-ttft")).toBe(`${r(pr.computeSeconds * 1e3, 2)} ${r(pr.memorySeconds * 1e3, 2)} ${pr.bound}`);
    // generationLatency's TTFT is exactly this prefill.
    expect(serving.generationLatency(M, HW, { promptLen: 2000, outputTokens: 4 }).ttft).toBeCloseTo(pr.seconds, 12);
    const tput = [1, 64].map((B) => Math.round(B / serving.roofline(2 * M.params * B, serving.weightMemory(M), HW).seconds));
    expect(nums("sv-throughput")).toEqual(tput);
    const [tpot, tps] = derive("sv-derive-int4");
    const s4 = serving.roofline(2 * M.params, serving.weightMemory({ ...M, weightBytes: 0.5 }), HW).seconds;
    expect(tpot).toBeCloseTo(s4 * 1e3, 6);
    expect(tps).toBeCloseTo(1 / s4, 6);
  });

  it("batching answers agree with staticBatching, continuousBatching, percentile and littlesLaw", () => {
    const reqs = [8, 2, 2, 2].map((tokens) => ({ arrival: 0, tokens }));
    const st = serving.staticBatching(reqs, 2), ct = serving.continuousBatching(reqs, 2);
    expect(predict("sv-static-vs-cont")).toBe(`[${st.completion.join(", ")}] [${ct.completion.join(", ")}]`);
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(nums("sv-mean-latency")).toEqual([mean(st.latency), mean(ct.latency)]);
    expect(st.utilisation).toBeCloseTo(0.7, 12);
    expect(ct.utilisation).toBeCloseTo(0.875, 12);
    expect(nums("sv-little")).toEqual([serving.littlesLaw(40, 2.5), 64 / 2.5]);
    expect(serving.percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 50)).toBe(5); // the fixed line of sv-bug-percentile
  });

  it("quantisation answers agree with quantAbsmax, quantAffine, fakeQuant and effectiveBits", () => {
    const a = serving.quantAbsmax([0.5, -1.27, 0.02, 0.9], 8);
    expect(predict("sv-absmax")).toBe(`[${a.q.join(", ")}] ${r(a.scale, 4)}`);
    const f = serving.quantAffine([-0.5, 0, 0.7, 2.0], 4);
    expect(nums("sv-affine")).toEqual([...f.q, f.zeroPoint, ...serving.dequant(f).map((v) => r(v, 3))]);
    const [e1, e2, gb] = nums("sv-eff-bits");
    expect([e1, e2]).toEqual([serving.effectiveBits(4, 128), serving.effectiveBits(4, 128, 16, 16)]);
    expect(gb).toBe(serving.quantisedWeightBytes(8e9, e1) / 1e9);
    // The outlier card: per-tensor error is several times the per-channel error (the numbers themselves come from numpy).
    const [tensorMse, rowMse] = nums("sv-outlier");
    expect(tensorMse / rowMse).toBeGreaterThan(3);
    const W = [[0.03, -0.04, 0.05, 0.01], [0.02, 20, -0.03, 0.04]];
    const mseT = serving.meanSquaredError(W, serving.fakeQuant(W, 4, "absmax", { kind: "tensor" }));
    const mseC = serving.meanSquaredError(W, serving.fakeQuant(W, 4, "absmax", { kind: "channel" }));
    expect(mseT).toBeGreaterThan(mseC);
  });

  it("speculative answers agree with acceptanceRate, residual, expectedTokensPerPass, speculativeSpeedup and optimalGamma", () => {
    const p = [0.5, 0.3, 0.2], q = [0.3, 0.5, 0.2];
    expect(nums("sv-spec-accept")).toEqual([r(serving.acceptanceRate(p, q), 3), ...serving.residual(p, q)]);
    expect(nums("sv-spec-expected")).toEqual([r(serving.expectedTokensPerPass(0.8, 4), 3), r(serving.speculativeSpeedup(0.8, 4, 0.1), 3)]);
    const best = [[0.6, 0.1], [0.9, 0.05], [0.3, 0.5]].flatMap(([a, c]) => { const o = serving.optimalGamma(a, c); return [o.gamma, r(o.speedup, 2)]; });
    expect(nums("sv-spec-gamma")).toEqual(best);
    const [E, sp] = derive("sv-derive-spec");
    expect(E).toBeCloseTo(serving.expectedTokensPerPass(0.7, 3), 6);
    expect(sp).toBeCloseTo(serving.speculativeSpeedup(0.7, 3, 0.05), 6);
    expect(serving.speculativeOutputLaw(p, q).map((v) => r(v, 12))).toEqual(p);
  });

  it("cost answers agree with promptCacheCost, promptCacheBreakEven and cascade", () => {
    const price = { inputPrice: 3e-6, outputPrice: 15e-6, writeMultiplier: 1.25, readMultiplier: 0.1 };
    const c = serving.promptCacheCost({ requests: 1000, prefixTokens: 4000, suffixTokens: 200, outputTokens: 300 }, price);
    expect(nums("sv-prompt-cache")).toEqual([r(c.uncached, 2), r(c.cached, 2), r(c.saving, 2)]);
    expect(nums("sv-cache-break-even")).toEqual([serving.promptCacheBreakEven(price), serving.promptCacheBreakEven({ writeMultiplier: 2, readMultiplier: 0.5 })]);
    const k = serving.cascade({ smallCost: 0.2, largeCost: 3.0, escalateRate: 0.25, smallKeptQuality: 0.9, largeQuality: 0.95 });
    expect(nums("sv-cascade")).toEqual([r(k.cost, 4), r(k.quality, 4), r(k.costSaving, 4)]);
  });

  it("the generated JSON is not stale and mcq answers are spread over all four slots", () => {
    const res = spawnSync("node", ["scripts/gen-serving.mjs", "--check"], { encoding: "utf8" });
    expect(res.stderr).toBe("");
    expect(res.status).toBe(0);
    const idx = SERVING_DECK.cards.filter((c) => c.kind === "mcq").map((c) => (c as unknown as { answer: number }).answer);
    expect(new Set(idx).size).toBe(4);
  }, 60_000);
});

describe("inference-serving Readiness skill", () => {
  const skill = SKILLS.find((s) => s.id === "inference-serving")!;
  const LAB_IDS = ["forge-kv-cache", "forge-quant", "forge-speculative"];
  it("cites the serving deck and the three serving Labs, all of which exist", () => {
    const labIds = new Set(LABS.map((l) => l.id));
    const labs = skill.evidence.filter((e) => e.kind === "lab").map((e) => (e as { id: string }).id);
    expect(labs).toEqual(LAB_IDS);
    for (const id of labs) expect(labIds.has(id)).toBe(true);
    expect(skill.evidence.some((e) => e.kind === "deck" && e.id === "serving")).toBe(true);
  });
  it("is weighed in the applied-AI and ML-engineer system design rounds", () => {
    for (const loop of ["applied-ai", "ml-engineer"]) {
      const round = LOOPS.find((l) => l.id === loop)!.rounds.find((x) => x.id === "design")!;
      expect(round.skills.some((s) => s.skill === "inference-serving"), loop).toBe(true);
    }
  });
  it("scores Lab passes, then the Inference Interchange guardian clear, with every evidence item available", () => {
    const labIds = new Set(LABS.map((l) => l.id));
    const labs = Object.fromEntries(LAB_IDS.map((id) => [id, { passed: true, assisted: false }]));
    const input = { labIds, labs, decks: { serving: SERVING_DECK.cards.map((c) => c.id) }, srs: {}, cleared: [] as string[], journalRuns: 0, now: 0 };
    const res = scoreSkill(skill, input);
    expect(res.score).toBeCloseTo(3 / 5, 6);
    expect(res.coverage).toBeCloseTo(1, 6);
    expect(scoreSkill(skill, { ...input, cleared: ["guardian:inference-interchange"] }).score).toBeCloseTo(4 / 5, 6);
  });
});
