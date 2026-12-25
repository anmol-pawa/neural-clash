// Lexical retrieval solvers for Retrieval Reef (CUR A2): four chunkers that keep exact character offsets, a tokenizer, BM25
// with a per-term explanation, and ranking metrics that count facts instead of chunks, so that pipelines with different
// chunk sizes can be compared on one answer key.
// Pure and deterministic. Sizes are in whitespace-separated words, a stand-in for tokens that needs no tokenizer.

// ---------------------------------------------------------------- text units

export interface Span {
  start: number;
  end: number;
}

export interface Chunk extends Span {
  /** Index of the chunk's document in the list given to the chunker, or the caller's own id. */
  doc: string;
  /** `body.slice(start, end)`: what the model would be shown. */
  text: string;
  /** Extra text that is indexed with the chunk but is not part of its span: a title, a heading, a table's header row. */
  context: string;
}

export const wordCount = (s: string): number => s.match(/\S+/g)?.length ?? 0;

/** Trim whitespace off both ends of a span; null if nothing is left. */
function trimSpan(body: string, start: number, end: number): Span | null {
  while (start < end && /\s/.test(body[start])) start++;
  while (end > start && /\s/.test(body[end - 1])) end--;
  return start < end ? { start, end } : null;
}

/**
 * Sentences, headings, list items and table rows. A line break always ends a unit; inside a line, a unit ends at `.`, `!` or
 * `?` followed by a space and a capital letter, digit or backtick. A list marker ("1. ") is not a sentence. Deliberately
 * simple: abbreviations such as "Dr. Osei" would be split.
 */
