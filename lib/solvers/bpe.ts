/**
 * Byte-pair encoding over characters (the Token Tundra tokenizer). Pure, no DOM.
 *
 * Rules (the Lab module `forge-bpe` uses exactly these, so its hidden tests can be computed here):
 * - Pre-tokenisation: the text is cut into pieces with / ?[a-z]+|[^a-z]/g, i.e. a word with its optional leading space,
 *   or any single other character (space, comma, period, newline). Concatenating the pieces gives the text back, and
 *   merges never cross a piece boundary, so a token never spans two words or glues punctuation to a word.
 * - Base vocabulary: the distinct characters of the training text in code-point order (ids 0..n-1). Merge i gets id n+i.
 * - Training: count adjacent token pairs over all pieces, weighted by how often each piece occurs. Merge the most frequent
 *   pair. Ties go to the pair whose left token string is smallest, then whose right token string is smallest (code-point
 *   order). Stop after `numMerges` merges, or when the best pair occurs fewer than `minFrequency` times.
 * - Applying a merge (a, b) to a piece scans left to right and replaces non-overlapping occurrences: "aaa" -> "aa" "a".
 * - Encoding a new text applies merges lowest rank first. That equals replaying the merges in training order, because a
 *   merge never creates a pair that has a lower rank than itself.
 */

export const PRETOKEN_RE = / ?[a-z]+|[^a-z]/g;

export type BpeModel = {
  /** Token strings, indexed by id: base characters first, then one entry per merge. */
  vocab: string[];
  /** Merges in rank order, as pairs of token ids. */
  merges: [number, number][];
};

export type BpeTrainOptions = {
  numMerges: number;
  /** A pair must occur at least this many times to be merged (default 2). */
  minFrequency?: number;
};

/** Cuts text into pre-tokenisation pieces; the pieces concatenate back to `text`. */
export function pretokenize(text: string): string[] {
  return text.match(PRETOKEN_RE) ?? [];
}

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Replaces non-overlapping (a, b) pairs left to right with `id`. Returns a new array. */
export function applyMerge(tokens: readonly number[], a: number, b: number, id: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (i + 1 < tokens.length && tokens[i] === a && tokens[i + 1] === b) {
      out.push(id);
      i++;
    } else out.push(tokens[i]);
  }
  return out;
}

/** Pair counts over weighted pieces. Key is "a,b". */
function pairCounts(words: readonly { tokens: number[]; count: number }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const w of words) {
    for (let i = 0; i + 1 < w.tokens.length; i++) {
      const key = `${w.tokens[i]},${w.tokens[i + 1]}`;
      counts.set(key, (counts.get(key) ?? 0) + w.count);
    }
  }
  return counts;
}

/** Trains merges on `text`. Deterministic: identical text and options always give an identical model. */
export function trainBpe(text: string, options: BpeTrainOptions): BpeModel {
  const { numMerges, minFrequency = 2 } = options;
  if (!Number.isInteger(numMerges) || numMerges < 0) throw new RangeError("numMerges must be a non-negative integer");
  if (!(minFrequency >= 1)) throw new RangeError("minFrequency must be at least 1");
  const vocab = [...new Set(text)].sort(cmp);
  const index = new Map(vocab.map((c, i) => [c, i]));
  const pieceCounts = new Map<string, number>();
  for (const p of pretokenize(text)) pieceCounts.set(p, (pieceCounts.get(p) ?? 0) + 1);
  const words = [...pieceCounts].map(([p, count]) => ({ tokens: [...p].map((c) => index.get(c)!), count }));
  const merges: [number, number][] = [];
  for (let m = 0; m < numMerges; m++) {
    let best: [number, number] | null = null;
    let bestCount = 0;
    for (const [key, count] of pairCounts(words)) {
      const [a, b] = key.split(",").map(Number) as [number, number];
      const better =
        count > bestCount ||
        (count === bestCount && best !== null && (cmp(vocab[a], vocab[best[0]]) || cmp(vocab[b], vocab[best[1]])) < 0);
      if (better) {
        best = [a, b];
        bestCount = count;
      }
    }
    if (best === null || bestCount < minFrequency) break;
    const id = vocab.length;
    vocab.push(vocab[best[0]] + vocab[best[1]]);
    merges.push(best);
    for (const w of words) w.tokens = applyMerge(w.tokens, best[0], best[1], id);
  }
  return { vocab, merges };
}

function baseIndex(model: BpeModel): Map<string, number> {
  const base = model.vocab.length - model.merges.length;
  return new Map(model.vocab.slice(0, base).map((c, i) => [c, i]));
}

/** Encodes one pre-tokenisation piece by applying the lowest-rank merge present until none applies. */
function encodePiece(piece: string, index: Map<string, number>, rank: Map<string, number>, base: number): number[] {
  let tokens = [...piece].map((c) => {
    const id = index.get(c);
    if (id === undefined) throw new RangeError(`character ${JSON.stringify(c)} is not in the tokenizer's base vocabulary`);
    return id;
  });
  for (;;) {
    let bestRank = Infinity;
    for (let i = 0; i + 1 < tokens.length; i++) {
      const r = rank.get(`${tokens[i]},${tokens[i + 1]}`);
      if (r !== undefined && r < bestRank) bestRank = r;
    }
    if (bestRank === Infinity) return tokens;
    tokens = applyMergeByRank(tokens, bestRank, rank, base);
  }
}

/** Merges every non-overlapping occurrence (left to right) of the pair with rank `r` into token base + r. */
function applyMergeByRank(tokens: number[], r: number, rank: Map<string, number>, base: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (i + 1 < tokens.length && rank.get(`${tokens[i]},${tokens[i + 1]}`) === r) {
      out.push(base + r);
      i++;
    } else out.push(tokens[i]);
  }
  return out;
}

/** Encodes text to token ids. Throws on a character outside the base vocabulary (there is no unknown token). */
export function encode(model: BpeModel, text: string): number[] {
  const index = baseIndex(model);
  const base = model.vocab.length - model.merges.length;
  const rank = new Map(model.merges.map(([a, b], r) => [`${a},${b}`, r]));
  const out: number[] = [];
  for (const piece of pretokenize(text)) out.push(...encodePiece(piece, index, rank, base));
  return out;
}

/** Decodes ids back to text by concatenating token strings. decode(encode(t)) === t for any t over the base vocabulary. */
export function decode(model: BpeModel, ids: readonly number[]): string {
  return ids
    .map((id) => {
      const s = model.vocab[id];
      if (s === undefined) throw new RangeError(`token id ${id} is out of range`);
      return s;
    })
    .join("");
}

/** Average characters per token: how much the tokenizer compresses this text (1 for a character tokenizer). */
export function charsPerToken(model: BpeModel, text: string): number {
  const n = encode(model, text).length;
  return n === 0 ? 0 : text.length / n;
}

/**
 * Price of a call billed per token. Prices are parameters (US dollars per million tokens), never constants here,
 * because real prices change every few months; content that quotes one must stamp its date.
 */
export function tokenCost(inputTokens: number, outputTokens: number, inputPerMillion: number, outputPerMillion: number): number {
  if (inputTokens < 0 || outputTokens < 0 || inputPerMillion < 0 || outputPerMillion < 0) throw new RangeError("negative input");
  return (inputTokens * inputPerMillion + outputTokens * outputPerMillion) / 1e6;
}
