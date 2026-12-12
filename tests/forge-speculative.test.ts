import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import {
  acceptanceRate,
  expectedTokensPerPass,
  optimalGamma,
  residual,
  speculativeOutputLaw,
  speculativeSpeedup,
  speculativeStep,
} from "../lib/solvers/serving";

const python = findPython() as string;
const LAB = join(process.cwd(), "content/labs/forge-speculative");

/** Runs Python with the Lab reference loaded; `script` reads JSON from stdin and prints JSON. */
function runReference(script: string, input: unknown): unknown {
  const prelude = `import json, sys\nimport numpy as np\nexec(open(${JSON.stringify(join(LAB, "reference/solution.py"))}).read())\n`;
  const r = spawnSync(python, ["-I", "-c", prelude + script], { input: JSON.stringify(input), encoding: "utf8", timeout: 120_000 });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

/** Deterministic distributions (some with zeros) from a small LCG, so both sides see identical inputs. */
function dists(count: number, v: number, seed: number): number[][] {
  let s = seed;
  const next = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  return Array.from({ length: count }, (_, k) => {
    const raw = Array.from({ length: v }, (_, i) => (k % 3 === 0 && i === k % v ? 0 : next() + 0.01));
    const z = raw.reduce((a, b) => a + b, 0);
    return raw.map((x) => x / z);
  });
}

describe("forge-speculative Lab agrees with the T5 solver (lib/solvers/serving.ts)", () => {
  const ps = dists(12, 5, 7);
  const qs = dists(12, 5, 99);
  const steps = ps.map((_, i) => ({ x: (i * 2) % 5, u: (i * 0.137) % 1, ur: (i * 0.311 + 0.05) % 1 }));
  const grid = [0.3, 0.6, 0.8, 0.9, 0.97].flatMap((a) => [0, 0.05, 0.2, 0.5].map((c) => ({ a, c })));
  const out = runReference(
    `inp = json.load(sys.stdin)
res = {"acc": [], "res": [], "law": [], "step": []}
for p, q, s in zip(inp["ps"], inp["qs"], inp["steps"]):
    res["acc"].append(acceptance_rate(p, q))
    res["res"].append(np.asarray(residual(p, q)).tolist())
    res["law"].append(np.asarray(output_law(p, q)).tolist())
    x = s["x"] if q[s["x"]] > 0 else int(np.argmax(q))
    tok, ok = verify_token(p, q, x, s["u"], s["ur"])
    res["step"].append([x, int(tok), bool(ok)])
res["exp"] = [[expected_tokens(g["a"], k) for k in range(9)] for g in inp["grid"]]
res["spd"] = [speedup(g["a"], 4, g["c"]) for g in inp["grid"]]
res["opt"] = [list(optimal_gamma(g["a"], g["c"])) for g in inp["grid"]]
print(json.dumps(res))`,
    { ps, qs, steps, grid },
  ) as { acc: number[]; res: number[][]; law: number[][]; step: [number, number, boolean][]; exp: number[][]; spd: number[]; opt: [number, number][] };

  it("acceptance rate, residual and output law match", () => {
    ps.forEach((p, i) => {
      expect(out.acc[i]).toBeCloseTo(acceptanceRate(p, qs[i]), 14);
      residual(p, qs[i]).forEach((v, j) => expect(out.res[i][j]).toBeCloseTo(v, 14));
      speculativeOutputLaw(p, qs[i]).forEach((v, j) => {
        expect(out.law[i][j]).toBeCloseTo(v, 14);
        expect(out.law[i][j]).toBeCloseTo(p[j], 12);
      });
    });
  });

  it("verify_token emits the same token as speculativeStep", () => {
    ps.forEach((p, i) => {
      const [x, tok, ok] = out.step[i];
      const want = speculativeStep(p, qs[i], x, steps[i].u, steps[i].ur);
      expect([tok, ok]).toEqual([want.token, want.accepted]);
    });
  });

  it("expected tokens, speed-up and optimal draft length match", () => {
    grid.forEach(({ a, c }, i) => {
      out.exp[i].forEach((v, k) => expect(v).toBeCloseTo(expectedTokensPerPass(a, k), 12));
      expect(out.spd[i]).toBeCloseTo(speculativeSpeedup(a, 4, c), 12);
      const best = optimalGamma(a, c);
      expect(out.opt[i][0]).toBe(best.gamma);
      expect(out.opt[i][1]).toBeCloseTo(best.speedup, 12);
    });
  });
});
