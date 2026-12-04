// Pretraining solvers for Pretrain Peaks (CUR T3): compute, cost, scaling laws, memory, parallelism, number formats,
// mixture-of-experts, dedup and data mixtures. Pure arithmetic; every number shown in T3 content comes from here or from
// a native run cross-checked against it. Hardware speeds and prices are always parameters, never baked-in facts.
import { blockFlops, type BlockShape } from "./transformer";

// ---------------------------------------------------------------- compute

/** The standard estimate: training costs about 6 FLOPs per parameter per token (2 forward + 4 backward). */
export function trainingFlops6ND(params: number, tokens: number): number {
  return 6 * params * tokens;
}

export interface LmShape extends BlockShape {
  layers: number;
  vocab: number;
  /** Context length T used during training. */
  ctx: number;
}

/** Parameters that take part in matmuls: the blocks' weight matrices and the LM head (no embedding lookup, biases or norms). */
export function matmulParams({ dModel: d, dFF: f, layers, vocab }: LmShape): number {
  return layers * (4 * d * d + 2 * d * f) + d * vocab;
}

/** Forward FLOPs per token with Forge 13's convention (full T x T attention, multiply-add = 2): 2 * matmulParams + 4 L T d. */
export function forwardFlopsPerToken(s: LmShape): number {
  return (s.layers * blockFlops(s.ctx, s)) / s.ctx + 2 * s.dModel * s.vocab;
}

/** Training FLOPs with the attention term: backward is about twice the forward, so 3x forward per token. */
export function trainingFlopsExact(s: LmShape, tokens: number): number {
  return 3 * forwardFlopsPerToken(s) * tokens;
}

export interface Hardware {
  /** Peak dense FLOP/s of one accelerator in the training number format (a parameter, labelled illustrative in content). */
  peakFlops: number;
  /** Model FLOPs utilisation: achieved useful FLOP/s divided by peak, in (0, 1]. */
  mfu: number;
}

export function gpuHours(flops: number, hw: Hardware): number {
  if (!(hw.mfu > 0 && hw.mfu <= 1)) throw new RangeError("mfu must be in (0, 1]");
  return flops / (hw.peakFlops * hw.mfu) / 3600;
}

export function wallClockDays(hours: number, gpus: number): number {
  return hours / gpus / 24;
}

/** Illustrative cost: GPU-hours times a price per GPU-hour supplied by the caller. */
export function trainingCost(hours: number, pricePerGpuHour: number): number {
  return hours * pricePerGpuHour;
}

/** Measured MFU from throughput, using the 6N FLOPs-per-token estimate. */
export function measuredMfu(tokensPerSecond: number, params: number, gpus: number, peakFlops: number): number {
  return (tokensPerSecond * 6 * params) / (gpus * peakFlops);
}

// ---------------------------------------------------------------- scaling laws

/** Parametric loss L(N, D) = E + A / N^alpha + B / D^beta. */
export interface LossFit {
  E: number;
  A: number;
  B: number;
  alpha: number;
  beta: number;
}

/** Hoffmann et al. (2022) "approach 3" fit, as reported to four places in the 2024 replication. */
export const HOFFMANN_2022: LossFit = { E: 1.6934, A: 406.4, B: 410.7, alpha: 0.3392, beta: 0.2849 };
/** Besiroglu et al. (2024) refit of the same data ("Chinchilla Scaling: A replication attempt"). */
export const BESIROGLU_2024: LossFit = { E: 1.8172, A: 482.01, B: 2085.43, alpha: 0.3478, beta: 0.3658 };

export function parametricLoss(params: number, tokens: number, fit: LossFit): number {
  return fit.E + fit.A / params ** fit.alpha + fit.B / tokens ** fit.beta;
}

/**
 * Compute-optimal split of a budget C = 6 N D under a parametric fit. Setting d/dN of A N^-a + B (6N/C)^b to zero gives
 * N* = G (C/6)^(b/(a+b)) with G = (aA / (bB))^(1/(a+b)), and D* = C / (6 N*).
 */
