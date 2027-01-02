// Judge-evaluation solvers for the Eval Courthouse (CUR A4): how far an LLM judge can be trusted, measured against human
// labels. Agreement and Cohen's kappa (plain and weighted), the judge's error rates, bootstrap intervals, position-swap
// consistency, length bias (pairwise and pointwise), a joint regression for both biases, and the correction of a pass
// rate measured with an imperfect judge.
// Pure and deterministic (resampling is seeded). There is no live model: judge outputs are data, which content labels
// simulated.

import { rng } from "../cards/rng";
import { confusion, type Confusion } from "./metrics";
import { twoProportionZ, twoSidedP } from "./probability";
import { binomialPmf } from "./prompting";

const Z95 = 1.96;

function sameLength(...xs: readonly (readonly unknown[])[]): number {
  const n = xs[0].length;
  if (n === 0) throw new RangeError("need at least one item");
  if (xs.some((x) => x.length !== n)) throw new RangeError("inputs must have the same length");
  return n;
}

// ---------------------------------------------------------------- agreement

/** k x k counts; rows are rater a (the human), columns rater b (the judge). Labels are integers 0..k-1. */
export function agreementTable(a: readonly number[], b: readonly number[], k: number): number[][] {
  const n = sameLength(a, b);
  const t = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (let i = 0; i < n; i++) {
    for (const v of [a[i], b[i]]) if (!Number.isInteger(v) || v < 0 || v >= k) throw new RangeError(`label ${v} is not in 0..${k - 1}`);
    t[a[i]][b[i]]++;
  }
  return t;
}

/** Share of items on which the two raters give the same label. */
export function rawAgreement(a: readonly number[], b: readonly number[]): number {
  const n = sameLength(a, b);
  return a.filter((x, i) => x === b[i]).length / n;
}

/** Disagreement cost between labels i and j: 1 if different, |i-j|, or (i-j)^2. Weighted kinds need ordinal labels. */
export type KappaWeights = "none" | "linear" | "quadratic";

export interface Kappa {
  /** Agreement observed (with weights: 1 - mean cost, cost scaled so the largest possible is 1). */
  observed: number;
  /** Agreement expected by chance if the raters were independent and kept their own label frequencies. */
  expected: number;
  /** (observed - expected) / (1 - expected). NaN when chance agreement is already 1 (both raters use one same label). */
  kappa: number;
}

/** Cohen's kappa from a square table of counts. */
export function cohenKappa(table: readonly (readonly number[])[], weights: KappaWeights = "none"): Kappa {
  const k = table.length;
  if (k < 2 || table.some((r) => r.length !== k)) throw new RangeError("need a square table with at least 2 labels");
  const rows = table.map((r) => r.reduce((s, x) => s + x, 0));
  const cols = rows.map((_, j) => table.reduce((s, r) => s + r[j], 0));
  const n = rows.reduce((s, x) => s + x, 0);
  if (n === 0) throw new RangeError("need at least one item");
  const cost = (i: number, j: number): number => {
    if (weights === "none") return i === j ? 0 : 1;
    const d = Math.abs(i - j) / (k - 1);
    return weights === "linear" ? d : d * d;
  };
  let seen = 0;
  let chance = 0;
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      seen += cost(i, j) * table[i][j];
      chance += (cost(i, j) * rows[i] * cols[j]) / n;
    }
  }
  return { observed: 1 - seen / n, expected: 1 - chance / n, kappa: chance === 0 ? NaN : 1 - seen / chance };
}

export interface JudgeErrors {
  counts: Confusion;
  /** P(judge passes | human passes). NaN without human passes. */
  sensitivity: number;
  /** P(judge fails | human fails). NaN without human fails. */
  specificity: number;
  humanPassRate: number;
  judgePassRate: number;
}

/** A pass/fail judge (1 = pass) against human labels. */
export function judgeErrors(human: readonly number[], judge: readonly number[]): JudgeErrors {
  const n = sameLength(human, judge);
  if ([...human, ...judge].some((x) => x !== 0 && x !== 1)) throw new RangeError("labels must be 0 or 1");
  const c = confusion(human, judge);
  return {
    counts: c,
    sensitivity: c.tp + c.fn === 0 ? NaN : c.tp / (c.tp + c.fn),
    specificity: c.tn + c.fp === 0 ? NaN : c.tn / (c.tn + c.fp),
    humanPassRate: (c.tp + c.fn) / n,
    judgePassRate: (c.tp + c.fp) / n,
  };
}

// ---------------------------------------------------------------- bootstrap

/** Quantile with linear interpolation between order statistics (numpy's default). `sorted` must be ascending. */
export function quantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) throw new RangeError("need at least one value");
  if (!(q >= 0 && q <= 1)) throw new RangeError("q must be in [0, 1]");
  const pos = q * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(lo + 1, sorted.length - 1);
  return sorted[lo] + (pos - lo) * (sorted[hi] - sorted[lo]);
}

