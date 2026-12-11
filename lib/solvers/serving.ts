// Serving solvers for Inference Interchange (CUR T5): KV-cache budgets under MHA/GQA/MQA, the roofline model, prefill vs
// decode timing (TTFT, TPOT, end-to-end latency, throughput), static vs continuous batching, weight quantisation,
// speculative decoding, latency percentiles and Little's law, prompt-caching cost and cascade routing.
// Pure arithmetic. Hardware numbers and prices are always parameters: content that shows them labels them illustrative.
import { kvCacheBytes } from "./kvcache";

// ---------------------------------------------------------------- KV cache and memory budget

export type AttentionVariant = "mha" | "gqa" | "mqa";

/** Number of distinct K/V heads: every query head (MHA), one per group (GQA), or a single shared head (MQA). */
export function kvHeadsFor(variant: AttentionVariant, queryHeads: number, groups = 1): number {
  if (!Number.isInteger(queryHeads) || queryHeads < 1) throw new RangeError("queryHeads must be a positive integer");
  if (variant === "mha") return queryHeads;
  if (variant === "mqa") return 1;
  if (!Number.isInteger(groups) || groups < 1 || queryHeads % groups !== 0) {
    throw new RangeError("GQA groups must divide the query heads");
  }
  return groups;
}

export interface ServedModel {
  /** Parameter count (dense). */
  params: number;
  layers: number;
  dModel: number;
  kvHeads: number;
  headDim: number;
  /** Bytes per weight (2 for fp16/bf16, 1 for int8, 0.5 for int4). */
  weightBytes?: number;
  /** Bytes per cached K or V element. */
  kvBytes?: number;
}

/** KV-cache bytes added per token of one sequence: K and V for every layer and kv head. */
export function kvBytesPerToken(m: Pick<ServedModel, "layers" | "kvHeads" | "headDim" | "kvBytes">): number {
  return kvCacheBytes({ layers: m.layers, kvHeads: m.kvHeads, headDim: m.headDim, seqLen: 1, bytesPerElem: m.kvBytes ?? 2 });
}

export function weightMemory(m: Pick<ServedModel, "params" | "weightBytes">): number {
  return m.params * (m.weightBytes ?? 2);
}

/**
 * How many cached tokens fit on one device after the weights and a reserved fraction (activations, fragmentation,
 * runtime). Returns 0 when the weights alone do not fit.
 */
export function kvTokenBudget(m: ServedModel, deviceBytes: number, reserveFraction = 0.1): number {
  if (reserveFraction < 0 || reserveFraction >= 1) throw new RangeError("reserveFraction must be in [0, 1)");
  const free = deviceBytes * (1 - reserveFraction) - weightMemory(m);
  return free <= 0 ? 0 : Math.floor(free / kvBytesPerToken(m));
}

/** Largest number of concurrent sequences of `contextLen` tokens each that fit in the KV budget. */
export function maxBatch(m: ServedModel, deviceBytes: number, contextLen: number, reserveFraction = 0.1): number {
  if (!Number.isInteger(contextLen) || contextLen < 1) throw new RangeError("contextLen must be a positive integer");
  return Math.floor(kvTokenBudget(m, deviceBytes, reserveFraction) / contextLen);
}

// ---------------------------------------------------------------- roofline

export interface Accelerator {
  /** Peak dense FLOP/s in the serving number format (illustrative parameter). */
  peakFlops: number;
  /** Memory bandwidth in bytes/s (illustrative parameter). */
  bandwidth: number;
  /** Device memory in bytes. */
  memory?: number;
}

export const arithmeticIntensity = (flops: number, bytes: number): number => flops / bytes;

/** FLOPs per byte at which compute time equals memory time. Below it a kernel is memory-bound. */
export const ridgePoint = (hw: Accelerator): number => hw.peakFlops / hw.bandwidth;

export interface RooflineResult {
  seconds: number;
  computeSeconds: number;
  memorySeconds: number;
  bound: "compute" | "memory";
}

/** Ideal time on the roofline: compute and memory traffic overlap perfectly, so the slower one wins. */
export function roofline(flops: number, bytes: number, hw: Accelerator): RooflineResult {
  const computeSeconds = flops / hw.peakFlops;
  const memorySeconds = bytes / hw.bandwidth;
  return {
    seconds: Math.max(computeSeconds, memorySeconds),
    computeSeconds,
    memorySeconds,
    bound: computeSeconds >= memorySeconds ? "compute" : "memory",
  };
}

// ---------------------------------------------------------------- prefill and decode

