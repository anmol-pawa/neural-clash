import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { effectiveBits, fakeQuant, quantAbsmax, quantAffine, type Granularity, type QuantScheme } from "../lib/solvers/serving";

const python = findPython() as string;
const LAB = join(process.cwd(), "content/labs/forge-quant");

/** Runs Python with the Lab reference loaded; `script` reads JSON from stdin and prints JSON. */
function runReference(script: string, input: unknown): unknown {
  const prelude = `import json, sys\nimport numpy as np\nexec(open(${JSON.stringify(join(LAB, "reference/solution.py"))}).read())\n`;
  const r = spawnSync(python, ["-I", "-c", prelude + script], { input: JSON.stringify(input), encoding: "utf8", timeout: 120_000 });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

const toGran = (g: string | number): Granularity => (g === "tensor" ? { kind: "tensor" } : g === "channel" ? { kind: "channel" } : { kind: "group", size: g as number });

describe("forge-quant Lab agrees with the T5 solver (lib/solvers/serving.ts)", () => {
  const cases: { scheme: QuantScheme; gran: string | number; bits: number }[] = [];
  for (const scheme of ["absmax", "affine"] as const)
    for (const gran of ["tensor", "channel", 4, 8])
      for (const bits of [4, 8]) cases.push({ scheme, gran, bits });

  const out = runReference(
    `inp = json.load(sys.stdin)
W = toy_weights(6, 16, seed=11)
W[2, 7] = 0.9
res = {"W": W.tolist(), "fake": [fake_quant(W, c["bits"], c["scheme"], c["gran"]).tolist() for c in inp["cases"]]}
res["abs"] = [[int(v) for v in absmax_quantize(np.array(x), 4)[0]] + [absmax_quantize(np.array(x), 4)[1]] for x in inp["vecs"]]
res["aff"] = [[int(v) for v in q] + [s, int(z)] for q, s, z in (affine_quantize(np.array(x), 4) for x in inp["vecs"])]
res["eff"] = [effective_bits(*e) for e in inp["eff"]]
print(json.dumps(res))`,
    {
      cases,
      vecs: [[-1.5, 13.5, 0], [0.5, -1.27, 0], [1.3, 2, 5.1], [-4, -0.7, 0], [0, 0, 0]],
      eff: [[4, 128, 16, 0], [4, 32, 16, 16], [8, 64, 8, 0]],
    },
  ) as { W: number[][]; fake: number[][][]; abs: number[][]; aff: number[][]; eff: number[] };

  it("fake_quant matches fakeQuant for every scheme, granularity and width", () => {
    cases.forEach((c, i) => {
      const want = fakeQuant(out.W, c.bits, c.scheme, toGran(c.gran));
      out.fake[i].forEach((row, r) => row.forEach((v, j) => expect(v).toBeCloseTo(want[r][j], 14)));
    });
  });

  it("absmax and affine codes, scales and zero points match", () => {
    const vecs = [[-1.5, 13.5, 0], [0.5, -1.27, 0], [1.3, 2, 5.1], [-4, -0.7, 0], [0, 0, 0]];
    vecs.forEach((x, i) => {
      const a = quantAbsmax(x, 4);
      expect(out.abs[i].slice(0, 3)).toEqual(a.q);
      expect(out.abs[i][3]).toBeCloseTo(a.scale, 14);
      const f = quantAffine(x, 4);
      expect(out.aff[i].slice(0, 3)).toEqual(f.q);
      expect(out.aff[i][3]).toBeCloseTo(f.scale, 14);
      expect(out.aff[i][4]).toBe(f.zeroPoint);
    });
  });

  it("effective_bits matches effectiveBits", () => {
    expect(out.eff[0]).toBeCloseTo(effectiveBits(4, 128, 16, 0), 14);
    expect(out.eff[1]).toBeCloseTo(effectiveBits(4, 32, 16, 16), 14);
    expect(out.eff[2]).toBeCloseTo(effectiveBits(8, 64, 8, 0), 14);
  });
});
