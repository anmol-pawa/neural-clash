import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { TUNING_DECK } from "../lib/cards/samples";
import { LABS } from "../lib/labs/catalog";
import { TUNING_LESSONS } from "../lib/lessons/lessons";
import { LOOPS, SKILLS, scoreSkill } from "../lib/readiness/readiness";
import { tuning } from "../lib/solvers";

type Card = { id: string; kind: string; topic: string; choices?: string[]; answer?: number | number[]; answers?: number[] };
const byId = (id: string) => TUNING_DECK.cards.find((c) => c.id === id) as unknown as Card;
const predict = (id: string) => { const c = byId(id); return c.choices![c.answer as number]; };
const nums = (id: string) => predict(id).replace(/[[\],]/g, " ").trim().split(/\s+/).map(Number);
const derive = (id: string) => byId(id).answers!;
const r = (v: number, p: number) => Math.round(v * 10 ** p) / 10 ** p;
const pair = (policyChosen: number, refChosen: number, policyRejected: number, refRejected: number) => ({ policyChosen, refChosen, policyRejected, refRejected });

describe("Tuning Terraces deck", () => {
  it("has enough cards over five topics, with unique ids", () => {
    expect(TUNING_DECK.cards.length).toBeGreaterThanOrEqual(30);
    expect(new Set(TUNING_DECK.cards.map((c) => c.id)).size).toBe(TUNING_DECK.cards.length);
    expect(new Set(TUNING_DECK.cards.map((c) => c.topic))).toEqual(new Set(["tn-lora", "tn-memory", "tn-preference", "tn-sft", "tn-decide"]));
  });

  it("LoRA answers agree with loraParams, loraModelParams, loraScale, loraForward and loraBackward", () => {
    const p = tuning.loraParams(4096, 4096, 8);
    expect(nums("tn-lora-params")).toEqual([p, r(tuning.loraFraction(4096, 4096, 8), 4)]);
    const shape = { dModel: 4096, dFF: 11008, layers: 32 };
    expect(Number(predict("tn-lora-model"))).toBe(r(tuning.loraModelParams(shape, 16, ["q", "v"]) / 1e6, 2));
    expect(nums("tn-lora-scale")).toEqual([...[8, 64].map((k) => tuning.loraScale(16, k)), ...[8, 64].map((k) => r(tuning.loraScale(16, k, "rslora"), 3))]);
    const [params, mb] = derive("tn-derive-lora");
    const q = tuning.loraModelParams({ dModel: 2048, dFF: 8192, layers: 24 }, 8, ["q", "k", "v", "o"]);
    expect(params).toBeCloseTo(q / 1e6, 6);
    expect(mb).toBeCloseTo((16 * q) / 1e6, 5);
    // With B = 0, the solver's forward equals the base and dA is exactly zero, as the init card claims.
    const W = [[1, 2], [3, -1], [0.5, 0.25]];
    const A = [[0.3, -0.7]];
    const B = [[0], [0], [0]];
    const x = [[1, -2], [0.5, 4]];
    expect(predict("tn-lora-init")).toBe("True 0.0");
    expect(tuning.loraForward(x, W, A, B, 2)).toEqual(tuning.matmul(x, tuning.transpose(W)));
    const g = tuning.loraBackward(x, W, A, B, 2, [[1, 0, -1], [2, 1, 0]]);
    expect(g.dA.flat().every((v) => v === 0)).toBe(true);
    expect(g.dB.flat().some((v) => v !== 0)).toBe(true);
    expect(nums("tn-lora-rank")[0]).toBe(4);
  });

  it("memory answers agree with tuneMemory and quantConstantBits", () => {
    const full = tuning.tuneMemory({ method: "full", params: 7e9 });
    const lora = tuning.tuneMemory({ method: "lora", params: 7e9, trainable: 4e7 });
    expect(nums("tn-mem-full-lora")).toEqual([full.total / 1e9, r(lora.total / 1e9, 6)]);
    expect(nums("tn-qlora-bits")).toEqual([tuning.quantConstantBits(false), r(tuning.quantConstantBits(true), 3)]);
    const q7 = tuning.tuneMemory({ method: "qlora", params: 7e9, trainable: 4e7, doubleQuant: true });
    expect(Number(predict("tn-qlora-mem"))).toBe(r(q7.total / 1e9, 2));
    const q13 = tuning.tuneMemory({ method: "qlora", params: 13e9, trainable: 5e7, doubleQuant: true });
    const [base, adapters, total] = derive("tn-derive-qlora");
    expect(total).toBeCloseTo(q13.total / 1e9, 5);
    expect(base + adapters).toBeCloseTo(q13.total / 1e9, 5);
    expect(adapters).toBeCloseTo((q13.total - tuning.tuneMemory({ method: "qlora", params: 13e9, doubleQuant: true }).total) / 1e9, 6);
  });

  it("preference answers agree with btProb, rewardModelLoss, dpoLoss, dpoBatch, klOptimalPolicy, shapedRewards and ppoClip", () => {
    expect(Number(predict("tn-bt-prob"))).toBe(r(tuning.btProb(2, 0.5), 4));
    expect(nums("tn-rm-loss")).toEqual([r(tuning.rewardModelLoss(1, 1).loss, 4), r(tuning.rewardModelLoss(0, 2).loss, 4)]);
    const d = tuning.dpoLoss(pair(-12, -14, -15, -14), 0.1);
    expect(nums("tn-dpo-margin")).toEqual([r(d.rewardChosen, 3), r(d.rewardRejected, 3), r(d.loss, 4)]);
    const init = tuning.dpoBatch([pair(-10, -10, -11, -11), pair(-8, -8, -9, -9), pair(-12, -12, -7, -7)], 0.1);
    expect(nums("tn-dpo-init")).toEqual([r(init.loss, 4), init.accuracy]);
    const g0 = tuning.dpoLoss(pair(0, 0, 0, 0), 0.1).dPolicyChosen;
    const g3 = tuning.dpoLoss(pair(30, 0, 0, 0), 0.1).dPolicyChosen; // margin 0.1 * 30 = 3
    expect(nums("tn-dpo-grad")).toEqual([r(g0, 4), r(g3, 4)]);
    const [rc, rr, loss] = derive("tn-derive-dpo");
    const d2 = tuning.dpoLoss(pair(-20, -21, -25, -23), 0.2);
    expect(rc).toBeCloseTo(d2.rewardChosen, 6);
    expect(rr).toBeCloseTo(d2.rewardRejected, 6);
    expect(loss).toBeCloseTo(d2.loss, 6);
    const opt = [1, 0.25].map((b) => tuning.klOptimalPolicy([0.5, 0.3, 0.2], [1, 0, 0], b).map((p) => r(p, 3)));
    expect(JSON.parse(predict("tn-kl-optimal"))).toEqual(opt);
    expect(JSON.parse(predict("tn-shaped"))).toEqual(tuning.shapedRewards(1, [-1, -2, -0.5], [-1.2, -2.5, -1], 0.1).map((v) => r(v, 3)));
    expect(JSON.parse(predict("tn-ppo-clip"))).toEqual([[1.5, 1], [0.5, 1], [0.5, -1]].map(([rho, a]) => r(tuning.ppoClip(rho, a).objective, 3)));
  });

  it("SFT answers agree with forgetting and kdLoss", () => {
    expect(nums("tn-forgetting")).toEqual([r(tuning.forgetting(0.71, 0.58), 2), r(tuning.forgetting(0.71, 0.68), 2)]);
    // At T = 1 the KD loss is KL(p_t || p_s); the distillation lesson prints it natively.
    const kd = TUNING_LESSONS.flatMap((l) => l.sections).find((s) => s.heading.startsWith("Distillation"))!;
    const lines = kd.output!.split("\n");
    for (const [i, T] of [1, 2, 4, 8].entries()) {
      const m = /T\^2 KL ([\d.]+)/.exec(lines[i])!;
      expect(Number(m[1])).toBeCloseTo(tuning.kdLoss([4, 1, 0], [1, 2, 0], T).loss, 4);
    }
  });

  it("decision-guide scenario cards match adaptationAdvice", () => {
    const label: Record<string, string> = {
      prompt: "Prompt and an eval set only; collect more examples before any tuning",
      "prompt+rag": "Prompt + retrieval (RAG)",
      "prompt+finetune": "Prompt + fine-tune (LoRA first)",
      "prompt+rag+finetune": "Prompt + retrieval + fine-tune",
      pretrain: "Pretrain or continue pretraining",
    };
    const none = { needsNewKnowledge: false, knowledgeChangesOften: false, needsCitations: false, needsBehaviourChange: false, labelledExamples: 0, promptBudgetTight: false, noUsableBaseModel: false, promptMeetsBar: false };
    const scenarios: Record<string, typeof none> = {
      "tn-decide-docs": { ...none, needsNewKnowledge: true, knowledgeChangesOften: true, needsCitations: true, promptMeetsBar: true },
      "tn-decide-format": { ...none, needsBehaviourChange: true, labelledExamples: 2000 },
      "tn-decide-few": { ...none, needsBehaviourChange: true, labelledExamples: 40 },
      "tn-decide-both": { ...none, needsNewKnowledge: true, needsBehaviourChange: true, labelledExamples: 600 },
    };
    for (const [id, s] of Object.entries(scenarios)) expect(predict(id), id).toBe(label[tuning.adaptationAdvice(s).stack.join("+")]);
  });

  it("the generated JSON is not stale and mcq answers are spread over all four slots", () => {
    const res = spawnSync("node", ["scripts/gen-tuning.mjs", "--check"], { encoding: "utf8" });
    expect(res.stderr).toBe("");
    expect(res.status).toBe(0);
    const idx = TUNING_DECK.cards.filter((c) => c.kind === "mcq").map((c) => (c as unknown as { answer: number }).answer);
    expect(new Set(idx).size).toBe(4);
  }, 60_000);
});