/**
 * FLOPs and bytes to prefill a batch of `batch` prompts of `promptLen` tokens. Matmuls cost 2 * params per token. Causal
 * attention scores and the weighted sum of values cost 4 * dModel per (query, key) pair per layer, over P(P+1)/2 pairs.
 * Weights are read once; the new KV entries are written.
 */
export function prefillCost(m: ServedModel, promptLen: number, batch = 1): { flops: number; bytes: number } {
  const P = promptLen;
  const flops = batch * (2 * m.params * P + 2 * m.layers * m.dModel * P * (P + 1));
  const bytes = weightMemory(m) + batch * P * kvBytesPerToken(m);
  return { flops, bytes };
}

/** One decode step for `batch` sequences whose new token attends over `keys` cached positions (itself included). */
export function decodeStepCost(m: ServedModel, keys: number, batch = 1): { flops: number; bytes: number } {
  const flops = batch * (2 * m.params + 4 * m.layers * m.dModel * keys);
  const bytes = weightMemory(m) + batch * keys * kvBytesPerToken(m);
  return { flops, bytes };
}

export interface LatencyReport {
  /** Time to first token: the prefill (queueing ignored). */
  ttft: number;
  /** Mean time per output token after the first. */
  tpot: number;
  /** Prefill plus every decode step. */
  endToEnd: number;
  /** Output tokens per second across the batch. */
  throughput: number;
  prefillBound: "compute" | "memory";
  decodeBound: "compute" | "memory";
}

/**
 * Roofline latency of generating `outputTokens` tokens for `batch` prompts of `promptLen` tokens. The prefill emits
 * the first token; decode step i (1..n-1) attends over P + i keys.
 */
export function generationLatency(
  m: ServedModel,
  hw: Accelerator,
  o: { promptLen: number; outputTokens: number; batch?: number },
): LatencyReport {
  const B = o.batch ?? 1;
  const n = o.outputTokens;
  if (!Number.isInteger(n) || n < 1) throw new RangeError("outputTokens must be a positive integer");
  const pre = prefillCost(m, o.promptLen, B);
  const p = roofline(pre.flops, pre.bytes, hw);
  let decode = 0;
  const first = decodeStepCost(m, o.promptLen + 1, B);
  let decodeBound = roofline(first.flops, first.bytes, hw).bound;
  for (let i = 1; i < n; i++) {
    const c = decodeStepCost(m, o.promptLen + i, B);
    const r = roofline(c.flops, c.bytes, hw);
    decode += r.seconds;
    decodeBound = r.bound;
  }
  const endToEnd = p.seconds + decode;
  return {
    ttft: p.seconds,
    tpot: n > 1 ? decode / (n - 1) : 0,
    endToEnd,
    throughput: (B * n) / endToEnd,
    prefillBound: p.bound,
    decodeBound,
  };
}

/** Batch size at which a decode step's arithmetic intensity reaches the ridge point (KV traffic ignored). */
export function decodeCriticalBatch(m: Pick<ServedModel, "params" | "weightBytes">, hw: Accelerator): number {
  // intensity(B) = 2 N B / (N * weightBytes)  =>  B* = ridge * weightBytes / 2
  return (ridgePoint(hw) * (m.weightBytes ?? 2)) / 2;
}

// ---------------------------------------------------------------- batching

export interface ServeRequest {
  /** Step at which the request arrives. */
  arrival: number;
  /** Output tokens it needs (one per step while running). */
  tokens: number;
}

export interface BatchingResult {
  /** End step of each request, in input order. Static batching returns a whole batch when its longest member ends. */
  completion: number[];
  /** completion - arrival per request. */
  latency: number[];
  /** Last completion step. */
  makespan: number;
  /** Useful token slots / (slots x steps in which the engine was busy). */
  utilisation: number;
}

function fifoOrder(reqs: readonly ServeRequest[]): number[] {
  for (const r of reqs) {
    if (!Number.isInteger(r.arrival) || r.arrival < 0 || !Number.isInteger(r.tokens) || r.tokens < 1) {
      throw new RangeError("requests need integer arrival >= 0 and tokens >= 1");
    }
  }
  return reqs.map((_, i) => i).sort((a, b) => reqs[a].arrival - reqs[b].arrival || a - b);
}

function finish(reqs: readonly ServeRequest[], completion: number[], slots: number, busy: number): BatchingResult {
  const useful = reqs.reduce((s, r) => s + r.tokens, 0);
  return {
    completion,
    latency: completion.map((c, i) => c - reqs[i].arrival),
    makespan: Math.max(0, ...completion),
    utilisation: busy ? useful / (slots * busy) : 0,
  };
}

