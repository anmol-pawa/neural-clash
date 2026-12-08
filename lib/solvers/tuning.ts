// Tuning solvers for Tuning Terraces (CUR T4): LoRA maths, the fine-tuning memory calculator, preference optimisation
// (Bradley-Terry reward models, DPO, the KL-regularised optimum, shaped RLHF rewards, PPO clipping), distillation, and the
// house decision guide (prompt vs RAG vs fine-tune vs train). Pure arithmetic; every number in T4 content comes from here
// or from a native run cross-checked against it. Matrices are row-major arrays of rows.
import { softmax, type Vec } from "./math";

export type Mat = readonly (readonly number[])[];

// ---------------------------------------------------------------- small matrix helpers

export function matmul(a: Mat, b: Mat): number[][] {
  const n = a.length;
  const k = b.length;
  const m = k ? b[0].length : 0;
  if (n && a[0].length !== k) throw new RangeError(`matmul: ${a[0].length} vs ${k}`);
  const out = Array.from({ length: n }, () => new Array<number>(m).fill(0));
  for (let i = 0; i < n; i++) {
    for (let p = 0; p < k; p++) {
      const aip = a[i][p];
      if (aip === 0) continue;
      const row = b[p];
      const o = out[i];
      for (let j = 0; j < m; j++) o[j] += aip * row[j];
    }
  }
  return out;
}

export function transpose(a: Mat): number[][] {
  if (!a.length) return [];
  return a[0].map((_, j) => a.map((row) => row[j]));
}

function addScaled(a: Mat, b: Mat, s: number): number[][] {
  return a.map((row, i) => row.map((v, j) => v + s * b[i][j]));
}

// ---------------------------------------------------------------- LoRA

/**
 * LoRA on a frozen linear layer y = x W^T with W: (dOut, dIn). The update is Delta W = scale * B A with A: (r, dIn) and
 * B: (dOut, r), so it has r (dIn + dOut) trainable parameters and rank at most r.
 */
export function loraParams(dIn: number, dOut: number, rank: number): number {
  return rank * (dIn + dOut);
}

/** Trainable fraction of one layer: r (dIn + dOut) / (dIn dOut). */
export function loraFraction(dIn: number, dOut: number, rank: number): number {
  return loraParams(dIn, dOut, rank) / (dIn * dOut);
}

/** Standard LoRA scale alpha / r; rank-stabilised LoRA (rsLoRA) uses alpha / sqrt(r) so the update size does not shrink with r. */
export function loraScale(alpha: number, rank: number, variant: "lora" | "rslora" = "lora"): number {
  if (!(rank > 0)) throw new RangeError("rank must be positive");
  return variant === "lora" ? alpha / rank : alpha / Math.sqrt(rank);
}

export type LoraTarget = "q" | "k" | "v" | "o" | "up" | "down";

/** (dIn, dOut) of each adaptable matrix in a Forge-13 style block (square attention projections, a 2-matrix FFN). */
export function targetShape(target: LoraTarget, dModel: number, dFF: number): [number, number] {
  if (target === "up") return [dModel, dFF];
  if (target === "down") return [dFF, dModel];
  return [dModel, dModel];
}

/** Trainable LoRA parameters for a whole model: layers x sum over the targeted matrices. */
export function loraModelParams(
  shape: { dModel: number; dFF: number; layers: number },
  rank: number,
  targets: readonly LoraTarget[],
): number {
  const perLayer = targets.reduce((s, t) => {
    const [i, o] = targetShape(t, shape.dModel, shape.dFF);
    return s + loraParams(i, o, rank);
  }, 0);
  return shape.layers * perLayer;
}

/** Merged weight W + scale B A: after merging, inference costs exactly what the base model costs. */
export function loraMerge(W: Mat, A: Mat, B: Mat, scale: number): number[][] {
  return addScaled(W, matmul(B, A), scale);
}

/** Forward for a batch x: (n, dIn): x W^T + scale (x A^T) B^T, computed without forming B A. */
export function loraForward(x: Mat, W: Mat, A: Mat, B: Mat, scale: number): number[][] {
  const base = matmul(x, transpose(W));
  const low = matmul(matmul(x, transpose(A)), transpose(B));
  return addScaled(base, low, scale);
}