export function textUnits(body: string): Span[] {
  const out: Span[] = [];
  let line = 0;
  while (line <= body.length) {
    const nl = body.indexOf("\n", line);
    const stop = nl < 0 ? body.length : nl;
    const marker = /^\s*\d+\.\s+/.exec(body.slice(line, stop))?.[0].length ?? 0;
    let from = line;
    for (const m of body.slice(line + marker, stop).matchAll(/[.!?]["')\]]*\s+(?=["'(\[]?[A-Z0-9`])/g)) {
      const cut = line + marker + m.index + m[0].length;
      const s = trimSpan(body, from, cut);
      if (s) out.push(s);
      from = cut;
    }
    const s = trimSpan(body, from, stop);
    if (s) out.push(s);
    line = stop + 1;
  }
  return out;
}

// ---------------------------------------------------------------- chunkers

export interface SourceDoc {
  id: string;
  title: string;
  body: string;
}

function checkSize(size: number, overlap: number): void {
  if (!Number.isInteger(size) || size < 1) throw new RangeError("size must be a positive integer");
  if (!Number.isInteger(overlap) || overlap < 0 || overlap >= size) throw new RangeError("overlap must be an integer in [0, size)");
}

const make = (d: SourceDoc, s: Span, context = ""): Chunk => ({ doc: d.id, start: s.start, end: s.end, text: d.body.slice(s.start, s.end), context });

/** Windows of `size` words that advance by `size - overlap`. Cuts anywhere, including inside a sentence or a table row. */
export function chunkFixed(d: SourceDoc, size: number, overlap = 0): Chunk[] {
  checkSize(size, overlap);
  const words = [...d.body.matchAll(/\S+/g)].map((m) => ({ start: m.index, end: m.index + m[0].length }));
  const out: Chunk[] = [];
  for (let i = 0; i < words.length; i += size - overlap) {
    const last = Math.min(i + size, words.length);
    out.push(make(d, { start: words[i].start, end: words[last - 1].end }));
    if (last === words.length) break;
  }
  return out;
}

/** Pack consecutive spans greedily into groups of at most `size` words. A single span above `size` becomes its own group. */
function pack(body: string, spans: readonly Span[], size: number): Span[] {
  const out: Span[] = [];
  let words = 0;
  for (const s of spans) {
    const n = wordCount(body.slice(s.start, s.end));
    if (out.length > 0 && words + n <= size) {
      out[out.length - 1].end = s.end;
      words += n;
    } else {
      out.push({ ...s });
      words = n;
    }
  }
  return out;
}

/** Whole sentences (and list items, rows, headings) packed up to `size` words. Never cuts a unit, so one may exceed `size`. */
export function chunkSentences(d: SourceDoc, size: number): Chunk[] {
  checkSize(size, 0);
  return pack(d.body, textUnits(d.body), size).map((s) => make(d, s));
}

/**
 * Split at the coarsest separator first (section, then paragraph, then line, then sentence) and go finer only for pieces that
 * are still too long. Small neighbours are merged back up to `size` within their parent.
 */
export function chunkRecursive(d: SourceDoc, size: number): Chunk[] {
  checkSize(size, 0);
  const separators = [/\n(?=## )/g, /\n\n+/g, /\n/g];
  const split = (s: Span, level: number): Span[] => {
    if (wordCount(d.body.slice(s.start, s.end)) <= size) return [s];
    if (level === separators.length) {
      return pack(d.body, textUnits(d.body.slice(s.start, s.end)).map((u) => ({ start: u.start + s.start, end: u.end + s.start })), size);
    }
    const parts: Span[] = [];
    let from = s.start;
    for (const m of d.body.slice(s.start, s.end).matchAll(separators[level])) {
      const p = trimSpan(d.body, from, s.start + m.index);
      if (p) parts.push(p);
      from = s.start + m.index + m[0].length;
    }
    const p = trimSpan(d.body, from, s.end);
    if (p) parts.push(p);
    return pack(d.body, parts.flatMap((q) => split(q, level + 1)), size);
  };
  const whole = trimSpan(d.body, 0, d.body.length);
  return whole ? split(whole, 0).map((s) => make(d, s)) : [];
}

/**
 * One chunk per `##` section. The document title and the heading travel as context. A section above `size` words is split at
 * unit boundaries, and each piece that starts inside a table carries the table's header row as context.
 */
export function chunkStructure(d: SourceDoc, size: number): Chunk[] {
  checkSize(size, 0);
  const cuts = [0, ...[...d.body.matchAll(/^## .+$/gm)].map((m) => m.index).filter((i) => i > 0), d.body.length];
  return cuts.slice(1).flatMap((end, i) => {
    const section = trimSpan(d.body, cuts[i], end);
    if (!section) return [];
    const text = d.body.slice(section.start, section.end);
    if (wordCount(text) <= size) return [make(d, section, d.title)];
    const heading = /^## (.+)/.exec(text)?.[1] ?? "";
    const units = textUnits(text).map((u) => ({ start: u.start + section.start, end: u.end + section.start }));
    return pack(d.body, units, size).map((s) => {
      const at = units.findIndex((u) => u.start === s.start);
      const isRow = (k: number) => k >= 0 && d.body[units[k].start] === "|";
      let first = at;
      while (isRow(first) && isRow(first - 1)) first--;
      const header = isRow(at) && first < at ? d.body.slice(units[first].start, units[first].end) : "";
      return make(d, s, [d.title, s.start === section.start ? "" : heading, header].filter(Boolean).join("\n"));
    });
  });
}

/** The same chunks with the document's title added to each context that lacks it. */
export function withTitles(chunks: readonly Chunk[], docs: readonly SourceDoc[]): Chunk[] {
  const title = new Map(docs.map((d) => [d.id, d.title]));
  return chunks.map((c) => {
    const t = title.get(c.doc);
    if (t === undefined) throw new Error(`no document "${c.doc}"`);
    return c.context.split("\n")[0] === t ? c : { ...c, context: [t, c.context].filter(Boolean).join("\n") };
  });
}

/** The text a retriever indexes: the context, then the chunk. */
export const indexedText = (c: Chunk): string => (c.context ? `${c.context}\n${c.text}` : c.text);

// ---------------------------------------------------------------- tokenizer

const STOP = new Set(("a about after all am an and any are as at be because been before by can could did do does during each every for from " +
  "get gets had has have here how i if in into is it its just like may me more most much many must my need no nobody not of off on once one " +
  "or our out over own s same should so some someone still such t than that the their them then there these they this those to too under " +
  "until up us was we were what when where whether which while who will with within without would you your").split(" "));

/** Lowercase content words in order, repeats kept, with common endings removed ("releases" and "release" match). Crude. */
export function contentTokens(text: string): string[] {
  const words = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return words.filter((w) => !STOP.has(w)).map((w) => (w.length > 4 ? w.replace(/(?:ies|es|s|ed|ing|e|y)$/, "") : w.replace(/s$/, "")));
}

// ---------------------------------------------------------------- BM25

export interface Bm25Params {
  /** Term-frequency saturation: 0 ignores repeats, large values approach a raw count. */
  k1: number;
  /** Length normalisation: 0 none, 1 full. */
  b: number;
}
export const BM25_DEFAULTS: Readonly<Bm25Params> = { k1: 1.2, b: 0.75 };

export interface Bm25Index extends Bm25Params {
  /** Term -> [document index, term frequency], by document index. */
  postings: ReadonlyMap<string, readonly (readonly [number, number])[]>;
  lengths: readonly number[];
  avgLength: number;
}

export function bm25Index(docs: readonly (readonly string[])[], params: Partial<Bm25Params> = {}): Bm25Index {
  const { k1, b } = { ...BM25_DEFAULTS, ...params };
  if (!(k1 >= 0) || !(b >= 0 && b <= 1)) throw new RangeError("need k1 >= 0 and 0 <= b <= 1");
  const postings = new Map<string, [number, number][]>();
  docs.forEach((tokens, i) => {
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const [t, n] of tf) {
      const list = postings.get(t);
      if (list) list.push([i, n]);
      else postings.set(t, [[i, n]]);
    }
  });
  const lengths = docs.map((d) => d.length);
  return { k1, b, postings, lengths, avgLength: lengths.length ? lengths.reduce((x, y) => x + y, 0) / lengths.length : 0 };
}

/** ln(1 + (N - df + 0.5) / (df + 0.5)): the variant that never goes negative, even for a term in every document. */
export function bm25Idf(n: number, df: number): number {
  if (df < 0 || df > n) throw new RangeError("need 0 <= df <= n");
  return Math.log(1 + (n - df + 0.5) / (df + 0.5));
}

/** The term-frequency factor: rises from 0 towards k1 + 1, more slowly in documents longer than average. */
export function bm25Tf(tf: number, length: number, avgLength: number, { k1, b }: Bm25Params = BM25_DEFAULTS): number {
  if (tf === 0) return 0;
  return (tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * length) / avgLength));
}

/** Score of every document. A term repeated in the query counts once per occurrence. */
export function bm25Scores(index: Bm25Index, query: readonly string[]): number[] {
  const scores = new Array<number>(index.lengths.length).fill(0);
  for (const t of query) {
    const list = index.postings.get(t);
    if (!list) continue;
    const idf = bm25Idf(index.lengths.length, list.length);
    for (const [d, tf] of list) scores[d] += idf * bm25Tf(tf, index.lengths[d], index.avgLength, index);
  }
  return scores;
}

export interface TermScore {
  term: string;
  tf: number;
  df: number;
  idf: number;
  score: number;
}

/** Why a document got its score: one row per query token, in query order. The rows sum to the score. */
export function bm25Explain(index: Bm25Index, query: readonly string[], doc: number): TermScore[] {
  if (!(doc in index.lengths)) throw new RangeError(`no document ${doc}`);
  return query.map((term) => {
    const list = index.postings.get(term) ?? [];
    const tf = list.find(([d]) => d === doc)?.[1] ?? 0;
    const idf = bm25Idf(index.lengths.length, list.length);
    return { term, tf, df: list.length, idf, score: idf * bm25Tf(tf, index.lengths[doc], index.avgLength, index) };
  });
}

/** Indices with a positive score, best first; ties go to the lower index. Documents that match nothing are not results. */
export function rankPositive(scores: readonly number[]): number[] {
  return scores.map((_, i) => i).filter((i) => scores[i] > 0).sort((a, b) => scores[b] - scores[a] || a - b);
}

// ---------------------------------------------------------------- metrics over facts

/**
 * Which needed facts each chunk states. `facts[f]` lists the places where fact f is stated; a chunk states it if it contains
 * one of those places whole. Returns, per chunk, the fact numbers in ascending order.
 */
export function factsPerChunk(chunks: readonly Pick<Chunk, "doc" | "start" | "end">[], facts: readonly (readonly (Span & { doc: string })[])[]): number[][] {
  return chunks.map((c) => facts.flatMap((places, f) => (places.some((p) => p.doc === c.doc && c.start <= p.start && p.end <= c.end) ? [f] : [])));
}

export interface FactMetrics {
  /** Share of the needed facts stated in the top k. */
  recall: number;
  /** 1 if every needed fact is there: could the question be answered at all? */
  complete: number;
  /** 1 / rank of the first chunk that states any needed fact, over the whole ranking (not cut at k); 0 if there is none. */
  reciprocalRank: number;
  /** nDCG@k where a chunk earns one point per fact not already seen above it, so a repeat earns nothing. */
  ndcg: number;
  /** Per missing fact: "cut" if no chunk in the index states it whole, "missed" if one does but it is not in the top k. */
  lost: ("cut" | "missed")[];
}

/**
 * Score one ranking. `ranked` holds chunk indices, best first; `stated` comes from `factsPerChunk` over the whole index. The
 * ideal ranking picks the chunk with the most new facts each time (greedy, as for alpha-nDCG). A fact that chunking cut in two
 * still counts in the ideal, one point at the next rank, so a bad chunker cannot raise its own nDCG.
 */
export function factMetrics(ranked: readonly number[], stated: readonly (readonly number[])[], factCount: number, k: number): FactMetrics {
  if (factCount < 1) throw new RangeError("metrics are undefined for a question that needs no fact");
  if (!Number.isInteger(k) || k < 1) throw new RangeError("k must be a positive integer");
  const discount = (i: number) => 1 / Math.log2(i + 2);
  const seen = new Set<number>();
  let dcg = 0;
  ranked.slice(0, k).forEach((c, i) => {
    const fresh = stated[c].filter((f) => !seen.has(f));
    fresh.forEach((f) => seen.add(f));
    dcg += fresh.length * discount(i);
  });
  const first = ranked.findIndex((c) => stated[c].length > 0);

  const whole = new Set(stated.flat());
  const left = new Set(whole);
  const gains: number[] = [];
  while (left.size > 0) {
    const best = stated.reduce<readonly number[]>((a, s) => {
      const n = s.filter((f) => left.has(f));
      return n.length > a.length ? n : a;
    }, []);
    best.forEach((f) => left.delete(f));
    gains.push(best.length);
  }
  for (let f = whole.size; f < factCount; f++) gains.push(1);
  const ideal = gains.slice(0, k).reduce((s, g, i) => s + g * discount(i), 0);

  const lost: FactMetrics["lost"] = [];
  for (let f = 0; f < factCount; f++) if (!seen.has(f)) lost.push(whole.has(f) ? "missed" : "cut");
  return { recall: seen.size / factCount, complete: Number(seen.size === factCount), reciprocalRank: first < 0 ? 0 : 1 / (first + 1), ndcg: dcg / ideal, lost };
}

/** How many of the top results fit in `budget` words, taking them in order and stopping at the first that does not fit. */
export function fitBudget(ranked: readonly number[], sizes: readonly number[], budget: number): number {
  let used = 0;
  for (let i = 0; i < ranked.length; i++) {
    used += sizes[ranked[i]];
    if (used > budget) return i;
  }
  return ranked.length;
}