/**
 * Static batching: when idle, take up to `slots` arrived requests (FIFO), run until the longest finishes, and only then
 * admit more. If nothing has arrived, the clock jumps to the next arrival.
 */
export function staticBatching(reqs: readonly ServeRequest[], slots: number): BatchingResult {
  if (!Number.isInteger(slots) || slots < 1) throw new RangeError("slots must be a positive integer");
  const order = fifoOrder(reqs);
  const completion = new Array<number>(reqs.length).fill(0);
  let t = 0, next = 0, busy = 0;
  while (next < order.length) {
    if (reqs[order[next]].arrival > t) t = reqs[order[next]].arrival;
    const batch: number[] = [];
    while (next < order.length && batch.length < slots && reqs[order[next]].arrival <= t) batch.push(order[next++]);
    const len = Math.max(...batch.map((i) => reqs[i].tokens));
    t += len;
    busy += len;
    for (const i of batch) completion[i] = t;
  }
  return finish(reqs, completion, slots, busy);
}

/**
 * Continuous (iteration-level) batching: at the start of every step free slots are refilled from the FIFO queue; each
 * running request emits one token per step and leaves as soon as it has all of them.
 */
export function continuousBatching(reqs: readonly ServeRequest[], slots: number): BatchingResult {
  if (!Number.isInteger(slots) || slots < 1) throw new RangeError("slots must be a positive integer");
  const order = fifoOrder(reqs);
  const completion = new Array<number>(reqs.length).fill(0);
  const left = reqs.map((r) => r.tokens);
  let running: number[] = [];
  let t = 0, next = 0, busy = 0, done = 0;
  while (done < reqs.length) {
    while (next < order.length && running.length < slots && reqs[order[next]].arrival <= t) running.push(order[next++]);
    if (!running.length) {
      t = reqs[order[next]].arrival;
      continue;
    }
    t += 1;
    busy += 1;
    const still: number[] = [];
    for (const i of running) {
      if (--left[i] === 0) {
        completion[i] = t;
        done++;
      } else still.push(i);
    }
    running = still;
  }
  return finish(reqs, completion, slots, busy);
}

// ---------------------------------------------------------------- quantisation

/** Round half to even, matching numpy's np.round / np.rint. */
export function roundHalfEven(x: number): number {
  const f = Math.floor(x);
  const d = x - f;
  if (d < 0.5) return f;
  if (d > 0.5) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}

export interface Quantised {
  q: number[];
  scale: number;
  zeroPoint: number;
}

/** Symmetric absmax quantisation to signed `bits`: q in [-(2^(b-1)-1), 2^(b-1)-1], zero point 0. All-zero input uses scale 1. */
export function quantAbsmax(x: readonly number[], bits: number): Quantised {
  if (!Number.isInteger(bits) || bits < 2 || bits > 16) throw new RangeError("bits must be an integer in [2, 16]");
  const qmax = 2 ** (bits - 1) - 1;
  const amax = Math.max(0, ...x.map(Math.abs));
  const scale = amax === 0 ? 1 : amax / qmax;
  return { q: x.map((v) => Math.min(qmax, Math.max(-qmax, roundHalfEven(v / scale)))), scale, zeroPoint: 0 };
}

/**
 * Asymmetric (affine, min-max) quantisation to unsigned `bits`: the range is widened to include 0 so zero is exact,
 * scale = (max - min) / (2^b - 1), zero point = round(-min / scale), q = clip(round(x / scale) + zp, 0, 2^b - 1).
 */
export function quantAffine(x: readonly number[], bits: number): Quantised {
  if (!Number.isInteger(bits) || bits < 2 || bits > 16) throw new RangeError("bits must be an integer in [2, 16]");
  const levels = 2 ** bits - 1;
  const lo = Math.min(0, ...x);
  const hi = Math.max(0, ...x);
  const scale = hi === lo ? 1 : (hi - lo) / levels;
  const zeroPoint = Math.min(levels, Math.max(0, roundHalfEven(-lo / scale)));
  return {
    q: x.map((v) => Math.min(levels, Math.max(0, roundHalfEven(v / scale) + zeroPoint))),
    scale,
    zeroPoint,
  };
}

export const dequant = ({ q, scale, zeroPoint }: Quantised): number[] => q.map((v) => (v - zeroPoint) * scale);

export type QuantScheme = "absmax" | "affine";
export type Granularity = { kind: "tensor" } | { kind: "channel" } | { kind: "group"; size: number };

/**
 * Quantise then dequantise a matrix (rows = output channels) at the given granularity: one scale for the whole tensor,
 * one per row, or one per contiguous group of `size` columns within each row.
 */