/**
 * Backward with W frozen, given gy = dL/dy: (n, dOut). With h = x A^T:
 * dB = scale gy^T h, dA = scale (gy B)^T x, dx = gy W + scale (gy B) A. No gradient (and no optimiser state) for W.
 */
export function loraBackward(
  x: Mat,
  W: Mat,
  A: Mat,
  B: Mat,
  scale: number,
  gy: Mat,
): { dA: number[][]; dB: number[][]; dx: number[][] } {
  const h = matmul(x, transpose(A));
  const gyB = matmul(gy, B);
  const scaleAll = (m: number[][]) => m.map((r) => r.map((v) => v * scale));
  return {
    dB: scaleAll(matmul(transpose(gy), h)),
    dA: scaleAll(matmul(transpose(gyB), x)),
    dx: addScaled(matmul(gy, W), matmul(gyB, A), scale),
  };
}

// ---------------------------------------------------------------- memory calculator

/** Bytes per parameter for the model states of each method (activations, KV cache and framework overhead excluded). */
export interface TuneMemory {
  weights: number;
  grads: number;
  optimizer: number;
  total: number;
}

/** NF4 block size and the double-quantisation block size from the QLoRA paper (Dettmers et al., 2023). */
export const QLORA_BLOCK = 64;
export const QLORA_DQ_BLOCK = 256;

/**
 * Extra bits per base parameter spent on quantisation constants. Single quantisation stores one fp32 absmax per 64-weight
 * block (32 / 64 = 0.5 bits). Double quantisation stores those constants in 8 bits, plus one fp32 per 256 of them:
 * 8 / 64 + 32 / (64 * 256), about 0.127 bits.
 */
export function quantConstantBits(doubleQuant: boolean): number {
  return doubleQuant ? 8 / QLORA_BLOCK + 32 / (QLORA_BLOCK * QLORA_DQ_BLOCK) : 32 / QLORA_BLOCK;
}

export type TuneMethod = "full" | "lora" | "qlora";

/**
 * Model-state memory in bytes. Full fine-tuning: mixed-precision Adam on every weight (2 + 2 + 12 = 16 bytes/param).
 * LoRA: a frozen 16-bit base (2 bytes/param, no grads or optimiser state) plus adapters at `adapterBytes` per trainable
 * param (default 16: weight, grad, fp32 master, m and v). QLoRA: the base in 4-bit NF4 plus its quantisation constants,
 * and the same adapters.
 */
export function tuneMemory(o: {
  method: TuneMethod;
  params: number;
  trainable?: number;
  adapterBytes?: number;
  doubleQuant?: boolean;
}): TuneMemory {
  const { method, params } = o;
  if (method === "full") {
    const r = { weights: 2 * params, grads: 2 * params, optimizer: 12 * params };
    return { ...r, total: r.weights + r.grads + r.optimizer };
  }
  const trainable = o.trainable ?? 0;
  const perAdapter = o.adapterBytes ?? 16;
  const base = method === "lora" ? 2 * params : (params * (4 + quantConstantBits(o.doubleQuant ?? true))) / 8;
  // Adapter bytes split as 16-bit weight + 16-bit grad, and the rest is optimiser (master copy, m, v).
  const weights = base + 2 * trainable;
  const grads = 2 * trainable;
  const optimizer = (perAdapter - 4) * trainable;
  return { weights, grads, optimizer, total: weights + grads + optimizer };
}

// ---------------------------------------------------------------- preference optimisation

/** Numerically stable softplus log(1 + e^x). */
export function softplus(x: number): number {
  return Math.max(x, 0) + Math.log1p(Math.exp(-Math.abs(x)));
}

/** Stable logistic sigma(x) = 1 / (1 + e^-x). */
export function sigma(x: number): number {
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const e = Math.exp(x);
  return e / (1 + e);
}

/** Bradley-Terry: P(chosen beats rejected) = sigma(r_c - r_r). */
export function btProb(rChosen: number, rRejected: number): number {
  return sigma(rChosen - rRejected);
}

/** Reward-model loss on one pair: -log sigma(r_c - r_r) = softplus(r_r - r_c). Gradient wrt r_c is -sigma(r_r - r_c). */
export function rewardModelLoss(rChosen: number, rRejected: number): { loss: number; dChosen: number; dRejected: number } {
  const g = sigma(rRejected - rChosen);
  return { loss: softplus(rRejected - rChosen), dChosen: -g, dRejected: g };
}