export interface BootstrapOptions {
  reps?: number;
  /** 0.05 gives a 95% interval. */
  alpha?: number;
  seed?: number;
}

export interface Interval {
  estimate: number;
  low: number;
  high: number;
  /** Resamples on which the statistic was undefined (NaN). They are left out, so a large count is a warning. */
  undefinedReps: number;
}

/**
 * Percentile bootstrap over items. `statistic` receives the indices of a resample (drawn with replacement), so human
 * and judge labels of one item always travel together. Items must be independent: if several rows come from one
 * question, make the question the item.
 */
export function bootstrapInterval(n: number, statistic: (items: readonly number[]) => number, options: BootstrapOptions = {}): Interval {
  const { reps = 2000, alpha = 0.05, seed = 1 } = options;
  if (!Number.isInteger(n) || n < 1) throw new RangeError("n must be a positive integer");
  if (!Number.isInteger(reps) || reps < 1) throw new RangeError("reps must be a positive integer");
  if (!(alpha > 0 && alpha < 1)) throw new RangeError("alpha must be in (0, 1)");
  const r = rng(seed);
  const values: number[] = [];
  const items = new Array<number>(n);
  for (let b = 0; b < reps; b++) {
    for (let i = 0; i < n; i++) items[i] = Math.floor(r() * n);
    const v = statistic(items);
    if (!Number.isNaN(v)) values.push(v);
  }
  const estimate = statistic(Array.from({ length: n }, (_, i) => i));
  const undefinedReps = reps - values.length;
  if (values.length === 0) return { estimate, low: NaN, high: NaN, undefinedReps };
  values.sort((x, y) => x - y);
  return { estimate, low: quantile(values, alpha / 2), high: quantile(values, 1 - alpha / 2), undefinedReps };
}

/** Bootstrap interval for Cohen's kappa between two raters with labels 0..k-1. */
export function kappaInterval(
  a: readonly number[], b: readonly number[], k: number, weights: KappaWeights = "none", options: BootstrapOptions = {},
): Interval {
  const n = sameLength(a, b);
  return bootstrapInterval(n, (items) => cohenKappa(agreementTable(items.map((i) => a[i]), items.map((i) => b[i]), k), weights).kappa, options);
}

// ---------------------------------------------------------------- position bias (pairwise judging, both orders)

/** The winning answer by identity, not by the slot it was shown in. */
export type Verdict = "A" | "B" | "tie";

export interface SwappedPair {
  /** Verdict when A is shown first. */
  aFirst: Verdict;
  /** Verdict when B is shown first. */
  bFirst: Verdict;
}

export interface SwapReport {
  n: number;
  /** Share of pairs with the same verdict in both orders. */
  consistency: number;
  /** Inconsistent pairs that lean to whichever answer is shown first, and to the one shown second. */
  leanFirst: number;
  leanSecond: number;
  /** Exact two-sided sign test on the leaning pairs: small means a systematic slot preference, not just noise. */
  pValue: number;
  /** Verdict kept after judging both orders: the shared verdict, or a tie when the orders disagree. */
  resolved: Verdict[];
}

/**
 * Judge every pair in both orders. Score each order +1 if the first slot wins, -1 if the second does, 0 for a tie: a
 * judge that only looks at the answers sums to 0, and the sign of any other sum is the slot it leans to.
 */
export function positionSwap(pairs: readonly SwappedPair[]): SwapReport {
  const n = sameLength(pairs);
  let leanFirst = 0;
  let leanSecond = 0;
  const resolved = pairs.map(({ aFirst, bFirst }): Verdict => {
    const slot = (v: Verdict, first: Verdict): number => (v === "tie" ? 0 : v === first ? 1 : -1);
    const lean = slot(aFirst, "A") + slot(bFirst, "B");
    if (lean > 0) leanFirst++;
    else if (lean < 0) leanSecond++;
    return aFirst === bFirst ? aFirst : "tie";
  });
  const flips = leanFirst + leanSecond;
  let tail = 0;
  for (let k = 0; k <= Math.min(leanFirst, leanSecond); k++) tail += binomialPmf(k, flips, 0.5);
  return { n, consistency: (n - flips) / n, leanFirst, leanSecond, pValue: flips === 0 ? 1 : Math.min(1, 2 * tail), resolved };
}

// ---------------------------------------------------------------- length bias

export interface LengthPair {
  lengthA: number;
  lengthB: number;
  human: Verdict;
  judge: Verdict;
}

