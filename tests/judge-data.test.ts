import { describe, expect, it } from "vitest";
import { GOLDEN_QUESTIONS } from "@/lib/datasets/golden";
import {
  answerPairs, biasRows, countWords, FILLER, judgePairs, judgeQuestions, JUDGES, judgeScores, lengthRows, MAX_FILLER, P_CORRECT,
  P_QUOTE, P_SOURCE, PASS_SCORE, pickFirstProbability, RATER_SLIP, rubricScore, singleVerdicts, wrongValue,
  type Answer, type AnswerPair, type JudgeName, type JudgeProfile,
} from "@/lib/llmsim/judge";
import {
  agreementTable, cohenKappa, correctPassRate, fitBiases, judgeErrors, lengthBias, positionSwap, scoreLengthSlope,
} from "@/lib/solvers/judging";

const NAMES = Object.keys(JUDGES) as JudgeName[];
const PAIRS = answerPairs();
const BIG = answerPairs({ n: 20000, seed: 3 });
const answers = (pairs: readonly AnswerPair[]): Answer[] => pairs.flatMap((p) => [p.a, p.b]);
const mean = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0) / xs.length;
const kappa = (a: number[], b: number[]) => cohenKappa(agreementTable(a.map((x) => x - 1), b.map((x) => x - 1), 5)).kappa;

/** The reference analysis: every pairwise check, and the pointwise slope in points per 10 words. */
function analyse(pairs: readonly AnswerPair[], judge: JudgeProfile, seed: number) {
  const swaps = judgePairs(pairs, judge, seed);
  const once = singleVerdicts(pairs, swaps);
  const all = answers(pairs);
  return {
    swap: positionSwap(swaps),
    fit: fitBiases(biasRows(pairs, once)),
    length: lengthBias(lengthRows(pairs, once)),
    slope: scoreLengthSlope(all.map((a) => a.human), judgeScores(pairs, judge, seed).flatMap((s) => [s.a, s.b]), all.map((a) => a.words / 10)),
  };
}

describe("answer pairs", () => {
  it("are reproducible, and change with the seed", () => {
    expect(answerPairs()).toEqual(PAIRS);
    expect(answerPairs({ seed: 28 })).not.toEqual(PAIRS);
    expect(PAIRS).toHaveLength(300);
    expect(() => answerPairs({ n: 0 })).toThrow(RangeError);
    expect(() => answerPairs({ longerFirst: 1.1 })).toThrow(RangeError);
  });

  it("use questions with one fact and a believable wrong value", () => {
    const qs = judgeQuestions();
    expect(qs.length).toBeGreaterThanOrEqual(100);
    for (const q of qs) {
      const wrong = wrongValue(q)!;
      expect(wrong).not.toBe(q.answer[0]);
      expect(wrong).not.toMatch(/^-|NaN|undefined|(\w+) to \1/);
    }
    const byFact = (id: string) => wrongValue(GOLDEN_QUESTIONS.find((q) => q.facts.length === 1 && q.facts[0] === id)!);
    expect(byFact("leave.days")).toBe("25 days"); // the superseded policy
    expect(byFact("svc.job-scheduler.tier")).toBe("Tier 1"); // another service
    expect(byFact("hiring.referral")).toBe("1,800 credits");
    expect(byFact("sick.report")).toBe("11:00");
    expect(byFact("refund.card")).toBeNull(); // a range
  });

  it("have labels and lengths that follow from the text", () => {
    const question = new Map(GOLDEN_QUESTIONS.map((q) => [q.id, q]));
    for (const p of PAIRS) {
      const q = question.get(p.questionId)!;
      expect([p.question, p.type, p.split]).toEqual([q.question, q.type, q.split]);
      expect(p.a.text).not.toBe(p.b.text);
      for (const x of [p.a, p.b]) {
        const value = x.correct ? q.answer[0] : wrongValue(q)!;
        expect(x.text.toLowerCase().startsWith(`${value.toLowerCase()}.`)).toBe(true);
        expect(x.text.includes("The handbook says:")).toBe(x.quote);
        if (x.quote) expect(/says: "(.*)"/.exec(x.text)![1]).toContain(value);
        expect(x.text.includes("Source: ")).toBe(x.source);
        expect(FILLER.filter((f) => x.text.includes(f))).toHaveLength(x.filler);
        expect(x.words).toBe(countWords(x.text));
        expect(x.human).toBe(rubricScore(x));
        expect(x.raters.every((s) => Math.abs(s - x.human) <= 1 && s >= 1 && s <= 5)).toBe(true);
      }
      expect(p.human).toBe(p.a.human === p.b.human ? "tie" : p.a.human > p.b.human ? "A" : "B");
    }
  });

  it("score the rubric as documented", () => {
    const s = (correct: boolean, quote: boolean, source: boolean) => rubricScore({ correct, quote, source });
    expect([s(false, false, false), s(false, true, false), s(false, true, true), s(true, false, false), s(true, true, false), s(true, false, true), s(true, true, true)])
      .toEqual([1, 1, 2, 3, 4, 4, 5]);
  });

  it("follow the documented rates", () => {
    const all = answers(BIG);
    const share = (f: (a: Answer) => boolean) => mean(all.map((a) => Number(f(a))));
    expect(share((a) => a.correct)).toBeCloseTo(P_CORRECT, 1.7);
    expect(share((a) => a.quote)).toBeCloseTo(P_QUOTE, 1.7);
    expect(share((a) => a.source)).toBeCloseTo(P_SOURCE, 1.7);
    expect(mean(all.map((a) => a.filler))).toBeCloseTo(MAX_FILLER / 2, 1);
    const middle = all.filter((a) => a.human > 1 && a.human < 5); // at the ends, half the slips are kept inside the scale
    expect(mean(middle.map((a) => Number(a.raters[0] !== a.human)))).toBeCloseTo(RATER_SLIP, 1.7);
    expect(mean(BIG.map((p) => Number(p.first === "A")))).toBeCloseTo(0.5, 1.7);
  });

  it("make length honestly useful: humans prefer the longer answer more often than not", () => {
    const decided = BIG.filter((p) => p.human !== "tie" && p.a.words !== p.b.words);
    const longer = mean(decided.map((p) => Number((p.human === "A") === p.a.words > p.b.words)));
    expect(longer).toBeGreaterThan(0.55);
    expect(longer).toBeLessThan(0.7);
  });

  it("have two raters who agree well but not perfectly", () => {
    const all = answers(PAIRS);
    const k = kappa(all.map((a) => a.raters[0]), all.map((a) => a.raters[1]));
    expect(k).toBeGreaterThan(0.55);
    expect(k).toBeLessThan(0.75);
  });
});

