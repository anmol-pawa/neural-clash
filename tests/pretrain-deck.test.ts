import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { PRETRAIN_DECK } from "../lib/cards/samples";
import { LABS } from "../lib/labs/catalog";
import { PRETRAIN_LESSONS } from "../lib/lessons/lessons";
import { SKILLS, scoreSkill } from "../lib/readiness/readiness";
import { pretrain } from "../lib/solvers";

type Card = { id: string; kind: string; topic: string; choices?: string[]; answer?: number | number[]; answers?: number[] };
const byId = (id: string) => PRETRAIN_DECK.cards.find((c) => c.id === id) as unknown as Card;
const predict = (id: string) => { const c = byId(id); return c.choices![c.answer as number]; };
const nums = (id: string) => predict(id).replace(/[[\],]/g, " ").trim().split(/\s+/).map(Number);
const derive = (id: string) => byId(id).answers!;
const r = (v: number, p: number) => Math.round(v * 10 ** p) / 10 ** p;

describe("Pretrain Peaks deck", () => {
  it("has enough cards over six topics, with unique ids", () => {
    expect(PRETRAIN_DECK.cards.length).toBeGreaterThanOrEqual(30);
    expect(new Set(PRETRAIN_DECK.cards.map((c) => c.id)).size).toBe(PRETRAIN_DECK.cards.length);
    expect(new Set(PRETRAIN_DECK.cards.map((c) => c.topic))).toEqual(new Set(["pt-data", "pt-scaling", "pt-compute", "pt-precision", "pt-parallel", "pt-moe"]));
  });

  it("compute and cost answers agree with the pretrain solvers", () => {
    expect(predict("pt-flops-6nd")).toBe(pretrain.trainingFlops6ND(7e9, 1.4e12).toPrecision(3));
    const hours = pretrain.gpuHours(5.88e22, { peakFlops: 1e15, mfu: 0.4 });
    expect(Number(predict("pt-gpu-hours"))).toBe(Math.round(hours));
    expect(Number(predict("pt-wallclock"))).toBe(r(pretrain.wallClockDays(40833, 256), 2));
    expect(Number(predict("pt-mfu"))).toBe(r(pretrain.measuredMfu(6e5, 7e9, 64, 1e15), 3));
    const [f, h, cost] = derive("pt-derive-budget");
    const flops = pretrain.trainingFlops6ND(1e9, 20e9);
    expect(f).toBeCloseTo(flops / 1e18, 6);
    const hh = pretrain.gpuHours(flops, { peakFlops: 1e15, mfu: 0.4 });
    expect(h).toBeCloseTo(hh, 5);
    expect(cost).toBeCloseTo(pretrain.trainingCost(hh, 2), 5);
  });

  it("scaling-law answers agree with parametricLoss, computeOptimal and ratioRule", () => {
    const [n, d] = nums("pt-ratio-rule");
    const rr = pretrain.ratioRule(5.88e23);
    expect(n).toBe(r(rr.params / 1e9, 1));
    expect(d).toBe(r(rr.tokens / 1e12, 2));
    const [a, b] = nums("pt-loss-compare");
    expect(a).toBe(r(pretrain.parametricLoss(70e9, 1.4e12, pretrain.HOFFMANN_2022), 3));
    expect(b).toBe(r(pretrain.parametricLoss(280e9, 300e9, pretrain.HOFFMANN_2022), 3));
    expect(a).toBeLessThan(b);
    const opt = pretrain.computeOptimal(5.88e23, pretrain.HOFFMANN_2022);
    expect(nums("pt-compute-optimal")).toEqual([Math.round(opt.params / 1e9), Math.round(opt.tokens / opt.params)]);
    const [pn, pd] = derive("pt-derive-ratio");
    const r2 = pretrain.ratioRule(1.2e21);
    expect(pn).toBeCloseTo(r2.params / 1e9, 5);
    expect(pd).toBeCloseTo(r2.tokens / 1e9, 4);
  });

  it("number-format answers agree with roundToFormat and the format constants", () => {
    expect(predict("pt-fp16-range")).toBe(`inf ${pretrain.maxFinite(pretrain.FP16).toFixed(1)}`);
    expect(pretrain.roundToFormat(70000, pretrain.FP16)).toBe(Infinity);
    expect(pretrain.roundToFormat(1e-8, pretrain.FP16)).toBe(0);
    expect(predict("pt-fp16-underflow").startsWith("0.0 ")).toBe(true);
    expect(pretrain.roundToFormat(1e-8 * 1024, pretrain.FP16) / 1024).toBeCloseTo(1e-8, 10);
    // The fp16 accumulator stalls where adding 0.01 rounds back to the same value.
    let acc = 0;
    const step = pretrain.roundToFormat(0.01, pretrain.FP16);
    for (let i = 0; i < 10000; i++) acc = pretrain.roundToFormat(acc + step, pretrain.FP16);
    expect(predict("pt-fp16-accum")).toBe(acc.toFixed(1));
    // The bf16 lesson's numpy bit trick matches the TS solver.
    const bf = PRETRAIN_LESSONS.flatMap((l) => l.sections).find((s) => s.heading.startsWith("bf16"))!;
    const got = JSON.parse(bf.output!) as number[];
    expect(got).toEqual([70000, 1e-8, 1 + 2 ** -9, 1 + 3 * 2 ** -9].map((x) => pretrain.roundToFormat(Math.fround(x), pretrain.BF16)));
  });

  it("memory and parallelism answers agree with ZeRO, pipeline, all-reduce and checkpoint solvers", () => {
    expect(Number(predict("pt-adam-bytes"))).toBe(pretrain.zeroBytesPerGpu(7e9, 1, 0) / 1e9);
    expect(nums("pt-zero-stages")).toEqual(([1, 2, 3] as const).map((s) => r(pretrain.zeroBytesPerGpu(7e9, 8, s) / 1e9, 2)));
    expect(derive("pt-derive-zero")).toEqual([pretrain.zeroBytesPerGpu(13e9, 16, 0) / 1e9, pretrain.zeroBytesPerGpu(13e9, 16, 3) / 1e9]);
    expect(nums("pt-bubble")).toEqual([r(pretrain.pipelineBubble(4, 4), 3), r(pretrain.pipelineBubble(4, 32), 3)]);
    expect(Number(predict("pt-allreduce"))).toBe(pretrain.ringAllReduceBytes(14, 8));
    expect(Number(predict("pt-checkpoint"))).toBe(pretrain.bestCheckpointSegments(32).memory);
  });

  it("MoE answers agree with moeParams, expertCapacity, droppedTokens and switchBalanceLoss", () => {
    const p = pretrain.moeParams({ experts: 8, topK: 2, expertParams: 5.6e9, denseParams: 1.3e9 });
    expect(nums("pt-moe-params")).toEqual([r(p.total / 1e9, 1), r(p.active / 1e9, 1)]);
    const cap = pretrain.expertCapacity(1024, 8, 1.25, 2);
    expect(nums("pt-moe-capacity")).toEqual([cap, pretrain.droppedTokens([400, 300, 250, 330, 200, 280, 140, 148], cap)]);
    expect(Number(predict("pt-balance-loss"))).toBe(r(pretrain.switchBalanceLoss([1, 0, 0, 0], [0.97, 0.01, 0.01, 0.01]), 3));
  });

  it("data answers agree with shingles, jaccard, lshCandidateProb, mixtureWeights and epochsPerSource", () => {
    const a = pretrain.shingles("the cat sat on the mat", 3);
    const b = pretrain.shingles("the cat sat on a mat", 3);
    expect(nums("pt-jaccard")).toEqual([a.size, b.size, r(pretrain.jaccard(a, b), 3)]);
    expect(nums("pt-lsh-curve")).toEqual([r(pretrain.lshCandidateProb(0.8, 16, 4), 4), r(pretrain.lshCandidateProb(0.3, 16, 4), 4)]);
    expect(nums("pt-mixture")).toEqual(pretrain.mixtureWeights([1000, 100, 10], 0.5).map((w) => r(w, 3)));
    expect(nums("pt-epochs")).toEqual(pretrain.epochsPerSource([1e12, 1e10], [0.9, 0.1], 1e12).map((e) => r(e, 10)));
  });

  it("the generated JSON is not stale and mcq answers are spread over all four slots", () => {
    const res = spawnSync("node", ["scripts/gen-pretrain.mjs", "--check"], { encoding: "utf8" });
    expect(res.stderr).toBe("");
    expect(res.status).toBe(0);
    const idx = PRETRAIN_DECK.cards.filter((c) => c.kind === "mcq").map((c) => (c as unknown as { answer: number }).answer);
    expect(new Set(idx).size).toBe(4);
  }, 60_000);
});

