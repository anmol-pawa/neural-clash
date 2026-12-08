import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { numericGrad } from "../lib/solvers/math";
import {
  MIN_SFT_EXAMPLES,
  adaptationAdvice,
  btProb,
  dpoBatch,
  dpoLoss,
  forgetting,
  kdLoss,
  klOptimalPolicy,
  klRegularisedObjective,
  loraBackward,
  loraForward,
  loraFraction,
  loraMerge,
  loraModelParams,
  loraParams,
  loraScale,
  matmul,
  ppoClip,
  quantConstantBits,
  rewardModelLoss,
  shapedRewards,
  sigma,
  softplus,
  transpose,
  tuneMemory,
  type AdaptScenario,
  type DpoPair,
} from "../lib/solvers/tuning";

const python = findPython() as string;

function py(script: string, input: unknown): unknown {
  const r = spawnSync(python, ["-I", "-c", `import json, sys\nimport numpy as np\n${script}`], {
    input: JSON.stringify(input),
    encoding: "utf8",
    timeout: 120_000,
  });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randMat(r: () => number, n: number, m: number): number[][] {
  return Array.from({ length: n }, () => Array.from({ length: m }, () => r() * 2 - 1));
}

const flat = (m: number[][]) => m.flat();
function reshape(v: number[], n: number, m: number): number[][] {
  return Array.from({ length: n }, (_, i) => v.slice(i * m, (i + 1) * m));
}

describe("LoRA counts and scaling", () => {
  it("one layer has r (dIn + dOut) trainable params", () => {
    expect(loraParams(4096, 4096, 8)).toBe(65_536);
    expect(loraFraction(4096, 4096, 8)).toBeCloseTo(65_536 / 4096 ** 2, 15);
    expect(loraFraction(4096, 4096, 8)).toBeLessThan(0.004);
  });

  it("model totals sum the targeted matrices per layer", () => {
    const shape = { dModel: 64, dFF: 256, layers: 4 };
    expect(loraModelParams(shape, 4, ["q", "v"])).toBe(4 * 2 * 4 * 128);
    expect(loraModelParams(shape, 4, ["up", "down"])).toBe(4 * 2 * 4 * (64 + 256));
    expect(loraModelParams(shape, 4, [])).toBe(0);
  });

  it("alpha / r vs rsLoRA alpha / sqrt(r)", () => {
    expect(loraScale(16, 8)).toBe(2);
    expect(loraScale(16, 16, "rslora")).toBe(4);
    expect(() => loraScale(16, 0)).toThrow();
  });
});

describe("LoRA forward, merge and backward", () => {
  const r = rng(7);
  const [n, dIn, dOut, rank] = [5, 6, 4, 2];
  const x = randMat(r, n, dIn);
  const W = randMat(r, dOut, dIn);
  const A = randMat(r, rank, dIn);
  const B = randMat(r, dOut, rank);
  const s = loraScale(4, rank);

  it("B = 0 at init means the adapted layer equals the base layer", () => {
    const zeroB = B.map((row) => row.map(() => 0));
    expect(loraForward(x, W, A, zeroB, s)).toEqual(matmul(x, transpose(W)));
  });

  it("the unmerged forward equals x times the merged weight", () => {
    const merged = loraMerge(W, A, B, s);
    const a = flat(loraForward(x, W, A, B, s));
    const b = flat(matmul(x, transpose(merged)));
    a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 12));
  });

  it("gradients match finite differences on L = sum(y * G)", () => {
    const G = randMat(r, n, dOut);
    const loss = (xx: number[][], AA: number[][], BB: number[][]) =>
      flat(loraForward(xx, W, AA, BB, s)).reduce((acc, v, i) => acc + v * flat(G)[i], 0);
    const g = loraBackward(x, W, A, B, s, G);
    const nA = numericGrad((v) => loss(x, reshape(v, rank, dIn), B), flat(A));
    const nB = numericGrad((v) => loss(x, A, reshape(v, dOut, rank)), flat(B));
    const nx = numericGrad((v) => loss(reshape(v, n, dIn), A, B), flat(x));
    flat(g.dA).forEach((v, i) => expect(v).toBeCloseTo(nA[i], 6));
    flat(g.dB).forEach((v, i) => expect(v).toBeCloseTo(nB[i], 6));
    flat(g.dx).forEach((v, i) => expect(v).toBeCloseTo(nx[i], 6));
  });

  it("with B = 0 only B gets a gradient at the first step (A's gradient is zero)", () => {
    const zeroB = B.map((row) => row.map(() => 0));
    const g = loraBackward(x, W, A, zeroB, s, randMat(r, n, dOut));
    expect(flat(g.dA).every((v) => v === 0)).toBe(true);
    expect(flat(g.dB).some((v) => v !== 0)).toBe(true);
  });

  it("numpy agrees on the merged weight, and its update has rank <= r", () => {
    const out = py(
      `d = json.load(sys.stdin)
W, A, B, s = np.array(d["W"]), np.array(d["A"]), np.array(d["B"]), d["s"]
dW = s * B @ A
print(json.dumps({"merged": (W + dW).tolist(), "rank": int(np.linalg.matrix_rank(dW))}))`,
      { W, A, B, s },
    ) as { merged: number[][]; rank: number };
    expect(out.rank).toBeLessThanOrEqual(rank);
    flat(loraMerge(W, A, B, s)).forEach((v, i) => expect(v).toBeCloseTo(flat(out.merged)[i], 12));
  });
});

