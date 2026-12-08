import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { loraBackward, loraForward, loraMerge, loraParams, loraScale } from "../lib/solvers/tuning";

const python = findPython() as string;
const LAB = join(process.cwd(), "content/labs/forge-lora");

/** Runs Python with the Lab reference loaded; `script` reads JSON from stdin and prints JSON. */
function runReference(script: string, input: unknown): unknown {
  const prelude = `import json, sys\nimport numpy as np\nexec(open(${JSON.stringify(join(LAB, "reference/solution.py"))}).read())\n`;
  const r = spawnSync(python, ["-I", "-c", prelude + script], { input: JSON.stringify(input), encoding: "utf8", timeout: 120_000 });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

type M = number[][];
type Run = { W: M; A: M; B: M; x: M; gy: M; scale: number; y: M; dA: M; dB: M; dx: M; merged: M; count: number };

function expectClose(a: M, b: M) {
  expect(a.length).toBe(b.length);
  a.forEach((row, i) => row.forEach((v, j) => expect(v).toBeCloseTo(b[i][j], 10)));
}

describe("forge-lora Lab agrees with the T4 solver (lib/solvers/tuning.ts)", () => {
  const configs = [
    { dIn: 6, dOut: 5, r: 2, alpha: 4, rslora: false, seed: 0, n: 7 },
    { dIn: 8, dOut: 3, r: 3, alpha: 6, rslora: true, seed: 1, n: 4 },
    { dIn: 5, dOut: 7, r: 1, alpha: 2.5, rslora: false, seed: 2, n: 6 },
  ];
  const runs = runReference(
    `out = []
for c in json.load(sys.stdin):
    layer = LoRALinear(init_base(c["dIn"], c["dOut"], c["seed"]), c["r"], c["alpha"], rslora=c["rslora"], seed=c["seed"])
    rng = np.random.default_rng(c["seed"] + 50)
    layer.B = rng.normal(size=(c["dOut"], c["r"]))
    x = rng.normal(size=(c["n"], c["dIn"]))
    gy = rng.normal(size=(c["n"], c["dOut"]))
    y = layer.forward(x)
    g = layer.backward(x, gy)
    W, A, B = layer.W.copy(), layer.A.copy(), layer.B.copy()
    layer.merge()
    out.append({"W": W.tolist(), "A": A.tolist(), "B": B.tolist(), "x": x.tolist(), "gy": gy.tolist(),
                "scale": layer.scale, "y": y.tolist(), "dA": g["A"].tolist(), "dB": g["B"].tolist(),
                "dx": g["x"].tolist(), "merged": layer.W.tolist(),
                "count": lora_param_count(c["dIn"], c["dOut"], c["r"])})
print(json.dumps(out))`,
    configs,
  ) as Run[];

  it("scale and parameter count match loraScale and loraParams", () => {
    configs.forEach((c, i) => {
      expect(runs[i].scale).toBeCloseTo(loraScale(c.alpha, c.r, c.rslora ? "rslora" : "lora"), 14);
      expect(runs[i].count).toBe(loraParams(c.dIn, c.dOut, c.r));
    });
  });

  it("forward and merge match loraForward and loraMerge", () => {
    runs.forEach((r) => {
      expectClose(r.y, loraForward(r.x, r.W, r.A, r.B, r.scale));
      expectClose(r.merged, loraMerge(r.W, r.A, r.B, r.scale));
    });
  });

  it("backward matches loraBackward", () => {
    runs.forEach((r) => {
      const g = loraBackward(r.x, r.W, r.A, r.B, r.scale, r.gy);
      expectClose(r.dA, g.dA);
      expectClose(r.dB, g.dB);
      expectClose(r.dx, g.dx);
    });
  });
}, 120_000);