describe("pretraining-scale Readiness skill", () => {
  const skill = SKILLS.find((s) => s.id === "pretraining-scale")!;
  it("cites the pretrain deck and both Pretrain Peaks Labs, all of which exist", () => {
    const labIds = new Set(LABS.map((l) => l.id));
    const labs = skill.evidence.filter((e) => e.kind === "lab").map((e) => (e as { id: string }).id);
    expect(labs).toEqual(["forge-moe", "forge-data-pipeline"]);
    for (const id of labs) expect(labIds.has(id)).toBe(true);
    expect(skill.evidence.some((e) => e.kind === "deck" && e.id === "pretrain")).toBe(true);
  });
  it("scores Lab passes, then the Pretrain Peaks guardian clear, with every evidence item available", () => {
    const labIds = new Set(LABS.map((l) => l.id));
    const labs = Object.fromEntries(["forge-moe", "forge-data-pipeline"].map((id) => [id, { passed: true, assisted: false }]));
    const input = { labIds, labs, decks: { pretrain: PRETRAIN_DECK.cards.map((c) => c.id) }, srs: {}, cleared: [] as string[], journalRuns: 0, now: 0 };
    const res = scoreSkill(skill, input);
    expect(res.score).toBeCloseTo(2 / 4, 6);
    expect(res.coverage).toBeCloseTo(1, 6);
    expect(scoreSkill(skill, { ...input, cleared: ["guardian:pretrain-peaks"] }).score).toBeCloseTo(3 / 4, 6);
  });
});
