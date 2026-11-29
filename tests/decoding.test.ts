import { describe, expect, it } from "vitest";
import { rng } from "../lib/cards/rng";
import { LORE_ALPHABET, encodeChars, loreText, ngramScore } from "../lib/datasets/lore";
import { decoding } from "../lib/solvers";

const L = Math.log;
const close = (a: readonly number[], b: readonly number[], digits = 12) => {
  expect(a.length).toBe(b.length);
  a.forEach((v, i) => expect(v).toBeCloseTo(b[i], digits));
};

/** A model given as a table from the prefix (joined by ",") to next-token probabilities; missing prefixes are uniform. */
function tableModel(table: Record<string, number[]>, vocab: number): decoding.NextLogits {
  return (prefix) => (table[prefix.join(",")] ?? new Array(vocab).fill(1 / vocab)).map((p) => L(p));
}

/** A seeded model whose logits depend on the whole prefix (for greedy/beam/exhaustive cross-checks). */
function hashModel(seed: number, vocab: number): decoding.NextLogits {
  return (prefix) => {
    const r = rng(prefix.reduce((h, t) => (h * 31 + t + 7) >>> 0, seed));
    return Array.from({ length: vocab }, () => 3 * r());
  };
}

describe("filters", () => {
  const p = [0.1, 0.4, 0.2, 0.3];
  it("argmax ties go to the lower id", () => {
    expect(decoding.argmax([1, 3, 3, 2])).toBe(1);
  });
  it("temperature: T = 1 is softmax, small T sharpens, large T flattens", () => {
    const z = [1, 2, 0.5];
    close(decoding.temperatureProbs(z, 1), decoding.logSoftmax(z).map(Math.exp));
    expect(decoding.temperatureProbs(z, 0.01)[1]).toBeCloseTo(1, 6);
    decoding.temperatureProbs(z, 1e6).forEach((q) => expect(q).toBeCloseTo(1 / 3, 5));
    expect(() => decoding.temperatureProbs(z, 0)).toThrow();
    // Stable for huge logits.
    expect(decoding.temperatureProbs([1000, 999], 1)[0]).toBeCloseTo(1 / (1 + Math.exp(-1)), 12);
  });
  it("top-k keeps the k most likely and renormalises; ties to the lower id", () => {
    close(decoding.topK(p, 2), [0, 0.4 / 0.7, 0, 0.3 / 0.7]);
    close(decoding.topK([0.25, 0.25, 0.25, 0.25], 2), [0.5, 0.5, 0, 0]);
    close(decoding.topK(p, 10), p);
    expect(() => decoding.topK(p, 0)).toThrow();
  });
  it("top-p keeps the smallest nucleus that reaches p, including the crossing id", () => {
    close(decoding.topP(p, 0.5), [0, 0.4 / 0.7, 0, 0.3 / 0.7]);
    close(decoding.topP(p, 0.4), [0, 1, 0, 0]); // exactly reaching p is enough
    close(decoding.topP(p, 0.95), p);
    close(decoding.topP([0.5, 0.5, 0], 1), [0.5, 0.5, 0]);
    expect(() => decoding.topP(p, 0)).toThrow();
    expect(() => decoding.topP(p, 1.2)).toThrow();
  });
  it("repetition penalty always lowers seen ids, once each", () => {
    close(decoding.repetitionPenalty([2, -2, 1], [0, 1, 0], 2), [1, -4, 1]);
    close(decoding.repetitionPenalty([2, -2, 1], [0, 1], 1), [2, -2, 1]);
  });
  it("frequency and presence penalties are additive and count repeats", () => {
    close(decoding.frequencyPresencePenalty([2, -2, 1], [0, 0, 1], 0.5, 1), [0, -3.5, 1]);
  });
  it("applies penalty, temperature, top-k, top-p in that order", () => {
    const z = [3, 2, 1, 0];
    const manual = decoding.topP(decoding.topK(decoding.temperatureProbs(decoding.repetitionPenalty(z, [0], 1.5), 0.7), 3), 0.8);
    close(decoding.nextTokenProbs(z, [0], { repetitionPenalty: 1.5, temperature: 0.7, topK: 3, topP: 0.8 }), manual);
    close(decoding.nextTokenProbs(z, [], { temperature: 0 }), [1, 0, 0, 0]);
  });
});

describe("sampling", () => {
  it("inverse CDF never returns a zero-probability id", () => {
    const q = [0.2, 0, 0.8];
    expect(decoding.sampleIndex(q, 0)).toBe(0);
    expect(decoding.sampleIndex(q, 0.2)).toBe(2);
    expect(decoding.sampleIndex(q, 0.999999)).toBe(2);
    expect(decoding.sampleIndex([0.1, 0.2, 0.7 - 1e-15], 1 - 1e-16)).toBe(2); // rounding gap below 1
    expect(() => decoding.sampleIndex(q, 1)).toThrow();
    expect(() => decoding.sampleIndex([0, 0], 0.5)).toThrow();
  });
  it("empirical frequencies match the filtered distribution (seeded)", () => {
    const z = [L(0.5), L(0.3), L(0.15), L(0.05)];
    const target = decoding.nextTokenProbs(z, [], { topK: 3 });
    const r = rng(15);
    const counts = [0, 0, 0, 0];
    const n = 20000;
    for (let i = 0; i < n; i++) counts[decoding.sampleNext(z, [], r(), { topK: 3 })]++;
    expect(counts[3]).toBe(0);
    counts.forEach((c, i) => expect(Math.abs(c / n - target[i])).toBeLessThan(0.015));
  });
  it("generate: seeded runs repeat, eos stops, sampling needs a random source", () => {
    const model = hashModel(3, 5);
    const a = decoding.generate(model, [1], { maxNewTokens: 12, random: rng(9), temperature: 0.8 });
    expect(decoding.generate(model, [1], { maxNewTokens: 12, random: rng(9), temperature: 0.8 })).toEqual(a);
    expect(a.length).toBe(12);
    const eosModel = tableModel({ "": [0.0, 1.0] }, 2);
    expect(decoding.greedyDecode(eosModel, [], 10, 1)).toEqual([1]);
    expect(() => decoding.generate(model, [], { maxNewTokens: 1 })).toThrow(/random/);
  });
  it("a repetition penalty breaks a greedy loop", () => {
    const loop: decoding.NextLogits = () => [1, 0.6];
    expect(decoding.greedyDecode(loop, [], 4)).toEqual([0, 0, 0, 0]);
    const out = decoding.generate(loop, [], { maxNewTokens: 4, temperature: 0, repetitionPenalty: 2 });
    expect(out).toEqual([0, 1, 0, 0]); // after both are seen: 1/2 = 0.5 beats 0.6/2 = 0.3
  });
});

