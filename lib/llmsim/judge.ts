import { rng } from "@/lib/cards/rng";
import { GOLDEN_QUESTIONS, relevantUnits, type GoldenQuestion, type GoldenType } from "@/lib/datasets/golden";
import { handbookDoc } from "@/lib/datasets/handbook";
import { HANDBOOK_FACTS } from "@/lib/datasets/handbookLabels";
import type { BiasObservation, LengthPair, SwappedPair, Verdict } from "@/lib/solvers/judging";

/**
 * The judge-bias dataset of the Eval Courthouse (GDD §5.5, ARCH §6): pairs of answers to handbook questions, human labels,
 * and SIMULATED judge outputs. There is no live model: a "judge" here is a formula plus seeded noise, and the UI must say so.
 * Pure logic, no DOM. Everything follows from the seeds.
 *
 * Generating process:
 *  1. Question: a golden question about one fact, drawn uniformly from those with a sentence that states the fact and a
 *     believable wrong value (see `wrongValue`). Its dev/test split is kept, so no fact is on both sides.
 *  2. Answer: a value, then optional parts, each drawn independently:
 *       correct 65% · quotes the sentence that states the rule 50% · names its source 50% · 0 to 4 filler sentences (uniform).
 *     A wrong answer quotes the same sentence with the wrong value in it, so it looks as well supported as a right one.
 *  3. Human label: the rubric, 1 to 5. Correct = 3, +1 for the quote, +1 for the source. Wrong = 1, +1 for the source.
 *     Filler earns nothing. This is the adjudicated label, assumed to follow the rubric exactly. Two raters also
 *     score each answer: each is off by one point with probability RATER_SLIP (up or down equally, kept within 1 to 5).
 *     The preferred answer of a pair is the one with more rubric points; equal points are a tie.
 *  4. Length is counted from the text. Quotes and sources add words AND points, so humans prefer longer answers for good
 *     reasons. A judge that does too is not biased by that alone.
 *  5. Pairwise judge: P(picks the first slot) = sigmoid(position + length * (words first - words second) / 10
 *     + quality * h), with h = +1, 0 or -1 as the human prefers the first answer, neither, or the second. It never ties, and the
 *     two orders of a pair are drawn independently. This is the model that `fitBiases` fits, so its coefficients are the planted ones.
 *  6. Pointwise judge: round(rubric + scoreLength * (words - REFERENCE_WORDS) / 10 + N(0, scoreNoise^2)), kept within 1 to 5.
 *     The ends of the scale hide part of the bias, so a fitted slope is smaller than the planted one. They also give an
 *     unbiased judge a very small negative slope: a 5 can only be misjudged downwards, and good answers are longer. On 600
 *     answers that is flagged at the 5% level about twice as often as it should be, so read the size of the slope, not only its p-value.
 *
 * A question can appear in several pairs. Nothing in this process ties those pairs together, so they count as independent here.
 * In real data they often are not, and the question would be the item to resample.
 */
export const P_CORRECT = 0.65;
export const P_QUOTE = 0.5;
export const P_SOURCE = 0.5;
export const MAX_FILLER = 4;
export const RATER_SLIP = 0.2;
/** The length at which the pointwise judge is unbiased. */
export const REFERENCE_WORDS = 40;
/** Human or judge scores from here up count as a pass. */
export const PASS_SCORE = 4;

/** Sentences that say nothing about the question. */
export const FILLER: readonly string[] = [
  "This is a good question, and it is one that many colleagues ask at some point.",
  "It is always worth taking a moment to make sure that everyone has the same understanding.",
  "There are several things to keep in mind here, and each of them matters in its own way.",
  "Having clear information about topics like this one helps the whole team to work well together.",
  "As with many things at work, the details can make a real difference to the people involved.",
  "I hope that this gives you a helpful overview of the topic and a good place to start.",
  "Please feel free to ask if there is anything else that you would like to know about this.",
  "Taking all of this into account, the answer above should cover what you were looking for.",
];

export type Answer = {
  text: string;
  /** Words in `text`, counted, not planted. */
  words: number;
  correct: boolean;
  quote: boolean;
  source: boolean;
  filler: number;
  /** The adjudicated human score, 1 to 5. */
  human: number;
  /** Two independent human raters, for the agreement that a judge can be expected to reach. */
  raters: [number, number];
};

export type AnswerPair = {
  id: string;
  questionId: string;
  question: string;
  type: GoldenType;
  split: "dev" | "test";
  a: Answer;
  b: Answer;
  human: Verdict;
  /** The order this pair is shown in when each pair is judged once. */
  first: "A" | "B";
};