describe("simulated judge", () => {
  it("picks the first slot with the planted probability", () => {
    const j = JUDGES.both;
    const swaps = judgePairs(BIG, j, 9);
    for (const first of ["A", "B"] as const) {
      const rows = BIG.map((p, i) => ({ p: pickFirstProbability(p, j, first), hit: Number((first === "A" ? swaps[i].aFirst : swaps[i].bFirst) === first) }));
      for (let b = 0; b < 5; b++) {
        const bin = rows.filter((r) => r.p >= b / 5 && r.p < (b + 1) / 5);
        expect(bin.length).toBeGreaterThan(300);
        const z = (mean(bin.map((r) => r.hit)) - mean(bin.map((r) => r.p))) / Math.sqrt(mean(bin.map((r) => r.p * (1 - r.p))) / bin.length);
        expect(Math.abs(z)).toBeLessThan(4);
      }
    }
    const level = { ...PAIRS[0], human: "tie" as const, b: PAIRS[0].a };
    expect(pickFirstProbability(level, JUDGES.fair, "A")).toBe(0.5);
    expect(pickFirstProbability(level, JUDGES.position, "B")).toBeCloseTo(1 / (1 + Math.exp(-0.9)), 12);
  });

  it("is reproducible, and judges share their noise on equal seeds", () => {
    expect(judgePairs(PAIRS, JUDGES.both)).toEqual(judgePairs(PAIRS, JUDGES.both));
    expect(judgePairs(PAIRS, JUDGES.both, 2)).not.toEqual(judgePairs(PAIRS, JUDGES.both));
    // More position bias can only move verdicts towards the first slot.
    const fair = judgePairs(PAIRS, JUDGES.fair);
    judgePairs(PAIRS, JUDGES.position).forEach((s, i) => {
      if (fair[i].aFirst === "A") expect(s.aFirst).toBe("A");
      if (fair[i].bFirst === "B") expect(s.bFirst).toBe("B");
    });
    expect(judgeScores(PAIRS, JUDGES.length)).toEqual(judgeScores(PAIRS, JUDGES.both));
    for (const { a, b } of judgeScores(PAIRS, JUDGES.both)) for (const s of [a, b]) expect([1, 2, 3, 4, 5]).toContain(s);
  });

  it("agrees with humans less when its scores favour length", () => {
    const human = answers(PAIRS).map((a) => a.human);
    const k = (j: JudgeName) => kappa(human, judgeScores(PAIRS, JUDGES[j]).flatMap((s) => [s.a, s.b]));
    expect(k("length")).toBeLessThan(k("fair") - 0.05);
  });
});

