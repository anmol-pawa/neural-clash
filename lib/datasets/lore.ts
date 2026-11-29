import lore from "@/content/datasets/lore.json";

/**
 * The Lore Corpus: original in-repo text for the Token Tundra labs (BPE training, the tiny language model). The text and
 * its documented generating process live in `scripts/data/gen-lore.mjs` -> `content/datasets/lore.json`; this module adds
 * the character vocabulary and the n-gram baselines the tiny LM has to beat. Pure logic, no DOM.
 */
export type LoreSplit = "train" | "val" | "test";
export const LORE_SPLITS: readonly LoreSplit[] = ["train", "val", "test"];

export const LORE_ALPHABET: string = lore.alphabet;
export const LORE_PROCESS: string = lore.process;
export const LORE_TALES: Record<LoreSplit, number> = lore.tales;

export function loreText(split: LoreSplit): string {
  return lore[split];
}

/** The tales of a split (one per line). */
export function loreTales(split: LoreSplit): string[] {
  return lore[split].split("\n").filter((t) => t.length > 0);
}

const INDEX = new Map([...LORE_ALPHABET].map((c, i) => [c, i]));

/** Character ids under the fixed 30-symbol alphabet. Throws on a character outside it. */
export function encodeChars(text: string): Int32Array {
  const out = new Int32Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const id = INDEX.get(text[i]);
    if (id === undefined) throw new Error(`character ${JSON.stringify(text[i])} is not in the Lore alphabet`);
    out[i] = id;
  }
  return out;
}

export function decodeChars(ids: ArrayLike<number>): string {
  let s = "";
  for (let i = 0; i < ids.length; i++) s += LORE_ALPHABET[ids[i]];
  return s;
}

export type NgramScore = {
  /** Average negative log-likelihood per character, in nats. */
  nll: number;
  /** exp(nll): the effective number of equally likely next characters. */
  perplexity: number;
  /** nll / ln 2. */
  bitsPerChar: number;
};

/**
 * Character n-gram language model with add-k smoothing over the fixed alphabet, fit on `train` and scored on `evalText`.
 * The first n-1 characters of `evalText` use a context padded with newlines (the tale separator), so every character is
 * scored. n = 1 is the unigram model; n = 0 is the uniform model (perplexity = alphabet size). These are the baselines a
 * learned model must beat; they are computed, never typed.
 */
export function ngramScore(train: string, evalText: string, n: number, k = 0.1): NgramScore {
  const V = LORE_ALPHABET.length;
  if (n === 0) {
    const nll = Math.log(V);
    return { nll, perplexity: V, bitsPerChar: nll / Math.LN2 };
  }
  if (!(k > 0)) throw new Error("add-k smoothing needs k > 0");
  const pad = "\n".repeat(n - 1);
  const counts = new Map<string, Float64Array>();
  const tr = pad + train;
  for (let i = n - 1; i < tr.length; i++) {
    const ctx = tr.slice(i - n + 1, i);
    let row = counts.get(ctx);
    if (!row) counts.set(ctx, (row = new Float64Array(V)));
    row[INDEX.get(tr[i])!] += 1;
  }
  const ev = pad + evalText;
  let total = 0;
  for (let i = n - 1; i < ev.length; i++) {
    const row = counts.get(ev.slice(i - n + 1, i));
    const c = row ? row[INDEX.get(ev[i])!] : 0;
    let sum = 0;
    if (row) for (let j = 0; j < V; j++) sum += row[j];
    total -= Math.log((c + k) / (sum + k * V));
  }
  const nll = total / evalText.length;
  return { nll, perplexity: Math.exp(nll), bitsPerChar: nll / Math.LN2 };
}
