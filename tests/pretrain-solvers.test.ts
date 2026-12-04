import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { blockParams } from "../lib/solvers/transformer";
import {
  BESIROGLU_2024,
  BF16,
  FP16,
  FP8_E5M2,
  HOFFMANN_2022,
  RECOMPUTE_FLOP_FACTOR,
  bestCheckpointSegments,
  checkpointMemory,
  computeOptimal,
  droppedTokens,
  epochsPerSource,
  epsilon,
  expertCapacity,
  forwardFlopsPerToken,
  gpuHours,
  jaccard,
  lshCandidateProb,
  lshThreshold,
  matmulParams,
  maxFinite,
  measuredMfu,
  mixtureWeights,
  moeParams,
  parametricLoss,
  pipelineBubble,
  ratioRule,
  ringAllReduceBytes,
  roundToFormat,
  shingles,
  smallestSubnormal,
  switchBalanceLoss,
  trainingCost,
  trainingFlops6ND,
  trainingFlopsExact,
  wallClockDays,
  zeroBytesPerGpu,
  type LmShape,
} from "../lib/solvers/pretrain";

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

/** Seeded PRNG (mulberry32) so the simulations are repeatable. */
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

describe("compute", () => {
  const shape: LmShape = { dModel: 64, dFF: 256, layers: 4, vocab: 100, ctx: 32 };

  it("forward FLOPs per token = 2 x matmul params + 4 L T d", () => {
    const { dModel: d, layers: L, ctx: T } = shape;
    expect(forwardFlopsPerToken(shape)).toBe(2 * matmulParams(shape) + 4 * L * T * d);
    expect(trainingFlopsExact(shape, 1000)).toBe(3 * forwardFlopsPerToken(shape) * 1000);
  });

  it("6ND is close to the exact count when T is small next to d, and undercounts as T grows", () => {
    const big: LmShape = { dModel: 4096, dFF: 16384, layers: 32, vocab: 50_000, ctx: 2048 };
    const N = matmulParams(big);
    const exact = trainingFlopsExact(big, 1e9);
    const approx = trainingFlops6ND(N, 1e9);
    expect(exact / approx - 1).toBeCloseTo((4 * 32 * 2048 * 4096) / (2 * N), 10);
    expect(exact / approx).toBeLessThan(1.1); // about 8% here: 4 L T d / (2 N)
    expect(trainingFlopsExact({ ...big, ctx: 32_768 }, 1e9) / approx).toBeGreaterThan(1.5);
  });

  it("matmul params ignore biases, norms and the embedding lookup", () => {
    const { dModel: d, dFF: f, layers: L } = shape;
    expect(L * blockParams({ dModel: d, dFF: f }) - (matmulParams(shape) - d * shape.vocab)).toBe(L * (f + d + 4 * d));
  });

  it("GPU-hours, days, cost and MFU are consistent", () => {
    const flops = trainingFlops6ND(1e9, 20e9); // 1.2e20
    const hw = { peakFlops: 1e15, mfu: 0.4 };
    const h = gpuHours(flops, hw);
    expect(h).toBeCloseTo(1.2e20 / 4e14 / 3600, 9);
    expect(wallClockDays(h, 8)).toBeCloseTo(h / 192, 12);
    expect(trainingCost(h, 2)).toBeCloseTo(2 * h, 9);
    // Tokens/s that 8 GPUs reach at 40% MFU on a 1B model gives back 0.4.
    const tps = (8 * 1e15 * 0.4) / 6e9;
    expect(measuredMfu(tps, 1e9, 8, 1e15)).toBeCloseTo(0.4, 12);
    expect(() => gpuHours(flops, { peakFlops: 1e15, mfu: 0 })).toThrow();
  });
});