export function computeOptimal(flops: number, fit: LossFit): { params: number; tokens: number; loss: number } {
  const { A, B, alpha: a, beta: b } = fit;
  const G = ((a * A) / (b * B)) ** (1 / (a + b));
  const params = G * (flops / 6) ** (b / (a + b));
  const tokens = flops / (6 * params);
  return { params, tokens, loss: parametricLoss(params, tokens, fit) };
}

/** The rule of thumb: about `ratio` tokens per parameter (20 is the commonly quoted Chinchilla ratio). */
export function ratioRule(flops: number, ratio = 20): { params: number; tokens: number } {
  const params = Math.sqrt(flops / (6 * ratio));
  return { params, tokens: ratio * params };
}

// ---------------------------------------------------------------- memory and parallelism

/** Mixed-precision Adam bytes per parameter: 16-bit weights (2) + 16-bit grads (2) + fp32 master, m and v (12). */
export const ADAM_MIXED_BYTES = { weights: 2, grads: 2, optimizer: 12 } as const;

/**
 * Model-state bytes per GPU (activations excluded) with ZeRO stage 0-3 over `gpus` data-parallel ranks.
 * Stage 1 shards optimizer states, stage 2 also gradients, stage 3 (FSDP-style full sharding) also weights.
 */
export function zeroBytesPerGpu(params: number, gpus: number, stage: 0 | 1 | 2 | 3): number {
  const { weights: w, grads: g, optimizer: o } = ADAM_MIXED_BYTES;
  const shard = (x: number, sharded: boolean) => (sharded ? (x * params) / gpus : x * params);
  return shard(w, stage >= 3) + shard(g, stage >= 2) + shard(o, stage >= 1);
}

/** Fraction of a GPipe-style schedule that is idle: (p - 1) / (m + p - 1) for p stages and m micro-batches. */
export function pipelineBubble(stages: number, microBatches: number): number {
  return (stages - 1) / (microBatches + stages - 1);
}

/** Bytes each rank sends in a ring all-reduce of `bytes`: reduce-scatter + all-gather, 2 (n - 1) / n of the buffer. */
export function ringAllReduceBytes(bytes: number, ranks: number): number {
  return (2 * (ranks - 1) * bytes) / ranks;
}

/** Activation checkpointing with k segments over L layers: k boundary activations kept + one segment of L/k recomputed. */
export function checkpointMemory(layers: number, segments: number): number {
  return segments + Math.ceil(layers / segments);
}

export function bestCheckpointSegments(layers: number): { segments: number; memory: number } {
  let best = { segments: 1, memory: checkpointMemory(layers, 1) };
  for (let k = 2; k <= layers; k++) {
    const m = checkpointMemory(layers, k);
    if (m < best.memory) best = { segments: k, memory: m };
  }
  return best;
}

/** Full recomputation adds one forward pass: (2 + 2 + 4) / (2 + 4) = 4/3 of the training FLOPs. */
export const RECOMPUTE_FLOP_FACTOR = 4 / 3;

// ---------------------------------------------------------------- number formats

export interface FloatFormat {
  /** Explicit mantissa bits. */
  mantissa: number;
  /** Smallest normal exponent. */
  minExp: number;
  /** Largest finite exponent. */
  maxExp: number;
}

export const FP16: FloatFormat = { mantissa: 10, minExp: -14, maxExp: 15 };
export const BF16: FloatFormat = { mantissa: 7, minExp: -126, maxExp: 127 };
/** fp8 E5M2 (IEEE-like, has infinities). E4M3 reuses its top code for NaN, so it is not modelled by this generic rounder. */
export const FP8_E5M2: FloatFormat = { mantissa: 2, minExp: -14, maxExp: 15 };