export function fakeQuant(w: readonly (readonly number[])[], bits: number, scheme: QuantScheme, g: Granularity): number[][] {
  const fn = scheme === "absmax" ? quantAbsmax : quantAffine;
  const rows = w.length, cols = rows ? w[0].length : 0;
  if (g.kind === "tensor") {
    const flat = dequant(fn(w.flat(), bits));
    return Array.from({ length: rows }, (_, i) => flat.slice(i * cols, (i + 1) * cols));
  }
  if (g.kind === "channel") return w.map((row) => dequant(fn(row, bits)));
  if (!Number.isInteger(g.size) || g.size < 1 || cols % g.size !== 0) throw new RangeError("group size must divide the columns");
  return w.map((row) => {
    const out: number[] = [];
    for (let s = 0; s < cols; s += g.size) out.push(...dequant(fn(row.slice(s, s + g.size), bits)));
    return out;
  });
}

export function meanSquaredError(a: readonly (readonly number[])[], b: readonly (readonly number[])[]): number {
  let s = 0, n = 0;
  a.forEach((row, i) => row.forEach((v, j) => { s += (v - b[i][j]) ** 2; n++; }));
  return n ? s / n : 0;
}

/** Storage bits per weight including the per-group metadata (a scale and, for affine, a zero point). */
export function effectiveBits(bits: number, groupSize: number, scaleBits = 16, zeroPointBits = 0): number {
  return bits + (scaleBits + zeroPointBits) / groupSize;
}

/** Weight memory in bytes at a given number of bits per weight. */
export const quantisedWeightBytes = (params: number, bitsPerWeight: number): number => (params * bitsPerWeight) / 8;

// ---------------------------------------------------------------- speculative decoding

/**
 * Expected tokens produced per target forward pass when each of `gamma` drafted tokens is accepted independently with
 * probability `alpha` and the target always adds one token of its own (the correction or the bonus): (1 - a^(g+1)) / (1 - a).
 */
export function expectedTokensPerPass(alpha: number, gamma: number): number {
  if (alpha < 0 || alpha > 1) throw new RangeError("alpha must be in [0, 1]");
  if (!Number.isInteger(gamma) || gamma < 0) throw new RangeError("gamma must be a non-negative integer");
  if (alpha === 1) return gamma + 1;
  return (1 - alpha ** (gamma + 1)) / (1 - alpha);
}

/** Wall-clock speed-up over plain decoding when one draft pass costs `c` target passes: E / (gamma * c + 1). */
export function speculativeSpeedup(alpha: number, gamma: number, c: number): number {
  return expectedTokensPerPass(alpha, gamma) / (gamma * c + 1);
}

/** Draft length in [1, maxGamma] with the best speed-up (smallest gamma on ties). */
export function optimalGamma(alpha: number, c: number, maxGamma = 16): { gamma: number; speedup: number } {
  let best = { gamma: 1, speedup: speculativeSpeedup(alpha, 1, c) };
  for (let g = 2; g <= maxGamma; g++) {
    const s = speculativeSpeedup(alpha, g, c);
    if (s > best.speedup + 1e-12) best = { gamma: g, speedup: s };
  }
  return best;
}

function checkDist(p: readonly number[], name: string): void {
  if (p.some((v) => v < 0 || !Number.isFinite(v))) throw new RangeError(`${name} has a negative or non-finite entry`);
  const s = p.reduce((a, b) => a + b, 0);
  if (Math.abs(s - 1) > 1e-9) throw new RangeError(`${name} must sum to 1`);
}

/** Per-token acceptance rate of draft q against target p: sum_x min(p, q) = 1 - total variation distance. */
export function acceptanceRate(p: readonly number[], q: readonly number[]): number {
  checkDist(p, "p");
  checkDist(q, "q");
  return p.reduce((s, pi, i) => s + Math.min(pi, q[i]), 0);
}

/** Distribution sampled after a rejection: max(0, p - q) renormalised (p itself when p equals q). */
export function residual(p: readonly number[], q: readonly number[]): number[] {
  const r = p.map((pi, i) => Math.max(0, pi - q[i]));
  const z = r.reduce((a, b) => a + b, 0);
  return z <= 1e-15 ? [...p] : r.map((v) => v / z);
}

/** Inverse-CDF sample with u in [0, 1). */
export function sampleIndex(probs: readonly number[], u: number): number {
  let acc = 0;
  for (let i = 0; i < probs.length; i++) {
    acc += probs[i];
    if (u < acc) return i;
  }
  for (let i = probs.length - 1; i >= 0; i--) if (probs[i] > 0) return i;
  return probs.length - 1;
}