describe("scaling laws", () => {
  it("records both published fits", () => {
    expect(HOFFMANN_2022).toEqual({ E: 1.6934, A: 406.4, B: 410.7, alpha: 0.3392, beta: 0.2849 });
    expect(BESIROGLU_2024).toEqual({ E: 1.8172, A: 482.01, B: 2085.43, alpha: 0.3478, beta: 0.3658 });
  });

  it("the closed-form optimum matches a native numpy search along C = 6ND", () => {
    const budgets = [1e19, 1e21, 5.88e23, 1e25];
    for (const fit of [HOFFMANN_2022, BESIROGLU_2024]) {
      const got = py(
        `inp = json.load(sys.stdin)
f = inp["fit"]
out = []
for C in inp["budgets"]:
    lo, hi = 6.0, 16.0
    for _ in range(4):
        N = np.logspace(lo, hi, 20001)
        D = C / (6 * N)
        L = f["E"] + f["A"] / N ** f["alpha"] + f["B"] / D ** f["beta"]
        i = int(np.argmin(L))
        lo, hi = np.log10(N[max(i - 2, 0)]), np.log10(N[min(i + 2, len(N) - 1)])
    out.append([float(N[i]), float(L[i])])
print(json.dumps(out))`,
        { fit, budgets },
      ) as number[][];
      budgets.forEach((C, j) => {
        const opt = computeOptimal(C, fit);
        expect(opt.params / got[j][0]).toBeCloseTo(1, 4);
        expect(opt.loss).toBeCloseTo(got[j][1], 9);
        expect(6 * opt.params * opt.tokens).toBeCloseTo(C, -Math.floor(Math.log10(C)) + 9);
        // Moving away from the optimum along the budget raises the loss.
        expect(parametricLoss(opt.params * 2, opt.tokens / 2, fit)).toBeGreaterThan(opt.loss);
        expect(parametricLoss(opt.params / 2, opt.tokens * 2, fit)).toBeGreaterThan(opt.loss);
      });
    }
  });

  it("N* grows as C^(b/(a+b)): the two fits disagree on whether tokens per parameter rise or fall with compute", () => {
    for (const fit of [HOFFMANN_2022, BESIROGLU_2024]) {
      const r = computeOptimal(1e24, fit).params / computeOptimal(1e22, fit).params;
      expect(Math.log10(r) / 2).toBeCloseTo(fit.beta / (fit.alpha + fit.beta), 10);
    }
    const tpp = (C: number, fit = HOFFMANN_2022) => computeOptimal(C, fit).tokens / computeOptimal(C, fit).params;
    expect(tpp(1e24)).toBeGreaterThan(tpp(1e22));
    expect(tpp(1e24, BESIROGLU_2024)).toBeLessThan(tpp(1e22, BESIROGLU_2024));
  });

  it("at Chinchilla's budget the original fit's optimum is far smaller than the replication's (the replication's point)", () => {
    const h = computeOptimal(5.88e23, HOFFMANN_2022);
    const b = computeOptimal(5.88e23, BESIROGLU_2024);
    expect(h.params).toBeLessThan(4.5e10);
    expect(h.tokens / h.params).toBeGreaterThan(50);
    expect(b.params / 7e10).toBeCloseTo(1, 0);
    expect(b.tokens / b.params).toBeGreaterThan(15);
    expect(b.tokens / b.params).toBeLessThan(25);
  });

  it("the 20 tokens-per-parameter rule spends the whole budget", () => {
    const r = ratioRule(5.88e23);
    expect(r.tokens / r.params).toBeCloseTo(20, 12);
    expect(6 * r.params * r.tokens).toBeCloseTo(5.88e23, -14);
    expect(r.params / 7e10).toBeCloseTo(1, 1);
  });
});