describe("fine-tuning memory calculator", () => {
  it("full fine-tuning is 16 bytes per parameter with mixed-precision Adam", () => {
    expect(tuneMemory({ method: "full", params: 7e9 }).total).toBe(112e9);
  });

  it("QLoRA constants: 0.5 bits single, about 0.127 bits double quantised", () => {
    expect(quantConstantBits(false)).toBe(0.5);
    expect(quantConstantBits(true)).toBeCloseTo(0.127, 3);
  });

  it("LoRA and QLoRA cut the base weights and drop their gradients and optimiser state", () => {
    const params = 7e9;
    const trainable = 20e6;
    const lora = tuneMemory({ method: "lora", params, trainable });
    const q = tuneMemory({ method: "qlora", params, trainable });
    expect(lora.weights).toBe(2 * params + 2 * trainable);
    expect(lora.grads).toBe(2 * trainable);
    expect(lora.total).toBe(2 * params + 16 * trainable);
    expect(q.total).toBeCloseTo((params * (4 + quantConstantBits(true))) / 8 + 16 * trainable, 0);
    expect(q.total).toBeLessThan(lora.total / 3.5);
    expect(lora.total).toBeLessThan(tuneMemory({ method: "full", params }).total / 7);
  });
});

describe("reward models and DPO", () => {
  it("stable softplus and sigma at extremes", () => {
    expect(softplus(1000)).toBe(1000);
    expect(softplus(-1000)).toBe(0);
    expect(softplus(0)).toBeCloseTo(Math.LN2, 15);
    expect(sigma(-1000)).toBe(0);
    expect(sigma(1000)).toBe(1);
    expect(sigma(2) + sigma(-2)).toBeCloseTo(1, 15);
  });

  it("Bradley-Terry loss and gradient", () => {
    expect(btProb(1, 1)).toBe(0.5);
    const { loss, dChosen, dRejected } = rewardModelLoss(2, 0.5);
    expect(loss).toBeCloseTo(-Math.log(sigma(1.5)), 12);
    const [nc, nr] = numericGrad((v) => rewardModelLoss(v[0], v[1]).loss, [2, 0.5]);
    expect(dChosen).toBeCloseTo(nc, 8);
    expect(dRejected).toBeCloseTo(nr, 8);
  });

  const pair: DpoPair = { policyChosen: -12.3, policyRejected: -10.1, refChosen: -12.0, refRejected: -10.5 };

  it("DPO at policy = reference has loss log 2 and zero margin", () => {
    const r = dpoLoss({ policyChosen: -3, policyRejected: -4, refChosen: -3, refRejected: -4 }, 0.1);
    expect(r.margin).toBe(0);
    expect(r.loss).toBeCloseTo(Math.LN2, 15);
  });

  it("DPO gradient matches finite differences and the reference gets none", () => {
    const beta = 0.5;
    const f = (v: number[]) => dpoLoss({ ...pair, policyChosen: v[0], policyRejected: v[1] }, beta).loss;
    const [nc, nr] = numericGrad(f, [pair.policyChosen, pair.policyRejected]);
    const r = dpoLoss(pair, beta);
    expect(r.dPolicyChosen).toBeCloseTo(nc, 8);
    expect(r.dPolicyRejected).toBeCloseTo(nr, 8);
    expect(r.dPolicyChosen).toBeLessThan(0); // raises the chosen log-prob
    expect(r.margin).toBeCloseTo(beta * (-0.3 - 0.4), 12);
  });

  it("DPO matches a native numpy implementation on a random batch", () => {
    const r = rng(11);
    const pairs: DpoPair[] = Array.from({ length: 50 }, () => ({
      policyChosen: -20 * r(),
      policyRejected: -20 * r(),
      refChosen: -20 * r(),
      refRejected: -20 * r(),
    }));
    const got = py(
      `d = json.load(sys.stdin)
P = np.array([[p["policyChosen"], p["policyRejected"], p["refChosen"], p["refRejected"]] for p in d["pairs"]])
z = d["beta"] * ((P[:,0] - P[:,2]) - (P[:,1] - P[:,3]))
loss = np.logaddexp(0, -z)
print(json.dumps({"loss": float(loss.mean()), "acc": float((z > 0).mean())}))`,
      { pairs, beta: 0.2 },
    ) as { loss: number; acc: number };
    const b = dpoBatch(pairs, 0.2);
    expect(b.loss).toBeCloseTo(got.loss, 12);
    expect(b.accuracy).toBe(got.acc);
  });

  it("the KL-regularised optimum beats nearby policies and its implicit reward recovers r up to a constant", () => {
    const ref = [0.5, 0.3, 0.15, 0.05];
    const rew = [0.0, 1.0, 2.0, -1.0];
    const beta = 0.7;
    const opt = klOptimalPolicy(ref, rew, beta);
    expect(opt.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 14);
    const best = klRegularisedObjective(opt, ref, rew, beta);
    const r = rng(3);
    for (let k = 0; k < 50; k++) {
      const noisy = opt.map((p) => p * (1 + 0.2 * (r() - 0.5)));
      const z = noisy.reduce((a, b) => a + b, 0);
      expect(klRegularisedObjective(noisy.map((p) => p / z), ref, rew, beta)).toBeLessThanOrEqual(best + 1e-12);
    }
    const implicit = opt.map((p, i) => beta * Math.log(p / ref[i]));
    const shift = rew[0] - implicit[0];
    implicit.forEach((v, i) => expect(v + shift).toBeCloseTo(rew[i], 12));
    // Small beta tends to the argmax; large beta stays near the reference.
    expect(klOptimalPolicy(ref, rew, 0.01)[2]).toBeGreaterThan(0.99);
    klOptimalPolicy(ref, rew, 1e6).forEach((p, i) => expect(p).toBeCloseTo(ref[i], 5));
  });

  it("shaped RLHF rewards charge the KL per token and pay the score at the end", () => {
    const sr = shapedRewards(2, [-1, -2, -0.5], [-1.2, -2, -1], 0.1);
    expect(sr[0]).toBeCloseTo(-0.02, 12);
    expect(sr[1]).toBeCloseTo(0, 12);
    expect(sr[2]).toBeCloseTo(2 - 0.05, 12);
  });

  it("PPO clipping removes the incentive to move the ratio past the band", () => {
    expect(ppoClip(1.5, 1)).toEqual({ objective: 1.2, dRatio: 0 });
    expect(ppoClip(1.1, 1)).toEqual({ objective: 1.1, dRatio: 1 });
    expect(ppoClip(0.5, -1)).toEqual({ objective: -0.8, dRatio: 0 });
    // Moving the wrong way is never clipped: the pessimistic bound keeps the gradient.
    expect(ppoClip(0.5, 1)).toEqual({ objective: 0.5, dRatio: 1 });
    expect(ppoClip(1.5, -1)).toEqual({ objective: -1.5, dRatio: -1 });
  });
});

