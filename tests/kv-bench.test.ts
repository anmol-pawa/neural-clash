import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { KV_BENCH_CONFIG, KV_BENCH_TOL, kvBenchPython, parseKvBench, summariseKvBench, type KvBenchConfig } from "../lib/labs/kvBench";
import { decodeWork } from "../lib/solvers/kvcache";

const python = findPython() as string;
const LAB = join(process.cwd(), "content/labs/forge-kv-cache");
const SMALL: KvBenchConfig = { ...KV_BENCH_CONFIG, newTokens: [4, 16, 64], repeats: 8 }; // best of 8: with 2, one scheduler hiccup on a busy CI runner skewed the n = 4 ratio

/** Runs the bench exactly as the panel does: the player's file, then the bench source, in one namespace. */
function bench(file: string, cfg: KvBenchConfig) {
  const code = readFileSync(join(LAB, file), "utf8") + "\n" + kvBenchPython(cfg);
  const r = spawnSync(python, ["-I", "-c", code], { encoding: "utf8", timeout: 120_000 });
  if (r.status !== 0) throw new Error(r.stderr);
  return summariseKvBench(parseKvBench(r.stdout), cfg);
}

describe("kv bench (pure)", () => {
  it("parses only marked lines and rejects malformed rows", () => {
    const out = 'hello\nNC_KV_BENCH {"n": 4, "uncachedMs": 2, "cachedMs": 1, "maxDiff": 0}\nNC_KV_BENCH {"n": 8, "uncachedMs": 6, "cachedMs": 1.5, "maxDiff": 1e-3}\n';
    const rows = parseKvBench(out);
    expect(rows.map((r) => r.n)).toEqual([4, 8]);
    expect(() => parseKvBench('NC_KV_BENCH {"n": 4}')).toThrow(/bad bench row/);
    const s = summariseKvBench(rows);
    expect(s.points[0].measured).toBe(2);
    expect(s.points[1].measured).toBe(4);
    expect(s.points[1].exact).toBe(false);
    expect(s.valid).toBe(false);
    expect(s.bestMeasured).toBe(4);
    expect(summariseKvBench([]).valid).toBe(false);
  });

  it("predicted ratios are the solver's decode work ratios", () => {
    const s = summariseKvBench([{ n: 128, uncachedMs: 1, cachedMs: 1, maxDiff: 0 }]);
    const u = decodeWork(32, 128, false), c = decodeWork(32, 128, true);
    expect(s.points[0].predictedRows).toBeCloseTo(u.kvRows / c.kvRows, 12);
    expect(s.points[0].predictedScores).toBeCloseTo(u.scores / c.scores, 12);
    // (128 * 32 + 128 * 127 / 2) / (32 + 127) rows
    expect(s.points[0].predictedRows).toBeCloseTo(12224 / 159, 12);
  });
});

describe("kv bench on real code (native numpy)", () => {
  it("the reference cache is exact, and the measured speed-up grows with the generation length", () => {
    const s = bench("reference/solution.py", SMALL);
    expect(s.points.map((p) => p.n)).toEqual([4, 16, 64]);
    expect(s.valid).toBe(true);
    for (const p of s.points) expect(p.maxDiff).toBeLessThan(KV_BENCH_TOL);
    // The prediction is a ceiling: equal call counts add the same overhead to both sides.
    const last = s.points.at(-1)!;
    expect(last.measured).toBeGreaterThan(2);
    expect(last.measured).toBeGreaterThan(s.points[0].measured);
    expect(last.measured).toBeLessThan(last.predictedScores);
  });

  it("a wrong cache is caught as inexact, so its timing is not reported as a speed-up", () => {
    for (const w of ["mask_ignores_offset.py", "rope_relative_positions.py"]) {
      const s = bench(`wrong/${w}`, { ...SMALL, newTokens: [16], repeats: 1 });
      expect(s.valid, w).toBe(false);
    }
  });
});