describe("adaptation-alignment Readiness skill", () => {
  const skill = SKILLS.find((s) => s.id === "adaptation-alignment")!;
  it("cites the tuning deck and both Tuning Terraces Labs, all of which exist", () => {
    const labIds = new Set(LABS.map((l) => l.id));
    const labs = skill.evidence.filter((e) => e.kind === "lab").map((e) => (e as { id: string }).id);
    expect(labs).toEqual(["forge-lora", "forge-dpo"]);
    for (const id of labs) expect(labIds.has(id)).toBe(true);
    expect(skill.evidence.some((e) => e.kind === "deck" && e.id === "tuning")).toBe(true);
  });
  it("is weighed in the applied-AI system design round", () => {
    const round = LOOPS.find((l) => l.id === "applied-ai")!.rounds.find((x) => x.id === "design")!;
    expect(round.skills.some((s) => s.skill === "adaptation-alignment")).toBe(true);
  });
  it("scores Lab passes, then the Tuning Terraces guardian clear, with every evidence item available", () => {
    const labIds = new Set(LABS.map((l) => l.id));
    const labs = Object.fromEntries(["forge-lora", "forge-dpo"].map((id) => [id, { passed: true, assisted: false }]));
    const input = { labIds, labs, decks: { tuning: TUNING_DECK.cards.map((c) => c.id) }, srs: {}, cleared: [] as string[], journalRuns: 0, now: 0 };
    const res = scoreSkill(skill, input);
    expect(res.score).toBeCloseTo(2 / 4, 6);
    expect(res.coverage).toBeCloseTo(1, 6);
    expect(scoreSkill(skill, { ...input, cleared: ["guardian:tuning-terraces"] }).score).toBeCloseTo(3 / 4, 6);
  });
});