describe("beam search", () => {
  it("finds a sequence greedy misses", () => {
    const model = tableModel({ "": [0.6, 0.4], "0": [0.5, 0.5], "1": [0.9, 0.1] }, 2);
    expect(decoding.greedyDecode(model, [], 2)).toEqual([0, 0]); // probability 0.30
    const best = decoding.beamSearch(model, [], { beamWidth: 2, maxNewTokens: 2 })[0];
    expect(best.tokens).toEqual([1, 0]); // probability 0.36
    expect(best.logProb).toBeCloseTo(L(0.36), 12);
  });
  it("width 1 equals greedy", () => {
    for (let s = 0; s < 10; s++) {
      const m = hashModel(s, 4);
      expect(decoding.beamSearch(m, [2], { beamWidth: 1, maxNewTokens: 6 })[0].tokens).toEqual(decoding.greedyDecode(m, [2], 6));
    }
  });
  it("a beam as wide as the search space equals exhaustive search", () => {
    const V = 3;
    const T = 4;
    for (let s = 0; s < 5; s++) {
      const m = hashModel(100 + s, V);
      let best = { tokens: [] as number[], lp: -Infinity };
      for (let code = 0; code < V ** T; code++) {
        const seq = Array.from({ length: T }, (_, i) => Math.floor(code / V ** (T - 1 - i)) % V);
        const lp = decoding.tokenLogProbs(m, [0, ...seq], 1).reduce((a, b) => a + b, 0);
        if (lp > best.lp) best = { tokens: seq, lp };
      }
      const got = decoding.beamSearch(m, [0], { beamWidth: V ** (T - 1), maxNewTokens: T })[0];
      expect(got.tokens).toEqual(best.tokens);
      expect(got.logProb).toBeCloseTo(best.lp, 10);
      // A narrow beam can never beat it.
      expect(decoding.beamSearch(m, [0], { beamWidth: 2, maxNewTokens: T })[0].logProb).toBeLessThanOrEqual(best.lp + 1e-12);
    }
  });
  it("length normalisation changes which finished hypothesis wins", () => {
    const EOS = 1;
    const model = tableModel({ "": [0.5, 0.5], "0": [0.95, 0.05], "0,0": [0.01, 0.99] }, 2);
    const raw = decoding.beamSearch(model, [], { beamWidth: 2, maxNewTokens: 3, eos: EOS });
    expect(raw[0].tokens).toEqual([EOS]);
    expect(raw[0].finished).toBe(true);
    const norm = decoding.beamSearch(model, [], { beamWidth: 2, maxNewTokens: 3, eos: EOS, lengthPenalty: 1 });
    expect(norm[0].tokens).toEqual([0, 0, EOS]);
    expect(norm[0].logProb).toBeCloseTo(L(0.5 * 0.95 * 0.99), 12);
  });
});

describe("perplexity", () => {
  it("a uniform model has perplexity equal to the vocabulary size", () => {
    const m: decoding.NextLogits = () => new Array(7).fill(0);
    expect(decoding.perplexity(decoding.tokenLogProbs(m, [1, 2, 3, 4, 5]))).toBeCloseTo(7, 12);
    expect(() => decoding.perplexity([])).toThrow();
  });
  it("teacher-forced perplexity of a bigram model matches the Lore n-gram baseline", () => {
    const train = loreText("train");
    const val = loreText("val").slice(0, 1500);
    const V = LORE_ALPHABET.length;
    const k = 0.1;
    const ids = encodeChars("\n" + train);
    const counts = Array.from({ length: V }, () => new Float64Array(V));
    for (let i = 1; i < ids.length; i++) counts[ids[i - 1]][ids[i]] += 1;
    const model: decoding.NextLogits = (prefix) => {
      const row = counts[prefix[prefix.length - 1]];
      const sum = row.reduce((a, b) => a + b, 0);
      return Array.from(row, (c) => L((c + k) / (sum + k * V)));
    };
    const lps = decoding.tokenLogProbs(model, Array.from(encodeChars("\n" + val)), 1);
    const ref = ngramScore(train, val, 2, k);
    expect(decoding.perplexity(lps)).toBeCloseTo(ref.perplexity, 9);
    expect(decoding.bitsPerChar(lps, val.length)).toBeCloseTo(ref.bitsPerChar, 9);
  });
});