export function maxFinite(f: FloatFormat): number {
  return (2 - 2 ** -f.mantissa) * 2 ** f.maxExp;
}

/** Round a real number to the nearest value of `f` (ties to even), with subnormals and overflow to infinity. */
export function roundToFormat(x: number, f: FloatFormat): number {
  if (Number.isNaN(x) || !Number.isFinite(x) || x === 0) return x;
  const sign = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  let e = Math.floor(Math.log2(a));
  if (2 ** e > a) e--;
  if (2 ** (e + 1) <= a) e++;
  const quantum = 2 ** (Math.max(e, f.minExp) - f.mantissa);
  const q = a / quantum;
  const fl = Math.floor(q);
  const frac = q - fl;
  const n = frac > 0.5 || (frac === 0.5 && fl % 2 === 1) ? fl + 1 : fl;
  const r = n * quantum;
  if (r > maxFinite(f)) return sign * Infinity;
  return sign * r;
}

/** Gaps between neighbouring values near 1 (machine epsilon) for a format. */
export function epsilon(f: FloatFormat): number {
  return 2 ** -f.mantissa;
}

/** Smallest positive (subnormal) value. Gradients smaller than half of it flush to zero without loss scaling. */
export function smallestSubnormal(f: FloatFormat): number {
  return 2 ** (f.minExp - f.mantissa);
}

// ---------------------------------------------------------------- mixture of experts

export function moeParams(o: { experts: number; topK: number; expertParams: number; denseParams: number }): { total: number; active: number } {
  return { total: o.denseParams + o.experts * o.expertParams, active: o.denseParams + o.topK * o.expertParams };
}

/** Slots per expert: ceil(capacityFactor * tokens * topK / experts). */
export function expertCapacity(tokens: number, experts: number, capacityFactor: number, topK = 1): number {
  return Math.ceil((capacityFactor * tokens * topK) / experts);
}

/** Assignments that overflow their expert's capacity (dropped, passed on by the residual). */
export function droppedTokens(countsPerExpert: number[], capacity: number): number {
  return countsPerExpert.reduce((s, c) => s + Math.max(0, c - capacity), 0);
}

/** Switch-style balance loss E * sum_i f_i P_i (f: share of tokens routed to i, P: mean router probability of i). Equals 1 when uniform. */
export function switchBalanceLoss(fractions: number[], meanProbs: number[]): number {
  if (fractions.length !== meanProbs.length) throw new RangeError("length mismatch");
  return fractions.length * fractions.reduce((s, f, i) => s + f * meanProbs[i], 0);
}

// ---------------------------------------------------------------- data: dedup and mixtures

/** Character k-shingles of a string. */
export function shingles(text: string, k: number): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i + k <= text.length; i++) out.add(text.slice(i, i + k));
  return out;
}

export function jaccard<T>(a: Set<T>, b: Set<T>): number {
  if (a.size === 0 && b.size === 0) return 1;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Probability that two documents with Jaccard s share at least one LSH band (b bands of r MinHash rows). */
export function lshCandidateProb(s: number, bands: number, rows: number): number {
  return 1 - (1 - s ** rows) ** bands;
}

/** The approximate similarity where the LSH S-curve is steepest: (1/b)^(1/r). */
export function lshThreshold(bands: number, rows: number): number {
  return (1 / bands) ** (1 / rows);
}

/** Sampling weights p_i proportional to size_i^alpha (alpha = 1: by size; alpha < 1 up-weights small sources). */
export function mixtureWeights(sizes: number[], alpha: number): number[] {
  const w = sizes.map((n) => n ** alpha);
  const z = w.reduce((s, x) => s + x, 0);
  return w.map((x) => x / z);
}

/** Epochs each source is seen for a run of `totalTokens` drawn with `weights`. */
export function epochsPerSource(sizes: number[], weights: number[], totalTokens: number): number[] {
  return sizes.map((n, i) => (weights[i] * totalTokens) / n);
}
