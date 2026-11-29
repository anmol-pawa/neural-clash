import { describe, expect, it } from "vitest";
import { rng } from "../lib/cards/rng";
import { loreText } from "../lib/datasets/lore";
import { bpe } from "../lib/solvers";

/**
 * Brute-force BPE written independently of the solver: words as arrays of strings, pairs counted from scratch by
 * scanning the raw piece list (no piece-count dictionary), ties broken by the same rule. Used to cross-check merges.
 */
function bruteMerges(text: string, numMerges: number): [string, string][] {
  let words = (text.match(/ ?[a-z]+|[^a-z]/g) ?? []).map((w) => [...w]);
  const merges: [string, string][] = [];
  for (let m = 0; m < numMerges; m++) {
    const counts: Record<string, number> = {};
    for (const w of words) for (let i = 0; i + 1 < w.length; i++) counts[JSON.stringify([w[i], w[i + 1]])] = (counts[JSON.stringify([w[i], w[i + 1]])] ?? 0) + 1;
    const ranked = Object.entries(counts)
      .map(([k, c]) => [JSON.parse(k) as [string, string], c] as const)
      .sort((x, y) => y[1] - x[1] || (x[0][0] < y[0][0] ? -1 : x[0][0] > y[0][0] ? 1 : x[0][1] < y[0][1] ? -1 : x[0][1] > y[0][1] ? 1 : 0));
    if (ranked.length === 0 || ranked[0][1] < 2) break;
    const [a, b] = ranked[0][0];
    merges.push([a, b]);
    words = words.map((w) => {
      const out: string[] = [];
      for (let i = 0; i < w.length; i++) {
        if (i + 1 < w.length && w[i] === a && w[i + 1] === b) {
          out.push(a + b);
          i++;
        } else out.push(w[i]);
      }
      return out;
    });
  }
  return merges;
}

const named = (model: bpe.BpeModel) => model.merges.map(([a, b]) => [model.vocab[a], model.vocab[b]]);

function randomText(r: () => number, n: number): string {
  const letters = "abcd";
  let s = "";
  for (let i = 0; i < n; i++) {
    const u = r();
    s += u < 0.15 ? " " : u < 0.2 ? "." : letters[Math.floor(r() * letters.length)];
  }
  return s;
}

describe("pre-tokenisation", () => {
  it("covers the text and keeps spaces attached to the following word", () => {
    const t = "the fox ran.  a newt\nsang, then  slept.";
    const pieces = bpe.pretokenize(t);
    expect(pieces.join("")).toBe(t);
    expect(pieces.slice(0, 4)).toEqual(["the", " fox", " ran", "."]);
    expect(pieces).toContain("\n");
    expect(pieces.filter((p) => p === " ").length).toBe(2); // the first space of each double space stands alone
  });
});