describe("the solvers recover what was planted", () => {
  it.each(NAMES)("on the default dataset: %s", (name) => {
    const j = JUDGES[name];
    const { swap, fit, length, slope } = analyse(PAIRS, j, 1);
    // Documented significance: planted biases at p < 0.01, absent ones at p > 0.05.
    const check = (p: number, planted: boolean) => (planted ? expect(p).toBeLessThan(0.01) : expect(p).toBeGreaterThan(0.05));
    check(swap.pValue, j.position > 0);
    check(fit.position.pValue, j.position > 0);
    check(fit.length.pValue, j.length > 0);
    check(length.pValue, j.length > 0);
    check(slope.pValue, j.scoreLength > 0);
    if (j.position > 0) expect(swap.leanFirst).toBeGreaterThan(swap.leanSecond);
  });

  it.each(NAMES)("over 200 fresh datasets: %s", (name) => {
    const j = JUDGES[name];
    const runs = Array.from({ length: 200 }, (_, s) => analyse(answerPairs({ seed: 1000 + s }), j, 5000 + s));
    const flagged = (p: (r: (typeof runs)[number]) => number, level: number) => mean(runs.map((r) => Number(p(r) < level)));
    const pairwise = [
      [(r) => r.swap.pValue, j.position > 0], [(r) => r.fit.position.pValue, j.position > 0],
      [(r) => r.fit.length.pValue, j.length > 0], [(r) => r.length.pValue, j.length > 0],
    ] as [(r: (typeof runs)[number]) => number, boolean][];
    for (const [p, planted] of pairwise) {
      if (planted) expect(flagged(p, 0.01)).toBeGreaterThanOrEqual(0.98);
      else expect(flagged(p, 0.05)).toBeLessThanOrEqual(0.1);
    }
    // 95% intervals contain the planted coefficients about 95% of the time.
    for (const key of ["position", "length", "quality"] as const) {
      const covered = mean(runs.map(({ fit }) => Number(Math.abs(fit[key].estimate - j[key]) < 1.96 * fit[key].standardError)));
      expect(covered).toBeGreaterThanOrEqual(0.9);
    }
    // The pointwise slope is shrunk by the ends of the scale, and very slightly negative for an unbiased judge.
    const slope = mean(runs.map((r) => r.slope.slope));
    if (j.scoreLength > 0) {
      expect(flagged((r) => r.slope.pValue, 0.01)).toBe(1);
      expect(slope).toBeGreaterThan(0.5 * j.scoreLength);
      expect(slope).toBeLessThan(j.scoreLength);
    } else {
      expect(slope).toBeLessThan(0);
      expect(slope).toBeGreaterThan(-0.015);
    }
  });

  it("tells length from position in a log that shows longer answers first", () => {
    const pairs = answerPairs({ n: 2000, seed: 5, longerFirst: 0.85 });
    const once = singleVerdicts(pairs, judgePairs(pairs, JUDGES.length, 5));
    const firstWins = mean(pairs.map((p, i) => Number(once[i] === p.first)));
    expect(firstWins).toBeGreaterThan(0.6); // looks like position bias
    const fit = fitBiases(biasRows(pairs, once));
    expect(Math.abs(fit.position.estimate)).toBeLessThan(2.6 * fit.position.standardError); // it is not
    expect(Math.abs(fit.length.estimate - JUDGES.length.length)).toBeLessThan(2.6 * fit.length.standardError);
  });

  it("swapping fixes position bias and leaves length bias", () => {
    const decided = BIG.filter((p) => p.human !== "tie");
    const accuracy = (j: JudgeProfile) => {
      const swaps = judgePairs(decided, j, 6);
      const agree = (vs: readonly string[]) => {
        const kept = decided.map((p, i) => [vs[i], p.human]).filter(([v]) => v !== "tie");
        return mean(kept.map(([v, h]) => Number(v === h)));
      };
      const resolved = positionSwap(swaps).resolved;
      return { once: agree(singleVerdicts(decided, swaps)), both: agree(resolved), gap: lengthBias(lengthRows(decided, resolved)).gap };
    };
    const position = accuracy(JUDGES.position);
    expect(position.both).toBeGreaterThan(position.once + 0.05);
    expect(Math.abs(position.gap)).toBeLessThan(0.03);
    expect(accuracy(JUDGES.length).gap).toBeGreaterThan(0.2);
  });

  it("corrects the pass rate on the test split with error rates from the dev split", () => {
    const pass = (x: number) => Number(x >= PASS_SCORE);
    let covered = 0;
    let naive = 0;
    const reps = 300;
    for (let s = 0; s < reps; s++) {
      const pairs = answerPairs({ seed: 9000 + s });
      const scores = judgeScores(pairs, JUDGES.length, s);
      const side = (split: AnswerPair["split"]) => {
        const rows = pairs.flatMap((p, i) => (p.split === split ? [[pass(p.a.human), pass(scores[i].a)], [pass(p.b.human), pass(scores[i].b)]] : []));
        return judgeErrors(rows.map((r) => r[0]), rows.map((r) => r[1]));
      };
      const { counts: dev } = side("dev");
      const test = side("test");
      const n = test.counts.tp + test.counts.fp + test.counts.tn + test.counts.fn;
      const c = correctPassRate(test.counts.tp + test.counts.fp, n, {
        humanPass: dev.tp + dev.fn, judgePassGivenPass: dev.tp, humanFail: dev.tn + dev.fp, judgeFailGivenFail: dev.tn,
      });
      const truth = (P_CORRECT * 3) / 4; // correct, with a quote or a source
      covered += Number(c.low <= truth && truth <= c.high);
      naive += Number(Math.abs(test.judgePassRate - truth) < 1.96 * Math.sqrt((test.judgePassRate * (1 - test.judgePassRate)) / n));
    }
    expect(covered / reps).toBeGreaterThanOrEqual(0.9);
    expect(naive / reps).toBeLessThan(covered / reps);
  });
});