describe("distillation", () => {
  const t = [2.0, 0.5, -1.0, 0.1];
  const s = [1.0, 1.0, 0.0, -0.5];

  it("KD gradient matches finite differences at several temperatures", () => {
    for (const T of [1, 2, 5]) {
      const g = kdLoss(t, s, T).grad;
      const num = numericGrad((v) => kdLoss(t, v, T).loss, s);
      g.forEach((v, i) => expect(v).toBeCloseTo(num[i], 7));
    }
  });

  it("loss is zero when the student copies the teacher, and positive otherwise", () => {
    expect(kdLoss(t, t, 3).loss).toBeCloseTo(0, 14);
    expect(kdLoss(t, s, 3).loss).toBeGreaterThan(0);
  });

  it("with T^2 the high-temperature gradient tends to (s - t) / K for zero-mean logits", () => {
    const center = (v: number[]) => v.map((x) => x - v.reduce((a, b) => a + b, 0) / v.length);
    const tc = center(t);
    const sc = center(s);
    const g = kdLoss(tc, sc, 1000).grad;
    g.forEach((v, i) => expect(v).toBeCloseTo((sc[i] - tc[i]) / 4, 3));
  });

  it("forgetting is accuracy lost on the general task", () => {
    expect(forgetting(0.82, 0.71)).toBeCloseTo(0.11, 12);
  });
});

