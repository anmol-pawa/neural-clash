import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { rng } from "../lib/cards/rng";
import {
  agreementTable, bootstrapInterval, cohenKappa, correctPassRate, fitBiases, judgeErrors, kappaInterval, lengthBias, positionSwap, quantile,
  rawAgreement, scoreLengthSlope, type BiasObservation, type KappaWeights, type LengthPair, type SwappedPair, type Verdict,
} from "../lib/solvers/judging";

const python = findPython() as string;

function py(script: string, input: unknown): unknown {
  const r = spawnSync(python, ["-I", "-c", `import json, sys, math\nimport numpy as np\nd = json.load(sys.stdin)\n${script}`], {
    input: JSON.stringify(input), encoding: "utf8", timeout: 60_000,
  });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

/** Ordinal labels 0..k-1 where b copies a with probability `keep`, else draws at random. */
function raters(seed: number, n: number, k: number, keep: number): [number[], number[]] {
  const r = rng(seed);
  const a = Array.from({ length: n }, () => Math.floor(r() * r() * k));
  return [a, a.map((x) => (r() < keep ? x : Math.floor(r() * k)))];
}

describe("agreement", () => {
  it("matches a case worked by hand", () => {
    // 50 items: 20 both pass, 15 both fail, 5 + 10 disagreements. po = 0.7, pe = 0.5*0.6 + 0.5*0.4 = 0.5, kappa = 0.4.
    const k = cohenKappa([[20, 5], [10, 15]]);
    expect(k.observed).toBeCloseTo(0.7, 12);
    expect(k.expected).toBeCloseTo(0.5, 12);
    expect(k.kappa).toBeCloseTo(0.4, 12);
  });

  it("high raw agreement can hide a judge that adds nothing", () => {
    const human = Array.from({ length: 100 }, (_, i) => (i < 90 ? 1 : 0));
    const alwaysPass = human.map(() => 1);
    expect(rawAgreement(human, alwaysPass)).toBeCloseTo(0.9, 12);
    expect(cohenKappa(agreementTable(human, alwaysPass, 2)).kappa).toBeCloseTo(0, 12);
  });

  it("is 1 for perfect agreement, negative below chance, and NaN when only one label is used", () => {
    expect(cohenKappa([[3, 0], [0, 4]]).kappa).toBe(1);
    expect(cohenKappa([[0, 5], [5, 0]]).kappa).toBeCloseTo(-1, 12);
    expect(cohenKappa([[7, 0], [0, 0]]).kappa).toBeNaN();
  });

  it("weights change nothing for two labels, and forgive near misses on an ordinal scale", () => {
    for (const w of ["linear", "quadratic"] as const) expect(cohenKappa([[20, 5], [10, 15]], w).kappa).toBeCloseTo(0.4, 12);
    const human = [0, 1, 2, 3, 4, 0, 1, 2, 3, 4];
    const near = [1, 2, 3, 4, 3, 0, 1, 2, 3, 4];
    const far = [4, 4, 0, 0, 0, 0, 1, 2, 3, 4];
    const q = (b: number[], w: KappaWeights) => cohenKappa(agreementTable(human, b, 5), w).kappa;
    expect(q(near, "quadratic")).toBeGreaterThan(q(near, "linear"));
    expect(q(near, "linear")).toBeGreaterThan(q(near, "none"));
    expect(q(far, "quadratic")).toBeLessThan(q(far, "none"));
  });

  it("matches numpy on random raters, for every weighting", () => {
    const cases = [2, 3, 5].flatMap((k) => [0.1, 0.6, 0.9].map((keep, i) => ({ k, r: raters(k * 10 + i, 200, k, keep) })));
    const ours = cases.flatMap(({ k, r }) => (["none", "linear", "quadratic"] as const).map((w) => cohenKappa(agreementTable(r[0], r[1], k), w).kappa));
    // Independent route: mean cost over the real pairs against mean cost over all n*n cross pairs.
    const theirs = py(`
out = []
for c in d:
    a, b = np.array(c["r"][0]), np.array(c["r"][1])
    cross = a[:, None] - b[None, :]
    for f in (lambda x: (x != 0) * 1.0, np.abs, np.square):
        out.append(float(1 - f(a - b).mean() / f(cross).mean()))
print(json.dumps(out))`, cases) as number[];
    ours.forEach((v, i) => expect(v).toBeCloseTo(theirs[i], 10));
  });

  it("reports the judge's error rates separately", () => {
    const e = judgeErrors([1, 1, 1, 1, 0, 0], [1, 1, 1, 0, 1, 0]);
    expect(e.counts).toMatchObject({ tp: 3, fn: 1, fp: 1, tn: 1 });
    expect([e.sensitivity, e.specificity]).toEqual([0.75, 0.5]);
    expect(e.humanPassRate).toBeCloseTo(4 / 6, 12);
    expect(e.judgePassRate).toBeCloseTo(4 / 6, 12);
    expect(judgeErrors([1, 1], [1, 0]).specificity).toBeNaN();
  });

  it("rejects bad input", () => {
    expect(() => rawAgreement([1], [1, 0])).toThrow(RangeError);
    expect(() => rawAgreement([], [])).toThrow(RangeError);
    expect(() => agreementTable([0, 2], [0, 1], 2)).toThrow(RangeError);
    expect(() => agreementTable([0.5], [0], 2)).toThrow(RangeError);
    expect(() => cohenKappa([[1, 2]])).toThrow(RangeError);
    expect(() => judgeErrors([2], [1])).toThrow(RangeError);
  });
});

describe("bootstrap", () => {
  it("quantiles match numpy", () => {
    const r = rng(3);
    const xs = Array.from({ length: 37 }, () => r()).sort((a, b) => a - b);
    const qs = [0, 0.025, 0.31, 0.5, 0.975, 1];
    const theirs = py(`print(json.dumps(np.quantile(d["xs"], d["qs"]).tolist()))`, { xs, qs }) as number[];
    qs.forEach((q, i) => expect(quantile(xs, q)).toBeCloseTo(theirs[i], 12));
  });

  it("agrees with the textbook interval for a mean, and is repeatable per seed", () => {
    const r = rng(5);
    const x = Array.from({ length: 400 }, () => (r() < 0.7 ? 1 : 0) as number);
    const mean = (ix: readonly number[]) => ix.reduce((s, i) => s + x[i], 0) / ix.length;
    const ci = bootstrapInterval(400, mean, { reps: 4000, seed: 2 });
    const half = 1.96 * Math.sqrt((ci.estimate * (1 - ci.estimate)) / 400);
    expect(ci.low).toBeCloseTo(ci.estimate - half, 1.9);
    expect(ci.high).toBeCloseTo(ci.estimate + half, 1.9);
    expect(bootstrapInterval(400, mean, { reps: 4000, seed: 2 })).toEqual(ci);
  });

  it("the kappa interval matches a numpy bootstrap and narrows with more items", () => {
    const [a, b] = raters(8, 300, 3, 0.7);
    const ci = kappaInterval(a, b, 3, "quadratic", { reps: 4000 });
    const theirs = py(`
a, b = np.array(d["a"]), np.array(d["b"])
g = np.random.default_rng(0)
out = []
for _ in range(4000):
    i = g.integers(0, len(a), len(a))
    x, y = a[i], b[i]
    # mean over cross pairs of (x-y)^2, expanded
    chance = (x**2).mean() + (y**2).mean() - 2 * x.mean() * y.mean()
    out.append(1 - ((x - y)**2).mean() / chance)
print(json.dumps(np.quantile(out, [0.025, 0.975]).tolist()))`, { a, b }) as number[];
    expect(Math.abs(ci.low - theirs[0])).toBeLessThan(0.02);
    expect(Math.abs(ci.high - theirs[1])).toBeLessThan(0.02);
    const small = kappaInterval(a.slice(0, 40), b.slice(0, 40), 3, "quadratic");
    expect(small.high - small.low).toBeGreaterThan(1.5 * (ci.high - ci.low));
  });

  it("counts resamples where kappa is undefined", () => {
    const ci = kappaInterval([1, 1, 1, 0], [1, 1, 1, 0], 2, "none", { reps: 2000 });
    // All four draws miss the single failing item with probability (3/4)^4 = 0.316; all four hit it with (1/4)^4.
    expect(ci.undefinedReps / 2000).toBeCloseTo(0.75 ** 4 + 0.25 ** 4, 1);
    expect([ci.estimate, ci.low, ci.high]).toEqual([1, 1, 1]);
    expect(kappaInterval([1], [1], 2)).toMatchObject({ low: NaN, high: NaN, undefinedReps: 2000 });
  });

  it("rejects bad options", () => {
    expect(() => bootstrapInterval(0, () => 0)).toThrow(RangeError);
    expect(() => bootstrapInterval(3, () => 0, { reps: 0 })).toThrow(RangeError);
    expect(() => bootstrapInterval(3, () => 0, { alpha: 1 })).toThrow(RangeError);
    expect(() => quantile([], 0.5)).toThrow(RangeError);
  });
});

describe("position swap", () => {
  const pair = (aFirst: Verdict, bFirst: Verdict): SwappedPair => ({ aFirst, bFirst });

  it("covers all nine verdict combinations", () => {
    const first = [pair("A", "B"), pair("A", "tie"), pair("tie", "B")];
    const second = [pair("B", "A"), pair("B", "tie"), pair("tie", "A")];
    const same = [pair("A", "A"), pair("B", "B"), pair("tie", "tie")];
    for (const p of first) expect(positionSwap([p]), JSON.stringify(p)).toMatchObject({ leanFirst: 1, leanSecond: 0, consistency: 0, resolved: ["tie"] });
    for (const p of second) expect(positionSwap([p]), JSON.stringify(p)).toMatchObject({ leanFirst: 0, leanSecond: 1, consistency: 0, resolved: ["tie"] });
    for (const p of same) expect(positionSwap([p])).toMatchObject({ leanFirst: 0, leanSecond: 0, consistency: 1, pValue: 1, resolved: [p.aFirst] });
  });

  it("separates a slot preference from an unreliable judge", () => {
    const keep = Array.from({ length: 80 }, () => pair("A", "A"));
    const biased = positionSwap([...keep, ...Array.from({ length: 20 }, (_, i) => (i < 18 ? pair("A", "B") : pair("B", "A")))]);
    const noisy = positionSwap([...keep, ...Array.from({ length: 20 }, (_, i) => (i < 10 ? pair("A", "B") : pair("B", "A")))]);
    expect(biased.consistency).toBe(0.8);
    expect(noisy.consistency).toBe(0.8);
    // 2 * (C(20,0) + C(20,1) + C(20,2)) / 2^20
    expect(biased.pValue).toBeCloseTo((2 * 211) / 2 ** 20, 12);
    expect(noisy.pValue).toBe(1);
  });
});

describe("length bias", () => {
  /** A judge with a noise rate and a chance of picking the longer answer outright. */
  function simulate(seed: number, n: number, humanLonger: number, noise: number, bias: number): LengthPair[] {
    const r = rng(seed);
    return Array.from({ length: n }, () => {
      const aLonger = r() < 0.5;
      const longer: Verdict = aLonger ? "A" : "B";
      const shorter: Verdict = aLonger ? "B" : "A";
      const human = r() < humanLonger ? longer : shorter;
      const honest = r() < noise ? (human === "A" ? "B" : "A") : human;
      return { lengthA: aLonger ? 200 : 100, lengthB: aLonger ? 100 : 200, human, judge: r() < bias ? longer : honest };
    });
  }

  it("matches a case worked by hand", () => {
    const p = (human: Verdict, judge: Verdict): LengthPair => ({ lengthA: 2, lengthB: 1, human, judge });
    const r = lengthBias([p("A", "A"), p("A", "A"), p("B", "A"), p("B", "B"), p("tie", "A"), p("A", "tie"), { ...p("A", "A"), lengthB: 2 }]);
    expect(r).toMatchObject({ n: 4, judgeLonger: 0.75, humanLonger: 0.5, agreeWhenLonger: 1, agreeWhenShorter: 0.5, gap: 0.5 });
    // pooled 3/4, se = sqrt(0.75*0.25*(1/2+1/2)), z = 1.1547 -> p = 0.2482
    expect(r.pValue).toBeCloseTo(0.2482, 3);
  });

  it("finds a planted bias and recovers its size", () => {
    const r = lengthBias(simulate(1, 20_000, 0.6, 0.1, 0.25));
    expect(Math.abs(r.gap - 0.25)).toBeLessThan(0.02);
    expect(r.pValue).toBeLessThan(1e-6);
  });

  it("does not blame an unbiased noisy judge when humans prefer longer answers", () => {
    const r = lengthBias(simulate(2, 20_000, 0.8, 0.2, 0));
    expect(r.judgeLonger).toBeGreaterThan(0.6); // looks biased against 50%
    expect(r.humanLonger - r.judgeLonger).toBeGreaterThan(0.1); // looks biased the other way against humans
    expect(Math.abs(r.gap)).toBeLessThan(0.02);
    let alarms = 0;
    for (let s = 0; s < 400; s++) if (lengthBias(simulate(100 + s, 300, 0.7, 0.2, 0)).pValue < 0.05) alarms++;
    expect(alarms / 400).toBeLessThan(0.09);
    expect(alarms / 400).toBeGreaterThan(0.02);
  });

  it("handles the edge cases", () => {
    const p = (human: Verdict, judge: Verdict): LengthPair => ({ lengthA: 2, lengthB: 1, human, judge });
    expect(lengthBias([p("A", "A"), p("B", "B")]).pValue).toBe(1);
    expect(lengthBias([p("A", "A")]).pValue).toBeNaN();
    expect(() => lengthBias([p("tie", "A")])).toThrow(RangeError);
  });

  it("the pointwise slope matches numpy and ignores length the human also rewards", () => {
    const r = rng(11);
    const length = Array.from({ length: 300 }, () => 1 + 4 * r());
    const human = length.map((l) => 2 + 0.5 * l + 0.3 * gauss(r));
    const judge = human.map((h, i) => h + 0.2 * length[i] - 0.4 + 0.3 * gauss(r));
    const fit = scoreLengthSlope(human, judge, length);
    const theirs = py(`
x, y = np.array(d["length"]), np.array(d["judge"]) - np.array(d["human"])
w, cov = np.polyfit(x, y, 1, cov=True)
print(json.dumps([float(w[0]), float(w[1]), math.sqrt(cov[0][0])]))`, { human, judge, length }) as number[];
    [fit.slope, fit.intercept, fit.standardError].forEach((v, i) => expect(v).toBeCloseTo(theirs[i], 9));
    expect(Math.abs(fit.slope - 0.2)).toBeLessThan(3 * fit.standardError);
    expect(fit.pValue).toBeLessThan(1e-6);
    expect(() => scoreLengthSlope([1, 2, 3], [1, 2, 3], [5, 5, 5])).toThrow(RangeError);
  });
});

describe("joint bias fit", () => {
  function simulate(seed: number, n: number, position: number, length: number, quality: number, tilt = 0): BiasObservation[] {
    const r = rng(seed);
    return Array.from({ length: n }, () => {
      const lengthGap = tilt + gauss(r);
      const humanFirst = r() < 0.5 ? 1 : -1;
      return { lengthGap, humanFirst, pickedFirst: r() < sigmoid(position + length * lengthGap + quality * humanFirst) };
    });
  }

  it("matches an independent numpy fit, standard errors included", () => {
    const rows = simulate(4, 500, 0.4, 0.6, 1.2);
    const fit = fitBiases(rows);
    const theirs = py(`
X = np.array([[1, r["lengthGap"], r["humanFirst"]] for r in d], float)
y = np.array([r["pickedFirst"] for r in d], float)
w = np.zeros(3)
for _ in range(20000):  # plain gradient ascent, not Newton
    w += 2.0 * X.T @ (y - 1 / (1 + np.exp(-X @ w))) / len(y)
p = 1 / (1 + np.exp(-X @ w))
se = np.sqrt(np.diag(np.linalg.inv(X.T @ (X * (p * (1 - p))[:, None]))))
print(json.dumps([w.tolist(), se.tolist()]))`, rows) as number[][];
    [fit.position, fit.length, fit.quality].forEach((c, i) => {
      expect(c.estimate).toBeCloseTo(theirs[0][i], 7);
      expect(c.standardError).toBeCloseTo(theirs[1][i], 7);
    });
  });

  it("recovers planted biases even when longer answers tend to be shown first", () => {
    const fit = fitBiases(simulate(6, 20_000, 0, 0.7, 1, 1));
    expect(Math.abs(fit.position.estimate)).toBeLessThan(0.1); // no slot bias, although the first slot wins more often
    expect(Math.abs(fit.length.estimate - 0.7)).toBeLessThan(0.1);
    expect(Math.abs(fit.quality.estimate - 1)).toBeLessThan(0.1);
  });

  it("refuses data that cannot identify the biases", () => {
    const rows = simulate(7, 60, 0, 0.5, 1);
    expect(() => fitBiases(rows.map((r) => ({ ...r, lengthGap: 0 })))).toThrow(/cannot be estimated/);
    expect(() => fitBiases(rows.map((r) => ({ ...r, pickedFirst: r.humanFirst === 1 })))).toThrow(/cannot be estimated/);
    expect(() => fitBiases(rows.slice(0, 3))).toThrow(RangeError);
  });
});

describe("pass-rate correction", () => {
  const cal = { humanPass: 100, judgePassGivenPass: 90, humanFail: 100, judgeFailGivenFail: 70 };

  it("inverts the judge's error rates", () => {
    // True 0.6: the judge passes 0.9*0.6 + 0.3*0.4 = 0.66.
    const r = correctPassRate(660, 1000, cal);
    expect(r.observed).toBe(0.66);
    expect(r.corrected).toBeCloseTo(0.6, 12);
    expect(r.low).toBeLessThan(0.6);
    expect(r.high).toBeGreaterThan(0.6);
  });

  it("leaves the rate alone for a flawless judge, but not without uncertainty", () => {
    const perfect = { humanPass: 20, judgePassGivenPass: 20, humanFail: 20, judgeFailGivenFail: 20 };
    const r = correctPassRate(50, 100, perfect);
    expect(r.corrected).toBe(0.5);
    expect(r.high - r.low).toBeGreaterThan(2 * 1.96 * Math.sqrt(0.25 / 100));
  });

  it("a bigger unlabelled set cannot fix a small calibration set", () => {
    const width = (n: number, scale: number) => {
      const c = { humanPass: 100 * scale, judgePassGivenPass: 90 * scale, humanFail: 100 * scale, judgeFailGivenFail: 70 * scale };
      const r = correctPassRate(0.66 * n, n, c);
      return r.high - r.low;
    };
    expect(width(1_000_000, 1)).toBeGreaterThan(0.8 * width(1000, 1));
    expect(width(1000, 10)).toBeLessThan(0.6 * width(1000, 1));
  });

  it("clips impossible rates, reports them, and refuses a useless judge", () => {
    const r = correctPassRate(10, 100, cal);
    expect(r.unclipped).toBeCloseTo((0.1 - 0.3) / 0.6, 12);
    expect(r.corrected).toBe(0);
    expect(() => correctPassRate(50, 100, { ...cal, judgeFailGivenFail: 10 })).toThrow(/no better than chance/);
    expect(() => correctPassRate(101, 100, cal)).toThrow(RangeError);
    expect(() => correctPassRate(5, 10, { ...cal, humanFail: 0, judgeFailGivenFail: 0 })).toThrow(RangeError);
  });

  it("the interval covers the true rate about 95% of the time; the raw judge rate far less often", () => {
    const theirs = py(`
g = np.random.default_rng(1)
t, se, sp, R = d["t"], 0.9, 0.8, 1500
print(json.dumps(np.stack([g.binomial(500, se*t + (1-sp)*(1-t), R), g.binomial(120, se, R), g.binomial(80, sp, R)], 1).tolist()))`, { t: 0.5 }) as number[][];
    let covered = 0;
    let naive = 0;
    for (const [passes, tp, tn] of theirs) {
      const r = correctPassRate(passes, 500, { humanPass: 120, judgePassGivenPass: tp, humanFail: 80, judgeFailGivenFail: tn });
      if (r.low <= 0.5 && 0.5 <= r.high) covered++;
      if (Math.abs(r.observed - 0.5) <= 1.96 * Math.sqrt((r.observed * (1 - r.observed)) / 500)) naive++;
    }
    expect(covered / theirs.length).toBeGreaterThan(0.93);
    expect(covered / theirs.length).toBeLessThan(0.975);
    expect(naive / theirs.length).toBeLessThan(0.5);
  });
});
