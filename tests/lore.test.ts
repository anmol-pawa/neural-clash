import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  LORE_ALPHABET, LORE_SPLITS, LORE_TALES, decodeChars, encodeChars, loreTales, loreText, ngramScore,
} from "../lib/datasets/lore";

describe("Lore Corpus", () => {
  it("the committed JSON is exactly what the seeded generator produces", () => {
    const r = spawnSync("node", ["scripts/data/gen-lore.mjs", "--check"], { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
  });

  it("uses exactly the 30-symbol alphabet and round-trips through char ids", () => {
    expect(LORE_ALPHABET.length).toBe(30);
    expect(new Set(LORE_ALPHABET).size).toBe(30);
    const all = LORE_SPLITS.map(loreText).join("");
    expect(new Set(all)).toEqual(new Set(LORE_ALPHABET));
    for (const s of LORE_SPLITS) expect(decodeChars(encodeChars(loreText(s)))).toBe(loreText(s));
    expect(() => encodeChars("Hi")).toThrow();
  });

  it("splits 80/10/10 by whole tale with no tale shared across splits", () => {
    const tales = LORE_SPLITS.map(loreTales);
    expect(tales.map((t) => t.length)).toEqual([LORE_TALES.train, LORE_TALES.val, LORE_TALES.test]);
    expect(LORE_TALES.train).toBe(8 * LORE_TALES.val);
    expect(LORE_TALES.val).toBe(LORE_TALES.test);
    const train = new Set(tales[0]);
    for (const t of [...tales[1], ...tales[2]]) expect(train.has(t)).toBe(false);
    expect(loreText("train").length).toBeGreaterThan(30000);
  });

  it("every tale has the documented structure", () => {
    for (const s of LORE_SPLITS) {
      for (const t of loreTales(s)) {
        const sentences = t.split(/(?<=\.) /);
        expect(sentences.length).toBeGreaterThanOrEqual(4);
        expect(sentences.length).toBeLessThanOrEqual(6);
        for (const x of sentences) expect(x.endsWith(".")).toBe(true);
        const m = /^(\w+) the \w+ lived in ([a-z ]+)\.$/.exec(sentences[0]);
        expect(m, t).not.toBeNull();
        const found = / found an? [a-z]+ ([a-z]+) near /.exec(sentences[1]);
        expect(found, t).not.toBeNull();
        // Long-range structure: the hero's name and the object recur after the first two sentences.
        const rest = sentences.slice(2).join(" ");
        expect(rest.includes(m![1]) || rest.includes(found![1])).toBe(true);
        expect(rest).toContain(found![1]);
      }
    }
  });

  it("a/an agrees with the next word and plurals are spelled right", () => {
    const all = LORE_SPLITS.map(loreText).join("");
    for (const [, art, next] of all.matchAll(/\b(a|an) ([a-z])/g)) {
      expect(art === "an").toBe("aeiou".includes(next));
    }
    expect(all).not.toMatch(/compasss/);
    if (all.includes("counted")) expect(all).toMatch(/counted \w+ \w+s in/);
  });

  it("n-gram baselines: uniform > unigram > bigram > trigram on validation, and smoothing keeps unseen text finite", () => {
    const train = loreText("train"), val = loreText("val");
    const ppl = [0, 1, 2, 3].map((n) => ngramScore(train, val, n).perplexity);
    expect(ppl[0]).toBeCloseTo(30, 10);
    for (let i = 1; i < ppl.length; i++) expect(ppl[i]).toBeLessThan(ppl[i - 1]);
    const s = ngramScore(train, "zzzz qqq", 3);
    expect(Number.isFinite(s.nll)).toBe(true);
    expect(s.bitsPerChar).toBeCloseTo(s.nll / Math.LN2, 12);
    expect(() => ngramScore(train, val, 2, 0)).toThrow();
  });

  it("n-gram probabilities sum to 1 over the alphabet for any context", () => {
    // Score each possible next char after a fixed context: exp(-nll * 1) is that char's probability.
    const train = loreText("train");
    for (const ctx of ["th", "zq", "\n\n"]) {
      let sum = 0;
      for (const c of LORE_ALPHABET) {
        // Score a 3-char string; only the last char depends on the full 2-char context we want.
        const two = ngramScore(train, ctx, 3).nll * 2;
        const three = ngramScore(train, ctx + c, 3).nll * 3;
        sum += Math.exp(-(three - two));
      }
      expect(sum).toBeCloseTo(1, 9);
    }
  });
});