describe("decision guide", () => {
  const base: AdaptScenario = {
    needsNewKnowledge: false,
    knowledgeChangesOften: false,
    needsCitations: false,
    needsBehaviourChange: false,
    labelledExamples: 0,
    promptBudgetTight: false,
    noUsableBaseModel: false,
    promptMeetsBar: true,
  };

  it("prompting that meets the bar stops at prompt", () => {
    expect(adaptationAdvice(base).stack).toEqual(["prompt"]);
  });

  it("fresh private docs with citations add RAG, not fine-tuning", () => {
    const a = adaptationAdvice({ ...base, needsNewKnowledge: true, knowledgeChangesOften: true, needsCitations: true });
    expect(a.stack).toEqual(["prompt", "rag"]);
  });

  it("a behaviour gap with enough examples adds fine-tuning; too few asks for data", () => {
    const s = { ...base, needsBehaviourChange: true, promptMeetsBar: false };
    expect(adaptationAdvice({ ...s, labelledExamples: 2000 }).stack).toEqual(["prompt", "finetune"]);
    const few = adaptationAdvice({ ...s, labelledExamples: MIN_SFT_EXAMPLES - 1 });
    expect(few.stack).toEqual(["prompt"]);
    expect(few.reasons.join(" ")).toMatch(/collect or synthesise/);
  });

  it("knowledge and behaviour together stack RAG and fine-tuning", () => {
    const a = adaptationAdvice({
      ...base,
      needsNewKnowledge: true,
      needsBehaviourChange: true,
      promptMeetsBar: false,
      labelledExamples: 500,
    });
    expect(a.stack).toEqual(["prompt", "rag", "finetune"]);
  });

  it("a working but too-long prompt is distilled into a fine-tune", () => {
    expect(adaptationAdvice({ ...base, promptBudgetTight: true, labelledExamples: 1000 }).stack).toEqual(["prompt", "finetune"]);
  });

  it("no usable base model means pretraining", () => {
    expect(adaptationAdvice({ ...base, noUsableBaseModel: true }).stack).toEqual(["pretrain"]);
  });
});