describe("memory and parallelism", () => {
  it("mixed-precision Adam: 16 bytes/param, and ZeRO stages shard optimizer, then grads, then weights", () => {
    const N = 7e9;
    expect(zeroBytesPerGpu(N, 8, 0)).toBe(16 * N);
    expect(zeroBytesPerGpu(N, 8, 1)).toBe(4 * N + (12 * N) / 8);
    expect(zeroBytesPerGpu(N, 8, 2)).toBe(2 * N + (14 * N) / 8);
    expect(zeroBytesPerGpu(N, 8, 3)).toBe((16 * N) / 8);
    expect(zeroBytesPerGpu(N, 1, 3)).toBe(zeroBytesPerGpu(N, 1, 0));
  });

  it("pipeline bubble matches a simulated GPipe forward schedule", () => {
    for (const [p, m] of [[4, 1], [4, 4], [4, 16], [8, 32]]) {
      // Stage s works on micro-batch j in slot s + j; the schedule lasts m + p - 1 slots.
      const slots = m + p - 1;
      let busy = 0;
      for (let s = 0; s < p; s++) for (let j = 0; j < m; j++) if (s + j < slots) busy++;
      expect(pipelineBubble(p, m)).toBeCloseTo(1 - busy / (p * slots), 12);
    }
    expect(pipelineBubble(1, 5)).toBe(0);
  });

  it("ring all-reduce: a simulated ring sums correctly and each rank sends 2 (n-1)/n of the buffer", () => {
    const r = rng(7);
    for (const n of [2, 3, 5, 8]) {
      const len = n * 3;
      const data = Array.from({ length: n }, () => Array.from({ length: len }, () => Math.round(r() * 100)));
      const want = data[0].map((_, k) => data.reduce((s, row) => s + row[k], 0));
      const buf = data.map((row) => row.slice());
      const chunk = (c: number) => Array.from({ length: len / n }, (_, i) => ((c % n) + n) % n * (len / n) + i);
      let sent = 0;
      // Reduce-scatter: at step t, rank i sends chunk (i - t) to rank i + 1, which adds it.
      for (let t = 0; t < n - 1; t++) {
        const msgs = buf.map((row, i) => chunk(i - t).map((k) => [k, row[k]] as const));
        msgs.forEach((msg, i) => {
          sent += msg.length;
          for (const [k, v] of msg) buf[(i + 1) % n][k] += v;
        });
      }
      // All-gather: rank i owns the full sum of chunk (i + 1) and passes completed chunks around.
      for (let t = 0; t < n - 1; t++) {
        const msgs = buf.map((row, i) => chunk(i + 1 - t).map((k) => [k, row[k]] as const));
        msgs.forEach((msg, i) => {
          sent += msg.length;
          for (const [k, v] of msg) buf[(i + 1) % n][k] = v;
        });
      }
      for (const row of buf) expect(row).toEqual(want);
      expect(sent / n).toBeCloseTo(ringAllReduceBytes(len, n), 12);
    }
  });

  it("activation checkpointing: about 2 sqrt(L) memory at k = sqrt(L), for one extra forward pass", () => {
    expect(checkpointMemory(16, 1)).toBe(17);
    expect(bestCheckpointSegments(16)).toEqual({ segments: 4, memory: 8 });
    expect(bestCheckpointSegments(100)).toEqual({ segments: 10, memory: 20 });
    expect(RECOMPUTE_FLOP_FACTOR).toBeCloseTo(8 / 6, 15);
  });
});

describe("number formats", () => {
  it("fp16 rounding matches numpy float16 on random, subnormal and overflow values", () => {
    const r = rng(11);
    const xs: number[] = [65504, 65519.99, 65520, -70000, 1 + 2 ** -11, 1 + 3 * 2 ** -11, 2 ** -24, 2 ** -25, 1.5 * 2 ** -25, 3e-8, 0.1, -0.1, 1e-5];
    for (let i = 0; i < 400; i++) xs.push((r() - 0.5) * 10 ** (Math.floor(r() * 14) - 9));
    const got = py(`xs = json.load(sys.stdin)\nprint(json.dumps([repr(float(np.float16(x))) for x in xs]))`, xs) as string[];
    xs.forEach((x, i) => expect(roundToFormat(x, FP16)).toBe(Number(got[i].replace("inf", "Infinity"))));
  });

  it("bf16 rounding matches the round-to-nearest-even bit trick on float32 inputs", () => {
    const r = rng(12);
    const xs: number[] = [1 + 2 ** -8, 1 + 3 * 2 ** -8, 3.0e38, -3.4e38, 1e-39, 1e-45];
    for (let i = 0; i < 400; i++) xs.push(Math.fround((r() - 0.5) * 10 ** (Math.floor(r() * 60) - 30)));
    const got = py(
      `xs = np.array(json.load(sys.stdin), dtype=np.float32)
b = xs.view(np.uint32).astype(np.uint64)
b = (b + 0x7FFF + ((b >> 16) & 1)) & 0xFFFF0000
print(json.dumps([repr(float(v)) for v in b.astype(np.uint32).view(np.float32)]))`,
      xs.map(Math.fround),
    ) as string[];
    xs.forEach((x, i) => expect(roundToFormat(Math.fround(x), BF16)).toBe(Number(got[i].replace("inf", "Infinity"))));
  });

  it("format facts: range, precision and the underflow that loss scaling fixes", () => {
    expect(maxFinite(FP16)).toBe(65504);
    expect(maxFinite(FP8_E5M2)).toBe(57344);
    expect(maxFinite(BF16)).toBeGreaterThan(3.38e38);
    expect(epsilon(FP16)).toBe(2 ** -10);
    expect(epsilon(BF16)).toBe(2 ** -7);
    expect(smallestSubnormal(FP16)).toBe(2 ** -24);
    expect(roundToFormat(1.125, FP8_E5M2)).toBe(1); // tie, to even
    expect(roundToFormat(1.375, FP8_E5M2)).toBe(1.5);
    // A 1e-8 gradient vanishes in fp16 but survives with a loss scale of 1024, and bf16 keeps it without scaling.
    expect(roundToFormat(1e-8, FP16)).toBe(0);
    expect(roundToFormat(1e-8 * 1024, FP16)).toBeGreaterThan(0);
    expect(roundToFormat(1e-8, BF16)).toBeGreaterThan(0);
    // bf16 cannot tell 256 from 257.
    expect(roundToFormat(257, BF16)).toBe(256);
    expect(roundToFormat(257, FP16)).toBe(257);
  });
});

