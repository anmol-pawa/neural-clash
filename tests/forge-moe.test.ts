import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { droppedTokens, expertCapacity, switchBalanceLoss } from "../lib/solvers/pretrain";

const python = findPython() as string;
const LAB = join(process.cwd(), "content/labs/forge-moe");

/** Runs Python with the Lab reference loaded; `script` reads JSON from stdin and prints JSON. */
function runReference(script: string, input: unknown): unknown {
  const prelude = `import json, sys\nimport numpy as np\nexec(open(${JSON.stringify(join(LAB, "reference/solution.py"))}).read())\n`;
  const r = spawnSync(python, ["-I", "-c", prelude + script], { input: JSON.stringify(input), encoding: "utf8", timeout: 120_000 });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

type Run = { capacity: number; counts: number[]; kept: number; balance: number; fractions: number[]; meanProbs: number[]; n: number; k: number };

describe("forge-moe Lab agrees with the T3 solver (lib/solvers/pretrain.ts)", () => {
  const configs = [
    { d: 6, experts: 4, k: 1, cf: 1.0, n: 16, seed: 0 },
    { d: 6, experts: 4, k: 2, cf: 1.25, n: 20, seed: 1 },
    { d: 8, experts: 8, k: 2, cf: 0.5, n: 24, seed: 2 },
    { d: 5, experts: 3, k: 1, cf: 2.0, n: 9, seed: 3 },
    { d: 4, experts: 6, k: 3, cf: 0.75, n: 30, seed: 4 },
  ];
  const runs = runReference(
    `out = []
for c in json.load(sys.stdin):
    m = MoELayer(c["d"], c["experts"], 4, k=c["k"], capacity_factor=c["cf"], seed=c["seed"])
    x = np.random.default_rng(c["seed"]).normal(size=(c["n"], c["d"])) * 2
    probs, idx, gates, keep = m.route(x)
    out.append({"capacity": expert_capacity(c["n"], c["experts"], c["cf"], c["k"]),
                "counts": np.bincount(idx.ravel(), minlength=c["experts"]).tolist(),
                "kept": int(keep.sum()), "balance": balance_loss(probs, idx, c["experts"]),
                "fractions": (np.bincount(idx.ravel(), minlength=c["experts"]) / idx.size).tolist(),
                "meanProbs": probs.mean(axis=0).tolist(), "n": c["n"], "k": c["k"]})
print(json.dumps(out))`,
    configs,
  ) as Run[];

  it("capacity matches expertCapacity", () => {
    configs.forEach((c, i) => expect(runs[i].capacity).toBe(expertCapacity(c.n, c.experts, c.cf, c.k)));
  });

  it("dropped assignments match droppedTokens on the pre-drop counts", () => {
    runs.forEach((r) => expect(r.n * r.k - r.kept).toBe(droppedTokens(r.counts, r.capacity)));
    expect(runs.some((r) => r.n * r.k > r.kept)).toBe(true);
  });

  it("balance loss matches switchBalanceLoss", () => {
    runs.forEach((r) => expect(r.balance).toBeCloseTo(switchBalanceLoss(r.fractions, r.meanProbs), 12));
  });
}, 120_000);