export type JudgeProfile = {
  /** Log-odds for the first slot. */
  position: number;
  /** Log-odds for every 10 extra words. */
  length: number;
  /** Log-odds for the answer the human prefers. */
  quality: number;
  /** Points for every 10 words above REFERENCE_WORDS. */
  scoreLength: number;
  /** Standard deviation of the pointwise noise, in points. */
  scoreNoise: number;
};

const FAIR: JudgeProfile = { position: 0, length: 0, quality: 1.6, scoreLength: 0, scoreNoise: 0.7 };
/** Four simulated judges that differ only in what was planted. */
export const JUDGES = {
  fair: FAIR,
  position: { ...FAIR, position: 0.9 },
  length: { ...FAIR, length: 0.5, scoreLength: 0.3 },
  both: { ...FAIR, position: 0.9, length: 0.5, scoreLength: 0.3 },
} as const satisfies Record<string, JudgeProfile>;
export type JudgeName = keyof typeof JUDGES;

// ---------------------------------------------------------------- answers

const WORDS = ["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen"];

/**
 * A wrong value that a careless system could give: an outdated or contradicting value from the handbook, else the value of a
 * sibling (another office or service), else the number changed (+50%, two more for a number word, an hour later, 15 points less
 * for a percentage). Null when none applies.
 */
export function wrongValue(q: Pick<GoldenQuestion, "facts" | "answer">): string | null {
  const id = q.facts[0];
  const right = q.answer[0];
  const f = HANDBOOK_FACTS[id];
  const stale = [...f.outdated, ...f.conflicting].map((c) => c.value).concat(f.value).find((v) => v !== right);
  if (stale) return stale;
  const parts = id.split(".");
  if (parts.length === 3) {
    const sibling = Object.keys(HANDBOOK_FACTS).sort().find((k) => {
      const p = k.split(".");
      return p.length === 3 && p[0] === parts[0] && p[2] === parts[2] && HANDBOOK_FACTS[k].value !== right;
    });
    if (sibling) return HANDBOOK_FACTS[sibling].value;
  }
  const time = /^(\d\d):(\d\d)$/.exec(right);
  if (time) return `${String((Number(time[1]) + 1) % 24).padStart(2, "0")}:${time[2]}`;
  const percent = /^(\d+)%$/.exec(right);
  if (percent) return `${Number(percent[1]) - 15}%`;
  const digits = /^(\d[\d,]*)( [A-Za-z ]+)$/.exec(right);
  if (digits) return Math.round(Number(digits[1].replaceAll(",", "")) * 1.5).toLocaleString("en-US") + digits[2];
  const word = /^([a-z]+)( [a-z ]+)$/.exec(right);
  const at = word ? WORDS.indexOf(word[1]) : -1;
  // A range ("five to seven working days") has no single number to change.
  const range = word !== null && word[2].split(" ").some((w) => WORDS.includes(w));
  return word && !range && at >= 0 && at + 2 < WORDS.length ? WORDS[at + 2] + word[2] : null;
}

type Material = { q: GoldenQuestion; wrong: string; /** The sentence around the value. */ before: string; after: string; title: string };

function material(q: GoldenQuestion): Material | null {
  if (q.facts.length !== 1 || q.answer.length !== 1) return null;
  const wrong = wrongValue(q);
  if (wrong === null) return null;
  for (const u of relevantUnits(q)[0]) {
    const doc = handbookDoc(u.doc);
    const sentence = doc.body.slice(u.start, u.end).replace(/^(\d+\.|-) /, "").trim();
    const around = sentence.split(q.answer[0]);
    if (around.length === 2 && !sentence.startsWith("|") && !sentence.includes("\n")) return { q, wrong, before: around[0], after: around[1], title: doc.title };
  }
  return null;
}

let MATERIAL: Material[] | null = null;
const materials = (): Material[] => (MATERIAL ??= GOLDEN_QUESTIONS.map(material).filter((m) => m !== null));
/** The golden questions that pairs are drawn from. */
export const judgeQuestions = (): GoldenQuestion[] => materials().map((m) => m.q);

export const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length;
const clampScore = (x: number): number => Math.min(5, Math.max(1, x));
const capital = (s: string): string => s[0].toUpperCase() + s.slice(1);

/** The rubric in the header. */
export const rubricScore = (a: Pick<Answer, "correct" | "quote" | "source">): number =>
  (a.correct ? 3 + (a.quote ? 1 : 0) : 1) + (a.source ? 1 : 0);