describe("mixture of experts", () => {
  it("total vs active parameters", () => {
    expect(moeParams({ experts: 8, topK: 2, expertParams: 100, denseParams: 50 })).toEqual({ total: 850, active: 250 });
  });

  it("capacity and drops", () => {
    expect(expertCapacity(1000, 8, 1.25)).toBe(157);
    expect(expertCapacity(1000, 8, 1.0, 2)).toBe(250);
    expect(droppedTokens([300, 100, 157, 160], 157)).toBe(146);
  });

  it("the balance loss is 1 when uniform and E when everything goes to one confident expert", () => {
    expect(switchBalanceLoss([0.25, 0.25, 0.25, 0.25], [0.25, 0.25, 0.25, 0.25])).toBeCloseTo(1, 15);
    expect(switchBalanceLoss([1, 0, 0, 0], [1, 0, 0, 0])).toBe(4);
    expect(() => switchBalanceLoss([1], [0.5, 0.5])).toThrow();
  });
});

describe("dedup and data mixtures", () => {
  it("shingles and Jaccard", () => {
    expect([...shingles("abcab", 2)].sort()).toEqual(["ab", "bc", "ca"]);
    expect(jaccard(shingles("the cat sat", 3), shingles("the cat sat", 3))).toBe(1);
    expect(jaccard(new Set([1, 2, 3]), new Set([2, 3, 4]))).toBeCloseTo(0.5, 15);
    expect(jaccard(new Set(), new Set())).toBe(1);
  });

  it("the LSH candidate probability matches a seeded MinHash simulation", () => {
    const r = rng(3);
    const U = 60;
    const A = new Set(Array.from({ length: 45 }, (_, i) => i)); // 0..44
    const B = new Set(Array.from({ length: 45 }, (_, i) => i + 15)); // 15..59, |A n B| = 30, s = 0.5
    expect(jaccard(A, B)).toBe(0.5);
    const bands = 8, rows = 4, trials = 3000;
    let hits = 0;
    for (let t = 0; t < trials; t++) {
      let hit = false;
      for (let b = 0; b < bands; b++) {
        let all = true;
        for (let row = 0; row < rows; row++) {
          const perm = Array.from({ length: U }, (_, i) => i);
          for (let i = U - 1; i > 0; i--) {
            const j = Math.floor(r() * (i + 1));
            [perm[i], perm[j]] = [perm[j], perm[i]];
          }
          const mh = (S: Set<number>) => Math.min(...[...S].map((x) => perm[x]));
          if (mh(A) !== mh(B)) all = false;
        }
        if (all) hit = true;
      }
      if (hit) hits++;
    }
    expect(Math.abs(hits / trials - lshCandidateProb(0.5, bands, rows))).toBeLessThan(0.03);
    expect(lshThreshold(20, 5)).toBeCloseTo(0.5493, 4);
    expect(lshCandidateProb(0.9, 20, 5)).toBeGreaterThan(0.99);
    expect(lshCandidateProb(0.2, 20, 5)).toBeLessThan(0.01);
  });

  it("mixture weights: alpha < 1 up-weights small sources, so they repeat more epochs", () => {
    const sizes = [900, 90, 10];
    expect(mixtureWeights(sizes, 1)).toEqual([0.9, 0.09, 0.01]);
    const w = mixtureWeights(sizes, 0.5);
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 15);
    expect(w[2]).toBeGreaterThan(0.01);
    const ep = epochsPerSource(sizes, w, 1000);
    expect(ep[2]).toBeGreaterThan(ep[0]);
    expect(epochsPerSource(sizes, mixtureWeights(sizes, 1), 1000)).toEqual([1, 1, 1].map((x, i) => (x * [0.9, 0.09, 0.01][i] * 1000) / sizes[i]));
  });
});