export interface LengthBias {
  /** Pairs used: different lengths, and a winner from both the human and the judge. */
  n: number;
  /** How often each rater picks the longer answer. Humans may prefer it for good reasons, so 50% is not the baseline. */
  judgeLonger: number;
  humanLonger: number;
  /** P(judge agrees | the human picked the longer answer), and the same for the shorter one. */
  agreeWhenLonger: number;
  agreeWhenShorter: number;
  /** agreeWhenLonger - agreeWhenShorter: 0 for a judge whose mistakes ignore length, positive if it favours length. */
  gap: number;
  /** Two-proportion z test of gap = 0 (normal approximation; NaN when a group is empty). */
  pValue: number;
}

/**
 * Pairwise length bias, controlled for the human verdict. Comparing the judge's longer-answer rate with 50%, or even
 * with the human rate, mixes bias with plain noise; comparing its agreement in the two groups does not.
 */
export function lengthBias(pairs: readonly LengthPair[]): LengthBias {
  const used = pairs.filter((p) => p.lengthA !== p.lengthB && p.human !== "tie" && p.judge !== "tie");
  const n = used.length;
  if (n === 0) throw new RangeError("no decided pairs with different lengths");
  const longer = (p: LengthPair): Verdict => (p.lengthA > p.lengthB ? "A" : "B");
  const groups = [true, false].map((want) => used.filter((p) => (p.human === longer(p)) === want));
  const agree = groups.map((g) => g.filter((p) => p.judge === p.human).length);
  const rate = groups.map((g, i) => (g.length === 0 ? NaN : agree[i] / g.length));
  const gap = rate[0] - rate[1];
  const pooled = agree[0] + agree[1];
  const pValue = Number.isNaN(gap) ? NaN
    : pooled === 0 || pooled === n ? 1
    : twoSidedP(twoProportionZ(agree[1], groups[1].length, agree[0], groups[0].length));
  return {
    n,
    judgeLonger: used.filter((p) => p.judge === longer(p)).length / n,
    humanLonger: groups[0].length / n,
    agreeWhenLonger: rate[0],
    agreeWhenShorter: rate[1],
    gap,
    pValue,
  };
}

export interface Slope {
  slope: number;
  intercept: number;
  standardError: number;
  /** Normal approximation; fine for the sample sizes of an eval set, too optimistic below about 30 items. */
  pValue: number;
}

/**
 * Pointwise length bias: least-squares slope of (judge score - human score) on length. Using the difference keeps
 * length the human also rewarded out of the slope. Pass log-lengths if extra words matter less in longer answers.
 */
export function scoreLengthSlope(human: readonly number[], judge: readonly number[], length: readonly number[]): Slope {
  const n = sameLength(human, judge, length);
  if (n < 3) throw new RangeError("need at least 3 items");
  const diff = judge.map((s, i) => s - human[i]);
  const mx = length.reduce((s, x) => s + x, 0) / n;
  const my = diff.reduce((s, x) => s + x, 0) / n;
  const sxx = length.reduce((s, x) => s + (x - mx) ** 2, 0);
  if (sxx === 0) throw new RangeError("all lengths are equal");
  const slope = length.reduce((s, x, i) => s + (x - mx) * (diff[i] - my), 0) / sxx;
  const intercept = my - slope * mx;
  const rss = length.reduce((s, x, i) => s + (diff[i] - intercept - slope * x) ** 2, 0);
  const standardError = Math.sqrt(rss / (n - 2) / sxx);
  const pValue = standardError === 0 ? (slope === 0 ? 1 : 0) : twoSidedP(slope / standardError);
  return { slope, intercept, standardError, pValue };
}

// ---------------------------------------------------------------- both biases at once

export interface Coefficient {
  /** Change in log-odds. */
  estimate: number;
  standardError: number;
  pValue: number;
}

export interface BiasObservation {
  /** Did the judge pick the answer shown first? */
  pickedFirst: boolean;
  /** +1 if the human prefers the answer shown first, -1 if the other one, 0 for a tie. */
  humanFirst: -1 | 0 | 1;
  /** Length of the first answer minus the second, in any unit (e.g. hundreds of words). */
  lengthGap: number;
}

export interface BiasFit {
  /** Log-odds of picking the first slot when quality and length are level: 0 means no position bias. */
  position: Coefficient;
  /** Log-odds per unit of extra length: 0 means no length bias. */
  length: Coefficient;
  /** Log-odds from the human preference: how much the judge follows real quality. */
  quality: Coefficient;
}

/** Inverse of a symmetric positive-definite matrix by Gauss-Jordan elimination; null when it is (nearly) singular. */
function invert(m: readonly (readonly number[])[]): number[][] | null {
  const k = m.length;
  const a = m.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))]);
  const scale = Math.max(...m.map((row, i) => Math.abs(row[i])));
  for (let c = 0; c < k; c++) {
    let p = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (!(Math.abs(a[p][c]) > 1e-10 * scale)) return null;
    [a[c], a[p]] = [a[p], a[c]];
    const d = a[c][c];
    a[c] = a[c].map((x) => x / d);
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = a[r][c];
      a[r] = a[r].map((x, j) => x - f * a[c][j]);
    }
  }
  return a.map((row) => row.slice(k));
}