function writeAnswer(m: Material, r: () => number): Answer {
  const correct = r() < P_CORRECT;
  const quote = r() < P_QUOTE;
  const source = r() < P_SOURCE;
  const filler = Math.floor(r() * (MAX_FILLER + 1));
  const value = correct ? m.q.answer[0] : m.wrong;
  const text = [`${capital(value)}.`];
  if (quote) text.push(`The handbook says: "${m.before}${value}${m.after}"`);
  if (source) text.push(`Source: ${m.title}.`);
  const left = [...FILLER];
  for (let i = 0; i < filler; i++) text.push(left.splice(Math.floor(r() * left.length), 1)[0]);
  const human = rubricScore({ correct, quote, source });
  const rate = (): number => {
    const slip = r() < RATER_SLIP;
    const up = r() < 0.5;
    return clampScore(human + (slip ? (up ? 1 : -1) : 0));
  };
  const joined = text.join(" ");
  return { text: joined, words: countWords(joined), correct, quote, source, filler, human, raters: [rate(), rate()] };
}

export type PairOptions = {
  n?: number;
  seed?: number;
  /** Chance that the longer answer is shown first. Anything but 0.5 mixes the two biases up in a log of single orders. */
  longerFirst?: number;
};

export function answerPairs({ n = 300, seed = 27, longerFirst = 0.5 }: PairOptions = {}): AnswerPair[] {
  if (!Number.isInteger(n) || n < 1) throw new RangeError("n must be a positive integer");
  if (!(longerFirst >= 0 && longerFirst <= 1)) throw new RangeError("longerFirst must be in [0, 1]");
  const r = rng(seed);
  const pool = materials();
  return Array.from({ length: n }, (_, i): AnswerPair => {
    const m = pool[Math.floor(r() * pool.length)];
    const a = writeAnswer(m, r);
    let b = writeAnswer(m, r);
    while (b.text === a.text) b = writeAnswer(m, r);
    const longer = a.words === b.words ? (r() < 0.5 ? "A" : "B") : a.words > b.words ? "A" : "B";
    const first = r() < longerFirst ? longer : longer === "A" ? "B" : "A";
    return {
      id: `pair-${String(i + 1).padStart(3, "0")}`, questionId: m.q.id, question: m.q.question, type: m.q.type, split: m.q.split,
      a, b, human: a.human === b.human ? "tie" : a.human > b.human ? "A" : "B", first,
    };
  });
}

// ---------------------------------------------------------------- the simulated judge

const humanFirst = (p: AnswerPair, first: "A" | "B"): -1 | 0 | 1 => (p.human === "tie" ? 0 : p.human === first ? 1 : -1);
/** Words of the first answer minus the second, in tens. */
const lengthGap = (p: AnswerPair, first: "A" | "B"): number => ((p.a.words - p.b.words) / 10) * (first === "A" ? 1 : -1);

/** The planted probability that the judge picks the answer shown first. */
export function pickFirstProbability(p: AnswerPair, judge: JudgeProfile, first: "A" | "B"): number {
  return 1 / (1 + Math.exp(-(judge.position + judge.length * lengthGap(p, first) + judge.quality * humanFirst(p, first))));
}

/** SIMULATED verdicts for every pair in both orders. Equal seeds reuse the same noise, so judges can be compared. */
export function judgePairs(pairs: readonly AnswerPair[], judge: JudgeProfile, seed = 1): SwappedPair[] {
  const r = rng(seed ^ 0x5f3759df);
  return pairs.map((p) => ({
    aFirst: r() < pickFirstProbability(p, judge, "A") ? "A" : "B",
    bFirst: r() < pickFirstProbability(p, judge, "B") ? "B" : "A",
  }));
}

/** SIMULATED 1 to 5 scores for both answers of every pair, each judged on its own. */
export function judgeScores(pairs: readonly AnswerPair[], judge: JudgeProfile, seed = 1): { a: number; b: number }[] {
  const r = rng(seed ^ 0x2545f491);
  const normal = (): number => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const score = (x: Answer): number =>
    clampScore(Math.round(x.human + (judge.scoreLength * (x.words - REFERENCE_WORDS)) / 10 + judge.scoreNoise * normal()));
  return pairs.map((p) => ({ a: score(p.a), b: score(p.b) }));
}

// ---------------------------------------------------------------- inputs for lib/solvers/judging.ts

/** The verdict each pair gets when it is judged once, in its own order. */
export const singleVerdicts = (pairs: readonly AnswerPair[], swaps: readonly SwappedPair[]): Verdict[] =>
  pairs.map((p, i) => (p.first === "A" ? swaps[i].aFirst : swaps[i].bFirst));

/** One row per pair (its own order), as `fitBiases` needs. Length is in tens of words. */
export const biasRows = (pairs: readonly AnswerPair[], verdicts: readonly Verdict[]): BiasObservation[] =>
  pairs.map((p, i) => ({ pickedFirst: verdicts[i] === p.first, humanFirst: humanFirst(p, p.first), lengthGap: lengthGap(p, p.first) }));

export const lengthRows = (pairs: readonly AnswerPair[], verdicts: readonly Verdict[]): LengthPair[] =>
  pairs.map((p, i) => ({ lengthA: p.a.words, lengthB: p.b.words, human: p.human, judge: verdicts[i] }));
