// Semantic chunking for Retrieval Reef (CUR A2): cut a document where the text before and after a boundary is least alike
// according to an embedding. The embedding is passed in, so any model can drive it. Pure and deterministic.

import { cosineOrZero, lsaEmbed, lsaModel, tfidfModel } from "./denseRetrieval";
import { contentTokens, textUnits, wordCount, type Chunk, type SourceDoc, type Span } from "./retrieval";

export type Embed = (text: string) => ArrayLike<number>;

export interface SemanticOptions {
  /** Largest chunk in words. A single longer sentence or table row stays whole. */
  size: number;
  /** Sentences compared on each side of a boundary. One sentence alone is often too short to have a topic. */
  window?: number;
  /** Share of all boundaries in the collection that are cut because their similarity is lowest. 0 cuts only for size. */
  cutShare?: number;
}
export const SEMANTIC_DEFAULTS = { window: 2, cutShare: 0.25 } as const;

/**
 * Similarity across each boundary between neighbouring units, `null` where a cut makes no sense or nothing can be said: right
 * after a heading, or when one side has no direction (for example only words that the model never saw).
 */
export function boundarySimilarity(body: string, units: readonly Span[], embed: Embed, window: number): (number | null)[] {
  return units.slice(1).map((next, i) => {
    if (body[units[i].start] === "#") return null;
    const left = embed(body.slice(units[Math.max(0, i + 1 - window)].start, units[i].end));
    const right = embed(body.slice(next.start, units[Math.min(units.length, i + 1 + window) - 1].end));
    const flat = (v: ArrayLike<number>) => Array.from(v).every((x) => Math.abs(x) < 1e-12);
    return flat(left) || flat(right) ? null : cosineOrZero(left, right);
  });
}

/** Cut at the least similar boundaries of the whole collection, then keep cutting pieces that are above `size`. */
export function chunkSemantic(docs: readonly SourceDoc[], embed: Embed, options: SemanticOptions): Chunk[] {
  const { size, window, cutShare } = { ...SEMANTIC_DEFAULTS, ...options };
  if (!Number.isInteger(size) || size < 1) throw new RangeError("size must be a positive integer");
  if (!Number.isInteger(window) || window < 1) throw new RangeError("window must be a positive integer");
  if (!(cutShare >= 0 && cutShare <= 1)) throw new RangeError("cutShare must be between 0 and 1");
  const parts = docs.map((d) => {
    const units = textUnits(d.body);
    return { d, units, similarity: boundarySimilarity(d.body, units, embed, window) };
  });
  const known = parts.flatMap((p) => p.similarity.filter((s) => s !== null)).sort((a, b) => a - b);
  const cuts = Math.floor(cutShare * known.length);
  const threshold = cuts > 0 ? known[cuts - 1] : -Infinity;

  return parts.flatMap(({ d, units, similarity }) => {
    const words = units.map((u) => wordCount(d.body.slice(u.start, u.end)));
    // Units from..to-1. Boundary i lies between units i and i + 1.
    const split = (from: number, to: number): Span[] => {
      const total = words.slice(from, to).reduce((s, n) => s + n, 0);
      if (to - from === 1 || total <= size) return [{ start: units[from].start, end: units[to - 1].end }];
      // The least similar boundary; ties and boundaries without a similarity go to the one nearest the middle.
      const middle = (i: number) => Math.abs(words.slice(from, i + 1).reduce((s, n) => s + n, 0) - total / 2);
      const heading = (i: number) => Number(d.body[units[i].start] === "#");
      let best = from;
      for (let i = from + 1; i < to - 1; i++) {
        const order = heading(i) - heading(best) || (similarity[i] ?? 1) - (similarity[best] ?? 1) || middle(i) - middle(best);
        if (order < 0) best = i;
      }
      return [...split(from, best + 1), ...split(best + 1, to)];
    };
    const out: Span[] = [];
    let from = 0;
    for (let i = 0; i < units.length; i++) {
      const s = similarity[i];
      if (i < units.length - 1 && (s === null || s > threshold)) continue;
      out.push(...split(from, i + 1));
      from = i + 1;
    }
    return out.map((s) => ({ doc: d.id, start: s.start, end: s.end, text: d.body.slice(s.start, s.end), context: "" }));
  });
}

/**
 * LSA fitted on whole documents, the only units that exist before chunking. Words are related if they occur in the same
 * documents, so it knows nothing beyond this collection.
 */
export function documentEmbedder(docs: readonly SourceDoc[], dims = 100): Embed {
  const model = lsaModel(tfidfModel(docs.map((d) => contentTokens(`${d.title}\n${d.body}`))), dims);
  return (text) => lsaEmbed(model, contentTokens(text));
}