/**
 * Logistic regression of "the judge picked the first answer" on position (the intercept), length gap and human
 * preference, by Newton's method, with Wald standard errors. Fitting them together separates the biases when, say,
 * longer answers were also shown first more often. Each row must be an independent pair, so use one order per pair.
 * Throws when the fit does not exist: a factor that never varies, or one that predicts every verdict perfectly.
 */
export function fitBiases(rows: readonly BiasObservation[]): BiasFit {
  if (rows.length < 4) throw new RangeError("need at least 4 rows");
  const x = rows.map((r) => [1, r.lengthGap, r.humanFirst]);
  const noFit = () => new RangeError("the biases cannot be estimated: a factor never varies or separates the verdicts perfectly");
  let w = [0, 0, 0];
  for (let iter = 0; iter < 50; iter++) {
    const grad = [0, 0, 0];
    const info = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    x.forEach((xi, i) => {
      const z = xi.reduce((s, v, j) => s + v * w[j], 0);
      const p = 1 / (1 + Math.exp(-z));
      for (let j = 0; j < 3; j++) {
        grad[j] += ((rows[i].pickedFirst ? 1 : 0) - p) * xi[j];
        for (let k = 0; k < 3; k++) info[j][k] += p * (1 - p) * xi[j] * xi[k];
      }
    });
    const cov = invert(info);
    if (!cov) throw noFit();
    const step = cov.map((row) => row.reduce((s, v, j) => s + v * grad[j], 0));
    w = w.map((v, j) => v + step[j]);
    if (w.some((v) => !Number.isFinite(v))) throw noFit();
    if (Math.max(...step.map(Math.abs)) < 1e-10) {
      const [position, length, quality] = w.map((estimate, j): Coefficient => {
        const standardError = Math.sqrt(cov[j][j]);
        return { estimate, standardError, pValue: twoSidedP(estimate / standardError) };
      });
      return { position, length, quality };
    }
  }
  throw noFit();
}

// ---------------------------------------------------------------- correcting a pass rate

export interface Calibration {
  /** Human-passed items in the calibration set, and how many of them the judge passed. */
  humanPass: number;
  judgePassGivenPass: number;
  /** Human-failed items, and how many of them the judge failed. */
  humanFail: number;
  judgeFailGivenFail: number;
}

export interface CorrectedRate {
  /** Share the judge passed on the unlabelled set. */
  observed: number;
  /** Estimated true pass rate, clipped to [0, 1]. */
  corrected: number;
  /** Before clipping. Far outside [0, 1] means the calibration does not fit this set. */
  unclipped: number;
  low: number;
  high: number;
}

/**
 * Pass rate corrected for the judge's known error rates (the Rogan-Gladen estimator):
 * observed = sens * true + (1 - spec) * (1 - true), solved for the true rate.
 * The interval (delta method) covers the sampling error of the new set and of the calibration set; its variance uses
 * (k+1)/(m+2) for the error rates, so a small flawless calibration set does not count as certainty.
 * It assumes the judge makes errors at the same rates on both sets. The mix of passes and fails may differ.
 */
export function correctPassRate(judgePasses: number, n: number, c: Calibration, z = Z95): CorrectedRate {
  const share = (k: number, m: number, name: string): number => {
    if (!Number.isInteger(k) || !Number.isInteger(m) || m < 1 || k < 0 || k > m) throw new RangeError(`${name}: need whole counts with 0 <= k <= m and m >= 1`);
    return k / m;
  };
  const observed = share(judgePasses, n, "judge passes");
  const sens = share(c.judgePassGivenPass, c.humanPass, "human passes");
  const spec = share(c.judgeFailGivenFail, c.humanFail, "human fails");
  const youden = sens + spec - 1;
  if (youden <= 1e-12) throw new RangeError("the judge is no better than chance, so its pass rate carries no information");
  const unclipped = (observed + spec - 1) / youden;
  const corrected = Math.min(1, Math.max(0, unclipped));
  const smoothVar = (k: number, m: number): number => {
    const p = (k + 1) / (m + 2);
    return (p * (1 - p)) / m;
  };
  const variance = smoothVar(judgePasses, n)
    + corrected ** 2 * smoothVar(c.judgePassGivenPass, c.humanPass)
    + (1 - corrected) ** 2 * smoothVar(c.judgeFailGivenFail, c.humanFail);
  const half = (z * Math.sqrt(variance)) / youden;
  return { observed, corrected, unclipped, low: Math.max(0, unclipped - half), high: Math.min(1, unclipped + half) };
}