export interface DpoPair {
  /** Summed log-probability of the chosen / rejected response under the policy being trained. */
  policyChosen: number;
  policyRejected: number;
  /** The same under the frozen reference model. */
  refChosen: number;
  refRejected: number;
}

/**
 * DPO on one pair. The implicit reward of a response is beta (log pi - log pi_ref). With margin
 * z = beta [(pc - rc) - (pr - rr)], the loss is -log sigma(z) = softplus(-z) and
 * dL/d pc = -beta sigma(-z), dL/d pr = +beta sigma(-z): the push is strongest on pairs the policy currently gets wrong.
 */
export function dpoLoss(p: DpoPair, beta: number): {
  loss: number;
  margin: number;
  rewardChosen: number;
  rewardRejected: number;
  dPolicyChosen: number;
  dPolicyRejected: number;
} {
  const rewardChosen = beta * (p.policyChosen - p.refChosen);
  const rewardRejected = beta * (p.policyRejected - p.refRejected);
  const margin = rewardChosen - rewardRejected;
  const w = beta * sigma(-margin);
  return { loss: softplus(-margin), margin, rewardChosen, rewardRejected, dPolicyChosen: -w, dPolicyRejected: w };
}

/** Batch mean DPO loss, and implicit-reward accuracy (the share of pairs whose chosen implicit reward is higher). */
export function dpoBatch(pairs: readonly DpoPair[], beta: number): { loss: number; accuracy: number; meanMargin: number } {
  let loss = 0;
  let correct = 0;
  let margin = 0;
  for (const p of pairs) {
    const r = dpoLoss(p, beta);
    loss += r.loss;
    margin += r.margin;
    if (r.margin > 0) correct += 1;
  }
  const n = pairs.length;
  return { loss: loss / n, accuracy: correct / n, meanMargin: margin / n };
}

/**
 * The optimum of max_pi E[r] - beta KL(pi || pi_ref) over a finite set of responses:
 * pi*(y) = pi_ref(y) exp(r(y) / beta) / Z. DPO's derivation inverts this: r(y) = beta log(pi*(y) / pi_ref(y)) + beta log Z.
 */
export function klOptimalPolicy(refProbs: Vec, rewards: Vec, beta: number): number[] {
  if (!(beta > 0)) throw new RangeError("beta must be positive");
  return softmax(refProbs.map((p, i) => Math.log(p) + rewards[i] / beta));
}

/** Expected reward minus beta KL(pi || pi_ref): the objective klOptimalPolicy maximises. */
export function klRegularisedObjective(probs: Vec, refProbs: Vec, rewards: Vec, beta: number): number {
  let er = 0;
  let kl = 0;
  probs.forEach((p, i) => {
    er += p * rewards[i];
    if (p > 0) kl += p * Math.log(p / refProbs[i]);
  });
  return er - beta * kl;
}

/**
 * Per-token shaped reward used in RLHF with PPO: each token pays -beta (log pi - log pi_ref) (a sampled KL estimate) and
 * the last token also receives the reward-model score.
 */
export function shapedRewards(score: number, logpPolicy: Vec, logpRef: Vec, beta: number): number[] {
  const out = logpPolicy.map((lp, t) => -beta * (lp - logpRef[t]));
  if (out.length) out[out.length - 1] += score;
  return out;
}

/** PPO's clipped surrogate for one sample: min(rho A, clip(rho, 1 - eps, 1 + eps) A), and its gradient wrt rho. */
export function ppoClip(ratio: number, advantage: number, eps = 0.2): { objective: number; dRatio: number } {
  const clipped = Math.min(Math.max(ratio, 1 - eps), 1 + eps);
  const a = ratio * advantage;
  const b = clipped * advantage;
  // When the clipped term is the smaller one and the ratio is outside the band, the gradient is zero.
  if (b < a) return { objective: b, dRatio: 0 };
  return { objective: a, dRatio: advantage };
}

// ---------------------------------------------------------------- distillation

/**
 * Knowledge-distillation loss T^2 KL(softmax(t / T) || softmax(s / T)) and its gradient wrt the student logits,
 * T (softmax(s / T) - softmax(t / T)). The T^2 factor keeps the gradient size roughly independent of T: for large T and
 * zero-mean logits it tends to (s - t) / K for K classes.
 */
