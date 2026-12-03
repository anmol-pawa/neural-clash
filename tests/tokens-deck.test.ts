import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { TOKENS_DECK } from "../lib/cards/samples";
import { LABS } from "../lib/labs/catalog";
import { SKILLS, scoreSkill } from "../lib/readiness/readiness";
import { bpe, decoding, kvcache } from "../lib/solvers";

type Card = { id: string; kind: string; topic: string; choices?: string[]; answer?: number | number[]; answers?: number[] };
const byId = (id: string) => TOKENS_DECK.cards.find((c) => c.id === id) as unknown as Card;
const predict = (id: string) => { const c = byId(id); return c.choices![c.answer as number]; };
const derive = (id: string) => byId(id).answers!;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

describe("Token Tundra deck", () => {
  it("has enough cards over six topics, with unique ids", () => {
    expect(TOKENS_DECK.cards.length).toBeGreaterThanOrEqual(30);
    expect(new Set(TOKENS_DECK.cards.map((c) => c.id)).size).toBe(TOKENS_DECK.cards.length);
    expect(new Set(TOKENS_DECK.cards.map((c) => c.topic)).size).toBe(6);
  });

  it("the BPE cards agree with lib/solvers/bpe (same tie rule, non-overlapping merges)", () => {
    const model = bpe.trainBpe("low low lower lowest", { numMerges: 1 });
    const [a, b] = model.merges[0];
    expect(predict("tok-first-merge").startsWith(`('${model.vocab[a]}', '${model.vocab[b]}')`)).toBe(true);
    const aa = bpe.trainBpe("aa aa", { numMerges: 0 });
    const ia = aa.vocab.indexOf("a");
    expect(bpe.applyMerge([ia, ia, ia, ia], ia, ia, 99)).toEqual([99, 99]);
    expect(bpe.applyMerge([ia, ia, ia], ia, ia, 99)).toEqual([99, ia]);
    expect(predict("tok-merge-overlap")).toBe("['aa', 'aa'] ['aa', 'a']");
  });

  it("perplexity, cost and decoding answers agree with lib/solvers/decoding and bpe.tokenCost", () => {
    expect(Number(predict("lm-ppl-uniform"))).toBeCloseTo(decoding.perplexity(Array(5).fill(Math.log(1 / 30))), 6);
    expect(Number(predict("lm-ppl-mixed"))).toBe(r3(decoding.perplexity([0.5, 0.25, 0.125, 0.5].map(Math.log))));
    const [nll, ppl] = derive("lm-derive-ppl");
    const lp = [0.5, 0.25, 0.8, 0.1].map(Math.log);
    expect(ppl).toBeCloseTo(decoding.perplexity(lp), 5);
    expect(nll).toBeCloseTo(Math.log(decoding.perplexity(lp)), 5);
    expect(Number(predict("lm-bpc"))).toBe(r3(decoding.bitsPerChar([-34.66], 50)));
    expect(Number(predict("tok-cost-call"))).toBeCloseTo(bpe.tokenCost(12000, 800, 3, 15), 10);
    const [per, day] = derive("tok-derive-cost");
    expect(per).toBeCloseTo(bpe.tokenCost(1500, 300, 2.5, 10), 10);
    expect(day).toBeCloseTo(per * 10000, 6);
    const probs = [0.5, 0.3, 0.15, 0.05];
    expect(JSON.parse(predict("lm-top-k"))).toEqual(decoding.topK(probs, 2).map(r3));
    expect(JSON.parse(predict("lm-top-p"))).toEqual(decoding.topP(probs, 0.85).map(r3));
    const [t1, t05] = predict("lm-temperature").split("] [").map((s, i) => JSON.parse(i === 0 ? `${s}]` : `[${s}`));
    expect(t1).toEqual(decoding.temperatureProbs([2, 1, 0], 1).map(r3));
    expect(t05).toEqual(decoding.temperatureProbs([2, 1, 0], 0.5).map(r3));
    expect(JSON.parse(predict("lm-rep-penalty"))).toEqual(decoding.repetitionPenalty([2, -1, 0.5], [0, 1], 2));
  });

  it("KV cache answers agree with lib/solvers/kvcache", () => {
    expect(Number(predict("lm-kv-bytes"))).toBe(kvcache.kvCacheBytes({ layers: 24, kvHeads: 8, headDim: 128, seqLen: 4096 }) / 2 ** 20);
    const [gib, batch] = derive("lm-derive-kv-batch");
    const one = kvcache.kvCacheBytes({ layers: 32, kvHeads: 8, headDim: 128, seqLen: 8192 });
    expect(gib).toBe(one / 2 ** 30);
    expect(batch).toBe(Math.floor((20 * 2 ** 30) / one));
  });

  it("the generated JSON is not stale and mcq answers are spread over all four slots", () => {
    const r = spawnSync("node", ["scripts/gen-tokens.mjs", "--check"], { encoding: "utf8" });
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
    const idx = TOKENS_DECK.cards.filter((c) => c.kind === "mcq").map((c) => (c as unknown as { answer: number }).answer);
    expect(new Set(idx).size).toBe(4);
  }, 60_000);
});

describe("tokenization-lm Readiness skill", () => {
  const skill = SKILLS.find((s) => s.id === "tokenization-lm")!;
  it("cites the tokens deck and the four Token Tundra Labs, all of which exist", () => {
    const labIds = new Set(LABS.map((l) => l.id));
    const labs = skill.evidence.filter((e) => e.kind === "lab").map((e) => (e as { id: string }).id);
    expect(labs).toEqual(["forge-bpe", "forge-sampling", "forge-kv-cache", "forge-tiny-lm"]);
    for (const id of labs) expect(labIds.has(id)).toBe(true);
    expect(skill.evidence.some((e) => e.kind === "deck" && e.id === "tokens")).toBe(true);
  });
  it("scores Lab passes, then the Token Tundra guardian clear, with every evidence item available", () => {
    const labIds = new Set(LABS.map((l) => l.id));
    const labs = Object.fromEntries(["forge-bpe", "forge-sampling", "forge-kv-cache", "forge-tiny-lm"].map((id) => [id, { passed: true, assisted: false }]));
    const input = { labIds, labs, decks: { tokens: TOKENS_DECK.cards.map((c) => c.id) }, srs: {}, cleared: [] as string[], journalRuns: 0, now: 0 };
    const r = scoreSkill(skill, input);
    expect(r.score).toBeCloseTo(4 / 6, 6);
    expect(r.coverage).toBeCloseTo(1, 6);
    expect(scoreSkill(skill, { ...input, cleared: ["guardian:token-tundra"] }).score).toBeCloseTo(5 / 6, 6);
  });
});
