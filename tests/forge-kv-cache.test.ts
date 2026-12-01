import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { decodeWork, kvCacheBytes, kvSpeedup } from "../lib/solvers/kvcache";

const python = findPython() as string;
const LAB = join(process.cwd(), "content/labs/forge-kv-cache");

/** Runs Python with the Lab reference loaded; `script` reads JSON from stdin and prints JSON. */
function runReference(script: string, input: unknown): unknown {
  const prelude = `import json, sys\nimport numpy as np\nexec(open(${JSON.stringify(join(LAB, "reference/solution.py"))}).read())\n`;
  const r = spawnSync(python, ["-I", "-c", prelude + script], { input: JSON.stringify(input), encoding: "utf8", timeout: 120_000 });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

describe("kvcache solver", () => {
  it("counts keys and values for every layer, head, position and sequence", () => {
    expect(kvCacheBytes({ layers: 2, kvHeads: 1, headDim: 4, seqLen: 10 })).toBe(320);
    expect(kvCacheBytes({ layers: 32, kvHeads: 8, headDim: 128, seqLen: 8192, batch: 4 })).toBe(4 * 2 ** 30);
  });

  it("counts decode work step by step and the cache always saves work after the first token", () => {
    expect(decodeWork(2, 2, false)).toEqual({ kvRows: 5, scores: 9 });
    expect(decodeWork(2, 2, true)).toEqual({ kvRows: 3, scores: 6 });
    expect(decodeWork(5, 1, true)).toEqual(decodeWork(5, 1, false)); // one pass: nothing to reuse yet
    for (const P of [1, 8, 64]) for (const n of [2, 16, 128]) {
      const s = kvSpeedup(P, n);
      expect(s.kvRows).toBeGreaterThan(1);
      expect(s.scores).toBeGreaterThan(1);
    }
    expect(() => decodeWork(0, 3, true)).toThrow(RangeError);
  });
});

describe("forge-kv-cache Lab agrees with the TS solver and with itself", () => {
  it("kv_cache_bytes and decode_work match lib/solvers/kvcache.ts", () => {
    const shapes = [
      [1, 1, 2, 1, 1, 2], [2, 1, 4, 10, 1, 2], [24, 8, 64, 4096, 3, 2], [32, 8, 128, 8192, 4, 1], [80, 8, 128, 32768, 1, 2],
    ];
    const work: [number, number, boolean][] = [];
    for (const P of [1, 3, 17]) for (const n of [0, 1, 5, 40]) for (const c of [false, true]) work.push([P, n, c]);
    const got = runReference(
      `d = json.load(sys.stdin)\nprint(json.dumps({"bytes": [kv_cache_bytes(*s) for s in d["shapes"]], "work": [list(decode_work(*w)) for w in d["work"]]}))`,
      { shapes, work },
    ) as { bytes: number[]; work: [number, number][] };
    shapes.forEach(([layers, kvHeads, headDim, seqLen, batch, bytesPerElem], i) =>
      expect(got.bytes[i]).toBe(kvCacheBytes({ layers, kvHeads, headDim, seqLen, batch, bytesPerElem })));
    work.forEach(([P, n, c], i) => expect({ kvRows: got.work[i][0], scores: got.work[i][1] }).toEqual(decodeWork(P, n, c)));
  });

  it("a 64-token generation from the reference cache equals full recompute", () => {
    const got = runReference(
      `att = CachedSelfAttention(32, 8, 2, seed=16)\nx = np.random.default_rng(16).normal(size=(72, 32))\nfull = att.forward_full(x)\ncache = att.new_cache(72)\nrows = [att.forward_cached(x[:8], cache)] + [att.forward_cached(x[i:i+1], cache) for i in range(8, 72)]\nprint(json.dumps({"err": float(np.abs(np.concatenate(rows) - full).max()), "shape": list(cache.keys().shape)}))`,
      null,
    ) as { err: number; shape: number[] };
    expect(got.err).toBeLessThan(1e-10);
    expect(got.shape).toEqual([2, 72, 4]);
  });
});
