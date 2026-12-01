// KV-cache memory and decode-work counting. Conventions match Forge 16 (`kv_cache_bytes`, `decode_work`);
// Inference Interchange (T5) reuses them for its serving maths.

export interface KvCacheShape {
  layers: number;
  kvHeads: number;
  headDim: number;
  seqLen: number;
  batch?: number;
  bytesPerElem?: number;
}

/** Bytes of a full KV cache: keys and values for every layer, kv head, position and sequence. */
export function kvCacheBytes({ layers, kvHeads, headDim, seqLen, batch = 1, bytesPerElem = 2 }: KvCacheShape): number {
  return 2 * layers * kvHeads * headDim * seqLen * batch * bytesPerElem;
}

export interface DecodeWork {
  /** Token rows pushed through the K/V projections, summed over passes. */
  kvRows: number;
  /** Causal q.k score entries computed, summed over passes. */
  scores: number;
}

/**
 * Work to generate `newTokens` tokens after a prompt of `promptLen` (one forward pass per new token).
 * Uncached, the pass that sees L tokens does L rows and L(L+1)/2 scores. Cached, the prompt is prefilled once
 * (P rows, P(P+1)/2 scores) and every later pass adds one row and one score per key so far.
 */
export function decodeWork(promptLen: number, newTokens: number, cached: boolean): DecodeWork {
  if (!Number.isInteger(promptLen) || !Number.isInteger(newTokens) || promptLen < 1 || newTokens < 0) {
    throw new RangeError("need integer promptLen >= 1 and newTokens >= 0");
  }
  const P = promptLen, n = newTokens;
  if (n === 0) return { kvRows: 0, scores: 0 };
  if (!cached) {
    let kvRows = 0, scores = 0;
    for (let i = 0; i < n; i++) {
      const L = P + i;
      kvRows += L;
      scores += (L * (L + 1)) / 2;
    }
    return { kvRows, scores };
  }
  // after the prefill, step i (1..n-1) attends over P + i keys
  return { kvRows: P + n - 1, scores: (P * (P + 1)) / 2 + (n - 1) * P + (n * (n - 1)) / 2 };
}

/** Ratio of uncached to cached work; how much the cache saves for a given generation. */
export function kvSpeedup(promptLen: number, newTokens: number): { kvRows: number; scores: number } {
  const a = decodeWork(promptLen, newTokens, false), b = decodeWork(promptLen, newTokens, true);
  return { kvRows: a.kvRows / b.kvRows, scores: a.scores / b.scores };
}