describe("training", () => {
  it("first merge is the most frequent pair, counted with piece multiplicity", () => {
    // "ab" occurs 3 times, "ba" twice, everything else once.
    const m = bpe.trainBpe("ab ab abc ba ba", { numMerges: 1 });
    expect(named(m)).toEqual([["a", "b"]]);
    expect(m.vocab.slice(0, m.vocab.length - 1)).toEqual([" ", "a", "b", "c"]);
  });
  it("breaks count ties by left token, then right token, in code-point order", () => {
    // Periods are pieces of their own, so only the in-word pairs count: each occurs twice.
    expect(named(bpe.trainBpe("cd.ab.cd.ab", { numMerges: 1 }))).toEqual([["a", "b"]]); // left token decides
    expect(named(bpe.trainBpe("ac.ab.ac.ab", { numMerges: 1 }))).toEqual([["a", "b"]]); // then the right token
    // With spaces: " " sorts before every letter, so (" ", "y") beats (x, y) and (y, z) at the same count.
    expect(named(bpe.trainBpe("xy yz xy yz", { numMerges: 1 }))).toEqual([[" ", "y"]]);
  });
  it("merges non-overlapping occurrences left to right", () => {
    expect(bpe.applyMerge([0, 0, 0], 0, 0, 9)).toEqual([9, 0]);
    expect(bpe.applyMerge([0, 0, 0, 0], 0, 0, 9)).toEqual([9, 9]);
    expect(bpe.applyMerge([1, 0, 0, 1], 0, 1, 9)).toEqual([1, 0, 9]);
  });
  it("stops when the best pair is rarer than minFrequency", () => {
    const m = bpe.trainBpe("abc", { numMerges: 10 });
    expect(m.merges).toEqual([]);
    expect(bpe.trainBpe("abc", { numMerges: 10, minFrequency: 1 }).merges.length).toBe(2);
  });
  it("never merges across a piece boundary", () => {
    const m = bpe.trainBpe(loreText("train").slice(0, 8000), { numMerges: 200 });
    for (const tok of m.vocab) {
      expect(tok.slice(1)).not.toMatch(/[^a-z]/); // only a leading space may be a non-letter
      if (tok.length > 1) expect(tok).toMatch(/^ ?[a-z]+$/);
    }
  });
  it("matches an independent brute-force BPE on random corpora", () => {
    const r = rng(14);
    for (let trial = 0; trial < 40; trial++) {
      const text = randomText(r, 20 + Math.floor(r() * 200));
      const k = Math.floor(r() * 25);
      expect(named(bpe.trainBpe(text, { numMerges: k }))).toEqual(bruteMerges(text, k));
    }
  });
  it("is deterministic and vocabulary grows by one per merge", () => {
    const t = loreText("train").slice(0, 5000);
    const a = bpe.trainBpe(t, { numMerges: 50 });
    expect(bpe.trainBpe(t, { numMerges: 50 })).toEqual(a);
    expect(a.vocab.length).toBe(new Set(t).size + a.merges.length);
    expect(new Set(a.vocab).size).toBe(a.vocab.length);
  });
  it("rejects bad options", () => {
    expect(() => bpe.trainBpe("ab", { numMerges: -1 })).toThrow();
    expect(() => bpe.trainBpe("ab", { numMerges: 1.5 })).toThrow();
    expect(() => bpe.trainBpe("ab", { numMerges: 1, minFrequency: 0 })).toThrow();
  });
});

describe("encode and decode", () => {
  const train = loreText("train");
  const model = bpe.trainBpe(train, { numMerges: 120 });

  it("round-trips unseen validation text exactly", () => {
    const val = loreText("val");
    expect(bpe.decode(model, bpe.encode(model, val))).toBe(val);
  });
  it("encoding the training text reproduces the segmentation training ended with", () => {
    // Replay merges in training order on each piece; lowest-rank-first encoding must agree.
    const base = model.vocab.length - model.merges.length;
    const index = new Map(model.vocab.slice(0, base).map((c, i) => [c, i]));
    const sample = train.slice(0, 3000);
    const replay = bpe.pretokenize(sample).flatMap((p) => {
      let t = [...p].map((c) => index.get(c)!);
      model.merges.forEach(([a, b], r) => (t = bpe.applyMerge(t, a, b, base + r)));
      return t;
    });
    expect(bpe.encode(model, sample)).toEqual(replay);
  });
  it("more merges never mean more tokens", () => {
    const val = loreText("val");
    let prev = Infinity;
    for (const k of [0, 10, 40, 120, 300]) {
      const n = bpe.encode(bpe.trainBpe(train, { numMerges: k }), val).length;
      expect(n).toBeLessThanOrEqual(prev);
      prev = n;
    }
    expect(bpe.encode(bpe.trainBpe(train, { numMerges: 0 }), val).length).toBe(val.length);
  });
  it("compresses the corpus and reports chars per token", () => {
    const val = loreText("val");
    expect(bpe.charsPerToken(bpe.trainBpe(train, { numMerges: 0 }), val)).toBe(1);
    expect(bpe.charsPerToken(model, val)).toBeGreaterThan(1.5);
  });
  it("throws on characters outside the base vocabulary and bad ids", () => {
    expect(() => bpe.encode(model, "Hello")).toThrow(/base vocabulary/);
    expect(() => bpe.decode(model, [model.vocab.length])).toThrow(/out of range/);
  });
});

describe("token cost", () => {
  it("prices input and output tokens separately per million", () => {
    expect(bpe.tokenCost(1_000_000, 0, 3, 15)).toBeCloseTo(3, 12);
    expect(bpe.tokenCost(2000, 500, 3, 15)).toBeCloseTo((2000 * 3 + 500 * 15) / 1e6, 15);
    expect(bpe.tokenCost(0, 0, 3, 15)).toBe(0);
    expect(() => bpe.tokenCost(-1, 0, 1, 1)).toThrow();
  });
});
