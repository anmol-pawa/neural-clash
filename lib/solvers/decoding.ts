/**
 * Decoding solvers: turning a model's next-token logits into text. Pure, no DOM.
 *
 * Conventions shared with the Lab module `forge-sampling` (so its hidden tests can be computed here):
 * - Ties in any ranking go to the lower token id (greedy argmax, top-k, top-p ordering).
 * - Sampling uses inverse-CDF with a uniform u in [0, 1): the first id whose cumulative probability exceeds u.
 * - Order of operations in `sampleNext`: repetition penalty on logits -> temperature -> softmax -> top-k -> top-p.
 * - Beam scores are summed natural-log probabilities; a finished hypothesis is ranked by score / length^alpha.
 */
import { logSumExp, softmax, type Vec } from "./math";

/** A language model as a function: token prefix -> next-token logits over the vocabulary. */
export type NextLogits = (prefix: readonly number[]) => Vec;

/** Index of the largest value; ties go to the lowest index. */
export function argmax(x: Vec): number {
  if (x.length === 0) throw new RangeError("argmax of an empty vector");
  let best = 0;
  for (let i = 1; i < x.length; i++) if (x[i] > x[best]) best = i;
  return best;
}

export function logSoftmax(logits: Vec): number[] {
  const l = logSumExp(logits);
  return logits.map((v) => v - l);
}

/** softmax(logits / T). T must be > 0; T -> 0 approaches greedy, T -> infinity approaches uniform. */
export function temperatureProbs(logits: Vec, temperature: number): number[] {
  if (!(temperature > 0)) throw new RangeError("temperature must be > 0 (use greedy for T = 0)");
  return softmax(logits.map((v) => v / temperature));
}

/** Ids sorted by probability, highest first; equal probabilities keep the lower id first. */
function rankIds(probs: Vec): number[] {
  return probs.map((_, i) => i).sort((a, b) => probs[b] - probs[a] || a - b);
}

function renormalise(probs: Vec, keep: ReadonlySet<number>): number[] {
  let total = 0;
  for (const i of keep) total += probs[i];
  if (!(total > 0)) throw new RangeError("nothing left to sample after filtering");
  return probs.map((p, i) => (keep.has(i) ? p / total : 0));
}

/** Keeps the k most likely ids (ties to the lower id) and renormalises. k >= vocabulary size keeps everything. */
export function topK(probs: Vec, k: number): number[] {
  if (!Number.isInteger(k) || k < 1) throw new RangeError("k must be a positive integer");
  return renormalise(probs, new Set(rankIds(probs).slice(0, k)));
}

/**
 * Nucleus (top-p) filtering: keeps the smallest set of most-likely ids whose total probability reaches p, including
 * the id that crosses the threshold, and renormalises. p = 1 keeps every id with non-zero probability.
 */
export function topP(probs: Vec, p: number): number[] {
  if (!(p > 0 && p <= 1)) throw new RangeError("p must be in (0, 1]");
  const keep = new Set<number>();
  let cum = 0;
  for (const i of rankIds(probs)) {
    if (probs[i] <= 0) break;
    keep.add(i);
    cum += probs[i];
    if (cum >= p - 1e-12) break;
  }
  return renormalise(probs, keep);
}

/**
 * Multiplicative repetition penalty (the CTRL paper's form, as most open-source generation libraries implement it):
 * for every id already generated, a positive logit is divided by `penalty` and a negative one multiplied by it, so the
 * id always becomes less likely. penalty = 1 is a no-op. Each id is penalised once however often it appeared.
 */
export function repetitionPenalty(logits: Vec, previous: readonly number[], penalty: number): number[] {
  if (!(penalty > 0)) throw new RangeError("penalty must be > 0");
  const seen = new Set(previous);
  return logits.map((v, i) => (seen.has(i) ? (v > 0 ? v / penalty : v * penalty) : v));
}

/**
 * Additive frequency and presence penalties (the form several hosted LLM APIs expose):
 * logit_i - frequency * count_i - presence * [count_i > 0]. Unlike the multiplicative penalty, frequency grows with
 * every repeat.
 */
export function frequencyPresencePenalty(logits: Vec, previous: readonly number[], frequency: number, presence: number): number[] {
  const counts = new Map<number, number>();
  for (const t of previous) counts.set(t, (counts.get(t) ?? 0) + 1);
  return logits.map((v, i) => {
    const c = counts.get(i) ?? 0;
    return v - frequency * c - (c > 0 ? presence : 0);
  });
}

/** Inverse-CDF draw: the first id whose cumulative probability exceeds u (u in [0, 1)). Zero-probability ids never win. */
export function sampleIndex(probs: Vec, u: number): number {
  if (!(u >= 0 && u < 1)) throw new RangeError("u must be in [0, 1)");
  let cum = 0;
  let last = -1;
  for (let i = 0; i < probs.length; i++) {
    if (probs[i] <= 0) continue;
    cum += probs[i];
    last = i;
    if (u < cum) return i;
  }
  if (last < 0) throw new RangeError("all probabilities are zero");
  return last; // u landed in the rounding gap just below 1
}

export type SampleOptions = {
  /** Default 1. 0 means greedy (argmax after the penalty). */
  temperature?: number;
  topK?: number;
  topP?: number;
  /** Multiplicative repetition penalty over `previous`; default 1 (off). */
  repetitionPenalty?: number;
};