/**
 * One verification of a drafted token x ~ q: accept when u < p(x) / q(x), otherwise resample from the residual with
 * `uResidual`. Returns the emitted token and whether the draft was kept.
 */
export function speculativeStep(
  p: readonly number[],
  q: readonly number[],
  drafted: number,
  u: number,
  uResidual: number,
): { token: number; accepted: boolean } {
  if (q[drafted] <= 0) throw new RangeError("the drafted token must have positive draft probability");
  if (u < p[drafted] / q[drafted]) return { token: drafted, accepted: true };
  return { token: sampleIndex(residual(p, q), uResidual), accepted: false };
}

/**
 * The exact law of the emitted token: q(x) min(1, p(x)/q(x)) + (1 - alpha) residual(x). It equals p, which is why
 * speculative sampling is lossless; tests check this identity.
 */
export function speculativeOutputLaw(p: readonly number[], q: readonly number[]): number[] {
  const a = acceptanceRate(p, q);
  const r = residual(p, q);
  return p.map((pi, i) => Math.min(pi, q[i]) + (1 - a) * r[i]);
}

// ---------------------------------------------------------------- latency statistics

/** Nearest-rank percentile: the smallest value with at least pct% of samples at or below it. */
export function percentile(xs: readonly number[], pct: number): number {
  if (!xs.length) throw new RangeError("need at least one sample");
  if (pct < 0 || pct > 100) throw new RangeError("pct must be in [0, 100]");
  const s = [...xs].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((pct / 100) * s.length));
  return s[rank - 1];
}

/** Little's law: mean requests in flight = arrival rate x mean time in system. */
export const littlesLaw = (arrivalRate: number, meanLatency: number): number => arrivalRate * meanLatency;

// ---------------------------------------------------------------- prompt caching and cascades

export interface PromptCachePricing {
  /** Price per input token (illustrative parameter). */
  inputPrice: number;
  /** Price per output token. */
  outputPrice: number;
  /** Multiplier on the input price for the request that writes the cached prefix (>= 1). */
  writeMultiplier: number;
  /** Multiplier on the input price for prefix tokens read from cache (< 1). */
  readMultiplier: number;
}

export interface PromptCacheWorkload {
  requests: number;
  prefixTokens: number;
  suffixTokens: number;
  outputTokens: number;
}

/**
 * Total cost with and without a cached shared prefix, assuming the cache stays warm across the requests: the first
 * request pays the write premium on the prefix, every later one pays the read price.
 */
export function promptCacheCost(w: PromptCacheWorkload, p: PromptCachePricing): { uncached: number; cached: number; saving: number } {
  const out = w.requests * w.outputTokens * p.outputPrice;
  const suffix = w.requests * w.suffixTokens * p.inputPrice;
  const uncached = w.requests * w.prefixTokens * p.inputPrice + suffix + out;
  const cached =
    w.requests > 0
      ? w.prefixTokens * p.inputPrice * (p.writeMultiplier + (w.requests - 1) * p.readMultiplier) + suffix + out
      : 0;
  return { uncached, cached, saving: uncached ? 1 - cached / uncached : 0 };
}

/** Fewest requests sharing a prefix for caching to cost strictly less than not caching (Infinity if reads are not discounted). */
export function promptCacheBreakEven(p: Pick<PromptCachePricing, "writeMultiplier" | "readMultiplier">): number {
  // cached < uncached  <=>  write + (r - 1) read < r  <=>  r (1 - read) > write - read
  if (p.readMultiplier >= 1) return Infinity;
  const r = (p.writeMultiplier - p.readMultiplier) / (1 - p.readMultiplier);
  return Math.floor(r) + 1;
}

export interface Cascade {
  smallCost: number;
  largeCost: number;
  /** Fraction of requests the small model's checker escalates to the large model. */
  escalateRate: number;
  /** Quality on the requests the small model keeps. */
  smallKeptQuality: number;
  largeQuality: number;
}

/** Expected cost and quality per request of try-small-then-escalate, next to always using the large model. */
export function cascade(c: Cascade): { cost: number; quality: number; alwaysLargeCost: number; costSaving: number } {
  if (c.escalateRate < 0 || c.escalateRate > 1) throw new RangeError("escalateRate must be in [0, 1]");
  const cost = c.smallCost + c.escalateRate * c.largeCost;
  const quality = (1 - c.escalateRate) * c.smallKeptQuality + c.escalateRate * c.largeQuality;
  return { cost, quality, alwaysLargeCost: c.largeCost, costSaving: 1 - cost / c.largeCost };
}
