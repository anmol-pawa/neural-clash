import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { dpoBatch, dpoLoss, rewardModelLoss, sigma, softplus } from "../lib/solvers/tuning";

const python = findPython() as string;
const LAB = join(process.cwd(), "content/labs/forge-dpo");

/** Runs Python with the Lab reference loaded; `script` reads JSON from stdin and prints JSON. */
function runReference(script: string, input: unknown): unknown {
  const prelude = `import json, sys\nimport numpy as np\nexec(open(${JSON.stringify(join(LAB, "reference/solution.py"))}).read())\n`;
  const r = spawnSync(python, ["-I", "-c", prelude + script], { input: JSON.stringify(input), encoding: "utf8", timeout: 120_000 });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

type Batch = { pc: number[]; pr: number[]; rc: number[]; rr: number[]; beta: number };
type Out = {
  xs: number[];
  logSig: number[];
  sig: number[];
  rm: { loss: number; d_chosen: number[]; d_rejected: number[]; accuracy: number };
  dpo: { loss: number; d_chosen: number[]; d_rejected: number[]; reward_chosen: number[]; reward_rejected: number[]; margin: number[]; accuracy: number };
};

describe("forge-dpo Lab agrees with the T4 solver (lib/solvers/tuning.ts)", () => {
  const batches: Batch[] = [
    { pc: [-12.5, -30.1, -8.2, -15], pr: [-14, -29.4, -9.9, -15], rc: [-13, -31, -8, -14.2], rr: [-13.5, -30, -10.5, -14.2], beta: 0.1 },
    { pc: [-40, -2, -55.5], pr: [-38, -6.5, -50], rc: [-41.2, -2.1, -53], rr: [-37, -6, -52], beta: 0.5 },
    { pc: [-3, -900], pr: [-900, -3], rc: [-3, -3], rr: [-3, -3], beta: 2 },
  ];
  const outs = runReference(
    `out = []
for b in json.load(sys.stdin):
    xs = [-800.0, -30.0, -2.5, 0.0, 1.5, 40.0, 800.0]
    d = dpo_loss(np.array(b["pc"]), np.array(b["pr"]), np.array(b["rc"]), np.array(b["rr"]), b["beta"])
    rm = reward_model_loss(np.array(b["pc"]), np.array(b["pr"]))
    out.append({"xs": xs, "logSig": log_sigmoid(np.array(xs)).tolist(), "sig": sigmoid(np.array(xs)).tolist(),
                "rm": {k: (v.tolist() if hasattr(v, "tolist") else v) for k, v in rm.items()},
                "dpo": {k: (v.tolist() if hasattr(v, "tolist") else v) for k, v in d.items()}})
print(json.dumps(out))`,
    batches,
  ) as Out[];

  it("log_sigmoid and sigmoid match -softplus(-x) and sigma", () => {
    const o = outs[0];
    o.xs.forEach((x, i) => {
      expect(o.logSig[i]).toBeCloseTo(-softplus(-x), 12);
      expect(o.sig[i]).toBeCloseTo(sigma(x), 14);
    });
  });

  it("reward_model_loss matches rewardModelLoss (per pair, averaged)", () => {
    batches.forEach((b, i) => {
      const n = b.pc.length;
      const per = b.pc.map((c, j) => rewardModelLoss(c, b.pr[j]));
      expect(outs[i].rm.loss).toBeCloseTo(per.reduce((s, p) => s + p.loss, 0) / n, 10);
      per.forEach((p, j) => {
        expect(outs[i].rm.d_chosen[j] * n).toBeCloseTo(p.dChosen, 12);
        expect(outs[i].rm.d_rejected[j] * n).toBeCloseTo(p.dRejected, 12);
      });
    });
  });

  it("dpo_loss matches dpoLoss and dpoBatch", () => {
    batches.forEach((b, i) => {
      const n = b.pc.length;
      const pairs = b.pc.map((_, j) => ({ policyChosen: b.pc[j], policyRejected: b.pr[j], refChosen: b.rc[j], refRejected: b.rr[j] }));
      const batch = dpoBatch(pairs, b.beta);
      const o = outs[i].dpo;
      expect(o.loss).toBeCloseTo(batch.loss, 10);
      expect(o.accuracy).toBe(batch.accuracy);
      pairs.forEach((p, j) => {
        const s = dpoLoss(p, b.beta);
        expect(o.margin[j]).toBeCloseTo(s.margin, 12);
        expect(o.reward_chosen[j]).toBeCloseTo(s.rewardChosen, 12);
        expect(o.reward_rejected[j]).toBeCloseTo(s.rewardRejected, 12);
        expect(o.d_chosen[j] * n).toBeCloseTo(s.dPolicyChosen, 12);
        expect(o.d_rejected[j] * n).toBeCloseTo(s.dPolicyRejected, 12);
      });
    });
  });
}, 120_000);