export function kdLoss(teacher: Vec, student: Vec, T: number): { loss: number; grad: number[] } {
  if (!(T > 0)) throw new RangeError("temperature must be positive");
  const pt = softmax(teacher.map((v) => v / T));
  const ps = softmax(student.map((v) => v / T));
  let kl = 0;
  pt.forEach((p, i) => {
    if (p > 0) kl += p * (Math.log(p) - Math.log(ps[i]));
  });
  return { loss: T * T * kl, grad: ps.map((p, i) => T * (p - pt[i])) };
}

// ---------------------------------------------------------------- forgetting

/** Catastrophic forgetting on a held-out general task: accuracy lost after tuning (positive = forgot). */
export function forgetting(generalBefore: number, generalAfter: number): number {
  return generalBefore - generalAfter;
}

// ---------------------------------------------------------------- decision guide

export type Approach = "prompt" | "rag" | "finetune" | "pretrain";

export interface AdaptScenario {
  /** The model needs facts it was not trained on (private docs, recent events). */
  needsNewKnowledge: boolean;
  /** Those facts change often (days or weeks). */
  knowledgeChangesOften: boolean;
  /** Answers must cite sources. */
  needsCitations: boolean;
  /** The gap is behaviour: a format, tone, style or narrow skill that prompting cannot hold reliably. */
  needsBehaviourChange: boolean;
  /** Good labelled input-output examples available. */
  labelledExamples: number;
  /** Prompt length or per-call latency/cost is a hard constraint (e.g. a long few-shot prompt is too slow at volume). */
  promptBudgetTight: boolean;
  /** A new language, modality or domain that no available base model covers at all. */
  noUsableBaseModel: boolean;
  /** Prompting alone already meets the quality bar on the eval set. */
  promptMeetsBar: boolean;
}

/** Below this many good examples, supervised fine-tuning is usually not worth it (a house rule of thumb, not a law). */
export const MIN_SFT_EXAMPLES = 100;

/**
 * The house decision guide. Start with the cheapest thing that passes the eval set; add retrieval for knowledge, tuning
 * for behaviour, and train from scratch only when nothing usable exists. Returns the ordered stack plus the reasons.
 */
export function adaptationAdvice(s: AdaptScenario): { stack: Approach[]; reasons: string[] } {
  const reasons: string[] = [];
  if (s.noUsableBaseModel) {
    reasons.push("No base model covers the language/modality/domain, so pretraining (or continued pretraining) is the only route.");
    return { stack: ["pretrain"], reasons };
  }
  const stack: Approach[] = ["prompt"];
  reasons.push("Always start with a prompt and an eval set: it is the cheapest baseline and every later step is measured against it.");
  if (s.needsNewKnowledge || s.needsCitations) {
    stack.push("rag");
    if (s.knowledgeChangesOften) reasons.push("Knowledge changes often: re-indexing documents is minutes, re-tuning is a training run.");
    if (s.needsCitations) reasons.push("Citations need retrieved passages to point at; weights cannot cite.");
    if (s.needsNewKnowledge && !s.knowledgeChangesOften && !s.needsCitations)
      reasons.push("Facts belong in a retrievable store: tuning teaches style far more reliably than it injects facts.");
  }
  const wantsTune = (s.needsBehaviourChange && !s.promptMeetsBar) || (s.promptBudgetTight && s.promptMeetsBar);
  if (wantsTune) {
    if (s.labelledExamples >= MIN_SFT_EXAMPLES) {
      stack.push("finetune");
      reasons.push(
        s.needsBehaviourChange && !s.promptMeetsBar
          ? "A behaviour gap that prompting cannot close, with enough examples: fine-tune (LoRA first) and keep the eval set."
          : "The prompt works but is too long or slow at volume: fine-tune to bake the instructions in and shorten the prompt.",
      );
    } else {
      reasons.push(`Fewer than ${MIN_SFT_EXAMPLES} good examples: collect or synthesise more data before fine-tuning.`);
    }
  }
  if (stack.length === 1 && s.promptMeetsBar) reasons.push("Prompting meets the bar: stop here and monitor.");
  return { stack, reasons };
}
