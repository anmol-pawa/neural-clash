// The Forge 16 speed-up bench: times the player's own CachedSelfAttention with and without its KV cache
// and sets the measurement beside the exact work ratio from lib/solvers/kvcache.ts. Pure: it builds the
// Python source, parses what that source prints and summarises; the panel runs it in the Pyodide worker.
import { decodeWork } from "@/lib/solvers/kvcache";

export interface KvBenchConfig {
  dModel: number;
  nHeads: number;
  nKvHeads: number;
  promptLen: number;
  /** generation lengths to time, ascending */
  newTokens: number[];
  /** each timing is the best of this many repeats (the minimum is the least noisy estimate of the cost) */
  repeats: number;
}

/** Small enough to finish in a few seconds in Pyodide on a phone, large enough that the work gap shows. */
export const KV_BENCH_CONFIG: KvBenchConfig = { dModel: 64, nHeads: 4, nKvHeads: 2, promptLen: 32, newTokens: [4, 8, 16, 32, 64, 128], repeats: 3 };

/** Cached outputs must equal the full recompute to this tolerance, or the timing is not a valid comparison. */
export const KV_BENCH_TOL = 1e-6;

const MARK = "NC_KV_BENCH ";

/**
 * Python appended after the player's code (same namespace). Step i of a generation of n tokens feeds the
 * model the first P + i rows of a fixed random sequence (the rows stand in for the embeddings of the prompt
 * and of the tokens generated so far) and keeps the last output row. Uncached that is forward_full over
 * P + i rows; cached it is one prefill of P rows, then one forward_cached call per new row. The two loops
 * make the same number of Python calls, so call overhead does not favour either side.
 */
export function kvBenchPython(cfg: KvBenchConfig = KV_BENCH_CONFIG): string {
  return `
import json as _json, time as _time
import numpy as _np
def _nc_kv_bench():
    P, R = ${cfg.promptLen}, ${cfg.repeats}
    attn = CachedSelfAttention(${cfg.dModel}, ${cfg.nHeads}, ${cfg.nKvHeads}, seed=0)
    N = max(${JSON.stringify(cfg.newTokens)})
    X = _np.random.default_rng(1).standard_normal((P + N, ${cfg.dModel}))
    for n in ${JSON.stringify(cfg.newTokens)}:
        best_u = best_c = float("inf")
        for _ in range(R):
            t0 = _time.perf_counter()
            out_u = [attn.forward_full(X[:P + i])[-1] for i in range(n)]
            best_u = min(best_u, _time.perf_counter() - t0)
            t0 = _time.perf_counter()
            cache = attn.new_cache(P + n)
            out_c = [attn.forward_cached(X[:P], cache)[-1]]
            for i in range(1, n):
                out_c.append(attn.forward_cached(X[P + i - 1:P + i], cache)[-1])
            best_c = min(best_c, _time.perf_counter() - t0)
        diff = float(_np.max(_np.abs(_np.array(out_u) - _np.array(out_c))))
        print("${MARK}" + _json.dumps({"n": n, "uncachedMs": best_u * 1e3, "cachedMs": best_c * 1e3, "maxDiff": diff if _np.isfinite(diff) else 1e300}))
_nc_kv_bench()
`;
}

export interface KvBenchRow {
  n: number;
  uncachedMs: number;
  cachedMs: number;
  maxDiff: number;
}

/** Pulls the bench rows out of stdout (the player's own prints are ignored). */
export function parseKvBench(stdout: string): KvBenchRow[] {
  const rows: KvBenchRow[] = [];
  for (const line of stdout.split("\n")) {
    if (!line.startsWith(MARK)) continue;
    const r = JSON.parse(line.slice(MARK.length)) as Partial<KvBenchRow>;
    const nums = [r.n, r.uncachedMs, r.cachedMs, r.maxDiff];
    if (!nums.every((x) => typeof x === "number" && Number.isFinite(x))) throw new Error(`bad bench row: ${line}`);
    rows.push(r as KvBenchRow);
  }
  return rows;
}

export interface KvBenchPoint extends KvBenchRow {
  /** measured uncached / cached time */
  measured: number;
  /** exact ratio of K/V projection rows (also the ratio for the Q and output projections) */
  predictedRows: number;
  /** exact ratio of causal score entries */
  predictedScores: number;
  /** cached output equals the full recompute */
  exact: boolean;
}

export interface KvBenchSummary {
  points: KvBenchPoint[];
  /** every point exact: the measurement compares two correct computations */
  valid: boolean;
  /** measured speed-up at the longest generation */
  bestMeasured: number;
}

export function summariseKvBench(rows: KvBenchRow[], cfg: KvBenchConfig = KV_BENCH_CONFIG): KvBenchSummary {
  const points = rows.map((r) => {
    const u = decodeWork(cfg.promptLen, r.n, false), c = decodeWork(cfg.promptLen, r.n, true);
    return {
      ...r,
      measured: r.uncachedMs / Math.max(r.cachedMs, 1e-9),
      predictedRows: u.kvRows / c.kvRows,
      predictedScores: u.scores / c.scores,
      exact: r.maxDiff <= KV_BENCH_TOL,
    };
  });
  const last = points.at(-1);
  return { points, valid: points.length > 0 && points.every((p) => p.exact), bestMeasured: last ? last.measured : 0 };
}
