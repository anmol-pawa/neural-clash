import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import {
  acceptanceRate,
  arithmeticIntensity,
  cascade,
  continuousBatching,
  decodeCriticalBatch,
  decodeStepCost,
  dequant,
  effectiveBits,
  expectedTokensPerPass,
  fakeQuant,
  generationLatency,
  kvBytesPerToken,
  kvHeadsFor,
  kvTokenBudget,
  littlesLaw,
  maxBatch,
  meanSquaredError,
  optimalGamma,
  percentile,
  prefillCost,
  promptCacheBreakEven,
  promptCacheCost,
  quantAbsmax,
  quantAffine,
  quantisedWeightBytes,
  residual,
  ridgePoint,
  roofline,
  roundHalfEven,
  sampleIndex,
  speculativeOutputLaw,
  speculativeSpeedup,
  speculativeStep,
  staticBatching,
  type Accelerator,
  type ServeRequest,
  type ServedModel,
} from "../lib/solvers/serving";

const python = findPython() as string;

function py(script: string, input: unknown): unknown {
  const r = spawnSync(python, ["-I", "-c", `import json, sys\nimport numpy as np\n${script}`], {
    input: JSON.stringify(input),
    encoding: "utf8",
    timeout: 120_000,
  });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randDist(r: () => number, k: number): number[] {
  const w = Array.from({ length: k }, () => r() + 0.01);
  const z = w.reduce((a, b) => a + b, 0);
  return w.map((v) => v / z);
}

// An 8B-class shape with GQA (32 query heads, 8 kv heads); every number here is a parameter, not a product claim.
const MODEL: ServedModel = { params: 8e9, layers: 32, dModel: 4096, kvHeads: 8, headDim: 128, weightBytes: 2, kvBytes: 2 };
const HW: Accelerator = { peakFlops: 1e15, bandwidth: 3e12, memory: 80e9 };

describe("KV cache and memory budget", () => {
  it("counts kv heads per attention variant", () => {
    expect(kvHeadsFor("mha", 32)).toBe(32);
    expect(kvHeadsFor("gqa", 32, 8)).toBe(8);
    expect(kvHeadsFor("mqa", 32)).toBe(1);
    expect(() => kvHeadsFor("gqa", 32, 5)).toThrow();
  });

  it("sizes the cache per token and shrinks it with GQA", () => {
    expect(kvBytesPerToken(MODEL)).toBe(2 * 32 * 8 * 128 * 2); // 128 KiB
    const mha = kvBytesPerToken({ ...MODEL, kvHeads: kvHeadsFor("mha", 32) });
    expect(mha / kvBytesPerToken(MODEL)).toBe(4);
  });

  it("fits tokens and sequences after the weights and the reserve", () => {
    const tokens = kvTokenBudget(MODEL, 80e9, 0.1);
    expect(tokens).toBe(Math.floor((72e9 - 16e9) / 131072));
    expect(maxBatch(MODEL, 80e9, 8192, 0.1)).toBe(Math.floor(tokens / 8192));
    expect(kvTokenBudget(MODEL, 16e9, 0)).toBe(0);
  });
});

describe("roofline, prefill and decode", () => {
  it("switches from memory- to compute-bound at the ridge point", () => {
    const ridge = ridgePoint(HW);
    const bytes = 1e9;
    expect(roofline(0.5 * ridge * bytes, bytes, HW).bound).toBe("memory");
    expect(roofline(2 * ridge * bytes, bytes, HW).bound).toBe("compute");
    const r = roofline(ridge * bytes, bytes, HW);
    expect(r.computeSeconds).toBeCloseTo(r.memorySeconds, 12);
  });

  it("prefill attention work equals the sum of the decode steps that would rebuild it", () => {
    for (const P of [1, 7, 64]) {
      const pre = prefillCost(MODEL, P).flops - 2 * MODEL.params * P;
      let steps = 0;
      for (let t = 1; t <= P; t++) steps += decodeStepCost(MODEL, t).flops - 2 * MODEL.params;
      expect(pre).toBe(steps);
    }
  });

  it("decode at batch 1 is memory-bound, prefill of a long prompt is compute-bound", () => {
    const r = generationLatency(MODEL, HW, { promptLen: 2048, outputTokens: 128 });
    expect(r.prefillBound).toBe("compute");
    expect(r.decodeBound).toBe("memory");
    expect(r.endToEnd).toBeCloseTo(r.ttft + 127 * r.tpot, 12);
    // a memory-bound decode step takes about weights / bandwidth
    expect(r.tpot).toBeGreaterThan(16e9 / 3e12);
    expect(r.tpot).toBeLessThan(1.1 * (16e9 / 3e12));
  });

  it("batching raises throughput while decode stays memory-bound, and n = 1 is just the prefill", () => {
    const one = generationLatency(MODEL, HW, { promptLen: 512, outputTokens: 64, batch: 1 });
    const many = generationLatency(MODEL, HW, { promptLen: 512, outputTokens: 64, batch: 16 });
    expect(many.throughput).toBeGreaterThan(10 * one.throughput);
    expect(many.tpot).toBeLessThan(2 * one.tpot);
    const single = generationLatency(MODEL, HW, { promptLen: 512, outputTokens: 1 });
    expect(single.endToEnd).toBe(single.ttft);
    expect(single.tpot).toBe(0);
  });

  it("the critical decode batch puts weight-only intensity at the ridge", () => {
    const B = decodeCriticalBatch(MODEL, HW);
    const flops = 2 * MODEL.params * B;
    expect(arithmeticIntensity(flops, MODEL.params * 2)).toBeCloseTo(ridgePoint(HW), 9);
  });
});

describe("batching", () => {
  const reqs: ServeRequest[] = [
    { arrival: 0, tokens: 1 },
    { arrival: 0, tokens: 5 },
    { arrival: 0, tokens: 1 },
    { arrival: 0, tokens: 1 },
  ];

  it("static batching holds slots until the longest request ends", () => {
    const r = staticBatching(reqs, 2);
    expect(r.completion).toEqual([5, 5, 6, 6]);
    expect(r.makespan).toBe(6);
    expect(r.utilisation).toBeCloseTo(8 / 12, 12);
  });

  it("continuous batching refills a slot on the next step", () => {
    const r = continuousBatching(reqs, 2);
    expect(r.completion).toEqual([1, 5, 2, 3]);
    expect(r.makespan).toBe(5);
    expect(r.utilisation).toBeCloseTo(8 / 10, 12);
  });

  it("jumps idle gaps to the next arrival", () => {
    const gap: ServeRequest[] = [{ arrival: 0, tokens: 2 }, { arrival: 10, tokens: 3 }];
    expect(staticBatching(gap, 4).completion).toEqual([2, 13]);
    expect(continuousBatching(gap, 4).completion).toEqual([2, 13]);
  });

  it("obeys invariants on random workloads", () => {
    const r = rng(7);
    for (let trial = 0; trial < 200; trial++) {
      const n = 1 + Math.floor(r() * 12);
      const w = Array.from({ length: n }, () => ({ arrival: Math.floor(r() * 20), tokens: 1 + Math.floor(r() * 9) }));
      const slots = 1 + Math.floor(r() * 4);
      const s = staticBatching(w, slots), c = continuousBatching(w, slots);
      for (const res of [s, c]) {
        res.completion.forEach((t, i) => expect(t).toBeGreaterThanOrEqual(w[i].arrival + w[i].tokens));
        expect(res.utilisation).toBeLessThanOrEqual(1 + 1e-12);
        expect(res.utilisation).toBeGreaterThan(0);
      }
      if (slots >= n) c.completion.forEach((t, i) => expect(t).toBe(w[i].arrival + w[i].tokens));
      if (slots === 1) expect(s.completion).toEqual(c.completion);
    }
  });
});

describe("quantisation", () => {
  it("rounds half to even like numpy", () => {
    expect([0.5, 1.5, 2.5, -0.5, -1.5, -2.5, 2.4, -2.6].map((v) => roundHalfEven(v) + 0)).toEqual([0, 2, 2, 0, -2, -2, 2, -3]);
  });

  it("matches a numpy reference for absmax and affine, per tensor, per channel and per group", () => {
    const r = rng(11);
    const w = Array.from({ length: 6 }, () => Array.from({ length: 16 }, () => (r() * 2 - 1) * (1 + 3 * r())));
    w[2][5] = 9; // an outlier
    const cases: { bits: number; scheme: "absmax" | "affine"; g: { kind: "tensor" } | { kind: "channel" } | { kind: "group"; size: number } }[] = [];
    for (const bits of [8, 4]) {
      for (const scheme of ["absmax", "affine"] as const) {
        cases.push({ bits, scheme, g: { kind: "tensor" } }, { bits, scheme, g: { kind: "channel" } }, { bits, scheme, g: { kind: "group", size: 4 } });
      }
    }
    const got = cases.map((c) => fakeQuant(w, c.bits, c.scheme, c.g));
    const ref = py(
      `
d = json.load(sys.stdin)
W = np.array(d["w"])
def absmax(x, b):
    qmax = 2 ** (b - 1) - 1
    a = np.abs(x).max()
    s = 1.0 if a == 0 else a / qmax
    return np.clip(np.round(x / s), -qmax, qmax) * s
def affine(x, b):
    L = 2 ** b - 1
    lo, hi = min(0.0, x.min()), max(0.0, x.max())
    s = 1.0 if hi == lo else (hi - lo) / L
    zp = np.clip(np.round(-lo / s), 0, L)
    return (np.clip(np.round(x / s) + zp, 0, L) - zp) * s
out = []
for c in d["cases"]:
    f = absmax if c["scheme"] == "absmax" else affine
    g = c["g"]
    if g["kind"] == "tensor":
        out.append(f(W, c["bits"]).tolist())
    elif g["kind"] == "channel":
        out.append(np.stack([f(row, c["bits"]) for row in W]).tolist())
    else:
        k = g["size"]
        out.append(np.stack([np.concatenate([f(row[s:s + k], c["bits"]) for s in range(0, W.shape[1], k)]) for row in W]).tolist())
print(json.dumps(out))
`,
      { w, cases },
    ) as number[][][];
    got.forEach((m, i) => m.forEach((row, a) => row.forEach((v, b) => expect(v).toBeCloseTo(ref[i][a][b], 12))));
  });

  it("bounds absmax error by half a step and keeps zero exact under affine", () => {
    const r = rng(3);
    const x = Array.from({ length: 64 }, () => r() * 4 - 1);
    const qa = quantAbsmax(x, 4);
    dequant(qa).forEach((v, i) => expect(Math.abs(v - x[i])).toBeLessThanOrEqual(qa.scale / 2 + 1e-12));
    const qf = quantAffine([...x, 0], 4);
    expect(dequant(qf)[64]).toBe(0);
    expect(quantAbsmax([0, 0], 8).q).toEqual([0, 0]);
  });

  it("an outlier ruins per-tensor scales; finer granularity recovers", () => {
    const r = rng(5);
    const w = Array.from({ length: 8 }, () => Array.from({ length: 32 }, () => r() * 0.2 - 0.1));
    w[0][0] = 20;
    const t = meanSquaredError(w, fakeQuant(w, 4, "absmax", { kind: "tensor" }));
    const ch = meanSquaredError(w, fakeQuant(w, 4, "absmax", { kind: "channel" }));
    const gr = meanSquaredError(w, fakeQuant(w, 4, "absmax", { kind: "group", size: 8 }));
    expect(t).toBeGreaterThan(5 * ch);
    expect(gr).toBeLessThan(ch);
    expect(meanSquaredError(w, fakeQuant(w, 8, "absmax", { kind: "channel" }))).toBeLessThan(ch);
  });

  it("counts storage bits and bytes", () => {
    expect(effectiveBits(4, 128)).toBe(4.125);
    expect(effectiveBits(4, 64, 16, 16)).toBe(4.5);
    expect(quantisedWeightBytes(8e9, 4.125)).toBe(4.125e9);
  });
});

describe("speculative decoding", () => {
  it("expected tokens per pass hits the limits and matches simulation", () => {
    expect(expectedTokensPerPass(0, 4)).toBe(1);
    expect(expectedTokensPerPass(1, 4)).toBe(5);
    const r = rng(9);
    for (const [alpha, gamma] of [[0.6, 4], [0.8, 3], [0.3, 6]] as const) {
      let total = 0;
      const N = 100_000;
      for (let k = 0; k < N; k++) {
        let n = 0;
        while (n < gamma && r() < alpha) n++;
        total += n + 1;
      }
      expect(total / N).toBeCloseTo(expectedTokensPerPass(alpha, gamma), 1);
    }
  });

  it("finds the best draft length by brute force", () => {
    for (const [alpha, c] of [[0.8, 0.05], [0.5, 0.2], [0.9, 0.01], [0.2, 0.5]] as const) {
      const best = optimalGamma(alpha, c, 16);
      for (let g = 1; g <= 16; g++) expect(speculativeSpeedup(alpha, g, c)).toBeLessThanOrEqual(best.speedup + 1e-12);
    }
    expect(optimalGamma(0.2, 0.5).speedup).toBeLessThan(1); // a bad draft model slows decoding down
  });

  it("acceptance is 1 - total variation, and the output law equals the target exactly", () => {
    const r = rng(13);
    for (let trial = 0; trial < 50; trial++) {
      const p = randDist(r, 6), q = randDist(r, 6);
      const tv = 0.5 * p.reduce((s, v, i) => s + Math.abs(v - q[i]), 0);
      expect(acceptanceRate(p, q)).toBeCloseTo(1 - tv, 12);
      speculativeOutputLaw(p, q).forEach((v, i) => expect(v).toBeCloseTo(p[i], 12));
      expect(residual(p, q).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    }
    expect(residual([0.5, 0.5], [0.5, 0.5])).toEqual([0.5, 0.5]);
  });

  it("the sampled accept/residual rule reproduces the target distribution", () => {
    const r = rng(17);
    const p = [0.5, 0.3, 0.15, 0.05], q = [0.1, 0.2, 0.3, 0.4];
    const counts = [0, 0, 0, 0];
    let accepted = 0;
    const N = 200_000;
    for (let k = 0; k < N; k++) {
      const x = sampleIndex(q, r());
      const s = speculativeStep(p, q, x, r(), r());
      counts[s.token]++;
      if (s.accepted) accepted++;
    }
    counts.forEach((c, i) => expect(Math.abs(c / N - p[i])).toBeLessThan(0.005));
    expect(Math.abs(accepted / N - acceptanceRate(p, q))).toBeLessThan(0.005);
  });
});

describe("latency statistics, caching and cascades", () => {
  it("nearest-rank percentiles match numpy's inverted_cdf", () => {
    const r = rng(21);
    const xs = Array.from({ length: 37 }, () => Math.round(r() * 1000));
    const pcts = [1, 25, 50, 90, 95, 99, 100];
    const ref = py(`d = json.load(sys.stdin)\nprint(json.dumps([float(np.percentile(d["x"], p, method="inverted_cdf")) for p in d["p"]]))`, { x: xs, p: pcts }) as number[];
    expect(pcts.map((p) => percentile(xs, p))).toEqual(ref);
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95)).toBe(10);
    expect(littlesLaw(20, 0.5)).toBe(10);
  });

  it("prompt caching breaks even exactly where the costs cross", () => {
    for (const [write, read] of [[1.25, 0.1], [1, 0.5], [2, 0.1], [1.25, 0.9]] as const) {
      const price = { inputPrice: 3e-6, outputPrice: 15e-6, writeMultiplier: write, readMultiplier: read };
      const be = promptCacheBreakEven(price);
      const at = (n: number) => promptCacheCost({ requests: n, prefixTokens: 10_000, suffixTokens: 200, outputTokens: 300 }, price);
      expect(at(be).cached).toBeLessThan(at(be).uncached);
      if (be > 1) expect(at(be - 1).cached).toBeGreaterThanOrEqual(at(be - 1).uncached - 1e-15);
    }
    expect(promptCacheBreakEven({ writeMultiplier: 1.25, readMultiplier: 1 })).toBe(Infinity);
  });

  it("a cascade costs the small model plus the escalated share of the large one", () => {
    const c = cascade({ smallCost: 1, largeCost: 10, escalateRate: 0.3, smallKeptQuality: 0.9, largeQuality: 0.95 });
    expect(c.cost).toBeCloseTo(4, 12);
    expect(c.costSaving).toBeCloseTo(0.6, 12);
    expect(c.quality).toBeCloseTo(0.7 * 0.9 + 0.3 * 0.95, 12);
  });
});