/** The final next-token distribution after penalty, temperature, top-k and top-p (in that order). */
export function nextTokenProbs(logits: Vec, previous: readonly number[], options: SampleOptions = {}): number[] {
  const { temperature = 1, topK: k, topP: p, repetitionPenalty: rp = 1 } = options;
  const z = rp === 1 ? [...logits] : repetitionPenalty(logits, previous, rp);
  let probs: number[];
  if (temperature === 0) {
    const best = argmax(z);
    probs = z.map((_, i) => (i === best ? 1 : 0));
  } else probs = temperatureProbs(z, temperature);
  if (k !== undefined) probs = topK(probs, k);
  if (p !== undefined) probs = topP(probs, p);
  return probs;
}

/** One sampled next id, using uniform u in [0, 1). */
export function sampleNext(logits: Vec, previous: readonly number[], u: number, options: SampleOptions = {}): number {
  return sampleIndex(nextTokenProbs(logits, previous, options), u);
}

export type GenerateOptions = SampleOptions & {
  maxNewTokens: number;
  /** Generation stops after emitting this id (it is included in the output). */
  eos?: number;
  /** Source of uniforms in [0, 1); required unless temperature is 0. */
  random?: () => number;
};

/** Autoregressive generation. Returns only the new ids. The repetition penalty sees prompt + generated ids. */
export function generate(model: NextLogits, prompt: readonly number[], options: GenerateOptions): number[] {
  const { maxNewTokens, eos, random, ...sample } = options;
  const greedy = sample.temperature === 0;
  if (!greedy && !random) throw new RangeError("sampling needs a random source; pass temperature: 0 for greedy");
  const seq = [...prompt];
  const out: number[] = [];
  for (let step = 0; step < maxNewTokens; step++) {
    const id = sampleNext(model(seq), seq, greedy ? 0 : random!(), sample);
    seq.push(id);
    out.push(id);
    if (id === eos) break;
  }
  return out;
}

/** Greedy decoding: argmax at every step. */
export function greedyDecode(model: NextLogits, prompt: readonly number[], maxNewTokens: number, eos?: number): number[] {
  return generate(model, prompt, { maxNewTokens, eos, temperature: 0 });
}

export type Beam = { tokens: number[]; logProb: number; finished: boolean };

export type BeamOptions = {
  beamWidth: number;
  maxNewTokens: number;
  eos?: number;
  /** Length-normalisation exponent: hypotheses are ranked by logProb / length^alpha. 0 (default) means raw logProb. */
  lengthPenalty?: number;
};

const beamScore = (b: Beam, alpha: number): number => (alpha === 0 ? b.logProb : b.logProb / Math.pow(Math.max(1, b.tokens.length), alpha));

/** Lexicographic comparison of id sequences, the last tie-break so beam search is deterministic. */
function cmpSeq(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}

/**
 * Beam search. Each step expands every live beam by every id, keeps the `beamWidth` best candidates by summed log
 * probability (ties: lexicographically smaller sequence), and retires a candidate that ends in `eos`. Search stops
 * when no beam is live or after `maxNewTokens` steps. Returns all hypotheses (finished and live), best first by
 * length-normalised score. beamWidth = 1 is greedy decoding.
 */
export function beamSearch(model: NextLogits, prompt: readonly number[], options: BeamOptions): Beam[] {
  const { beamWidth, maxNewTokens, eos, lengthPenalty = 0 } = options;
  if (!Number.isInteger(beamWidth) || beamWidth < 1) throw new RangeError("beamWidth must be a positive integer");
  let live: Beam[] = [{ tokens: [], logProb: 0, finished: false }];
  const finished: Beam[] = [];
  for (let step = 0; step < maxNewTokens && live.length > 0; step++) {
    const candidates: Beam[] = [];
    for (const beam of live) {
      const lp = logSoftmax(model([...prompt, ...beam.tokens]));
      lp.forEach((v, id) => {
        if (v === -Infinity) return;
        candidates.push({ tokens: [...beam.tokens, id], logProb: beam.logProb + v, finished: id === eos });
      });
    }
    candidates.sort((a, b) => b.logProb - a.logProb || cmpSeq(a.tokens, b.tokens));
    live = [];
    for (const c of candidates.slice(0, beamWidth)) (c.finished ? finished : live).push(c);
  }
  return [...finished, ...live].sort((a, b) => beamScore(b, lengthPenalty) - beamScore(a, lengthPenalty) || cmpSeq(a.tokens, b.tokens));
}

/**
 * Teacher-forced scoring: the natural-log probability the model gives each token of `tokens` from index `start` on,
 * conditioned on the true prefix (not on the model's own guesses).
 */
export function tokenLogProbs(model: NextLogits, tokens: readonly number[], start = 1): number[] {
  if (start < 0 || start > tokens.length) throw new RangeError("start out of range");
  const out: number[] = [];
  for (let i = start; i < tokens.length; i++) out.push(logSoftmax(model(tokens.slice(0, i)))[tokens[i]]);
  return out;
}

/** exp(mean negative log-likelihood): the effective number of equally likely next tokens. */
export function perplexity(logProbs: readonly number[]): number {
  if (logProbs.length === 0) throw new RangeError("perplexity of zero tokens");
  let s = 0;
  for (const v of logProbs) s += v;
  return Math.exp(-s / logProbs.length);
}

/**
 * Perplexity per token is not comparable across tokenizers. Converting to bits per character fixes the unit:
 * total NLL (nats) / characters / ln 2.
 */
export function bitsPerChar(logProbs: readonly number[], numChars: number): number {
  if (!(numChars > 0)) throw new RangeError("numChars must be > 0");
  let s = 0;
  for (const v of logProbs) s -= v;
  return s / numChars / Math.LN2;
}
