// Dense, hybrid and reranking solvers for Retrieval Reef (CUR A2): TF-IDF vectors, LSA embeddings (a truncated SVD of the
// TF-IDF matrix) with query fold-in, cosine ranking, reciprocal rank fusion, and a small feature-based reranker trained on
// pairs. Lexical parts (tokenizer, BM25) are in `retrieval.ts`. Pure and deterministic.

import { bm25Idf, contentTokens, textUnits, type Bm25Index, type Chunk } from "./retrieval";

// ---------------------------------------------------------------- TF-IDF

/** Term id -> weight, unit length unless it is empty. */
export type SparseVector = ReadonlyMap<number, number>;

export interface TfidfModel {
  /** Term -> column, in order of first appearance. */
  vocabulary: ReadonlyMap<string, number>;
  idf: readonly number[];
  rows: readonly SparseVector[];
}

/** (1 + ln tf) x idf, scaled to unit length. Terms the model never saw are dropped, so the result can be empty. */
export function tfidfVector(model: Pick<TfidfModel, "vocabulary" | "idf">, tokens: readonly string[]): SparseVector {
  const tf = new Map<number, number>();
  for (const t of tokens) {
    const j = model.vocabulary.get(t);
    if (j !== undefined) tf.set(j, (tf.get(j) ?? 0) + 1);
  }
  let sq = 0;
  for (const [j, n] of tf) {
    const w = (1 + Math.log(n)) * model.idf[j];
    tf.set(j, w);
    sq += w * w;
  }
  for (const [j, w] of tf) tf.set(j, w / Math.sqrt(sq));
  return tf;
}

/** Smoothed idf, ln((1 + N) / (1 + df)) + 1, so a term in every document keeps some weight. */
export function tfidfModel(docs: readonly (readonly string[])[]): TfidfModel {
  const vocabulary = new Map<string, number>();
  const df: number[] = [];
  for (const d of docs) for (const t of new Set(d)) {
    const j = vocabulary.get(t);
    if (j === undefined) {
      vocabulary.set(t, df.length);
      df.push(1);
    } else df[j]++;
  }
  const idf = df.map((n) => Math.log((1 + docs.length) / (1 + n)) + 1);
  return { vocabulary, idf, rows: docs.map((d) => tfidfVector({ vocabulary, idf }, d)) };
}

export function sparseDot(a: SparseVector, b: SparseVector): number {
  if (a.size > b.size) [a, b] = [b, a];
  let s = 0;
  for (const [j, w] of a) s += w * (b.get(j) ?? 0);
  return s;
}

/** Cosine of the query with every row: a dot product, because all vectors have unit length. */
export const tfidfScores = (model: TfidfModel, query: readonly string[]): number[] => {
  const q = tfidfVector(model, query);
  return model.rows.map((r) => sparseDot(q, r));
};

// ---------------------------------------------------------------- symmetric eigenproblem

/**
 * All eigenvalues (descending) and unit eigenvectors of a symmetric matrix, by Householder reduction to tridiagonal form and
 * implicit QL. `vectors[i]` belongs to `values[i]`. O(n^3): about a second for n = 600.
 */
export function eigSym(matrix: readonly ArrayLike<number>[]): { values: number[]; vectors: Float64Array[] } {
  const n = matrix.length;
  if (matrix.some((r) => r.length !== n)) throw new RangeError("the matrix must be square");
  const a = matrix.map((r) => Float64Array.from(r));
  const diag = new Float64Array(n), off = new Float64Array(n);
  // Rows of z become the eigenvectors: z starts as the transpose of the accumulated reflections.
  const z = a.map((_, i) => Float64Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));

  // Reduce: reflection k zeroes column k below the subdiagonal. a <- H a H with H = I - 2 v v^T.
  const reflections: { k: number; v: Float64Array }[] = [];
  for (let k = 0; k < n - 2; k++) {
    let norm2 = 0;
    for (let i = k + 1; i < n; i++) norm2 += a[i][k] ** 2;
    let below = norm2 - a[k + 1][k] ** 2;
    if (below <= 0) below = 0;
    if (below === 0) continue;
    const v = new Float64Array(n);
    const alpha = a[k + 1][k] > 0 ? -Math.sqrt(norm2) : Math.sqrt(norm2);
    for (let i = k + 1; i < n; i++) v[i] = a[i][k];
    v[k + 1] -= alpha;
    let len = 0;
    for (let i = k + 1; i < n; i++) len += v[i] * v[i];
    len = Math.sqrt(len);
    for (let i = k + 1; i < n; i++) v[i] /= len;
    // Rank-two update of the trailing block: a -= 2 (v w^T + w v^T) with w = a v - (v^T a v) v.
    const w = new Float64Array(n);
    let vav = 0;
    for (let i = k + 1; i < n; i++) {
      const row = a[i];
      let s = 0;
      for (let j = k + 1; j < n; j++) s += row[j] * v[j];
      w[i] = s;
      vav += v[i] * s;
    }
    for (let i = k + 1; i < n; i++) w[i] -= vav * v[i];
    for (let i = k + 1; i < n; i++) {
      const row = a[i], vi = 2 * v[i], wi = 2 * w[i];
      for (let j = k + 1; j < n; j++) row[j] -= vi * w[j] + wi * v[j];
    }
    a[k + 1][k] = a[k][k + 1] = alpha;
    for (let i = k + 2; i < n; i++) a[i][k] = a[k][i] = 0;
    reflections.push({ k, v });
  }
  for (let i = 0; i < n; i++) diag[i] = a[i][i];
  for (let i = 0; i + 1 < n; i++) off[i] = a[i + 1][i];

  // Diagonalise the tridiagonal matrix with implicit shifts; the same rotations act on the rows of z.
  for (let l = 0; l < n; l++) {
    for (let iter = 0; ; iter++) {
      let m = l;
      for (; m < n - 1; m++) if (Math.abs(off[m]) <= Number.EPSILON * (Math.abs(diag[m]) + Math.abs(diag[m + 1]))) break;
      if (m === l) break;
      if (iter === 60) throw new Error("the eigenvalue iteration did not converge");
      let g = (diag[l + 1] - diag[l]) / (2 * off[l]);
      let r = Math.hypot(g, 1);
      g = diag[m] - diag[l] + off[l] / (g + (g >= 0 ? r : -r));
      let s = 1, c = 1, p = 0, i = m - 1;
      for (; i >= l; i--) {
        const f = s * off[i], b = c * off[i];
        r = Math.hypot(f, g);
        off[i + 1] = r;
        if (r === 0) {
          diag[i + 1] -= p;
          off[m] = 0;
          break;
        }
        s = f / r;
        c = g / r;
        g = diag[i + 1] - p;
        r = (diag[i] - g) * s + 2 * c * b;
        p = s * r;
        diag[i + 1] = g + p;
        g = c * r - b;
        const lo = z[i], hi = z[i + 1];
        for (let k = 0; k < n; k++) {
          const t = hi[k];
          hi[k] = s * lo[k] + c * t;
          lo[k] = c * lo[k] - s * t;
        }
      }
      if (r === 0 && i >= l) continue;
      diag[l] -= p;
      off[l] = g;
      off[m] = 0;
    }
  }
  // Undo the reduction: eigenvector = H_0 H_1 ... H_last (tridiagonal eigenvector).
  for (const x of z) for (let q = reflections.length - 1; q >= 0; q--) {
    const { k, v } = reflections[q];
    let s = 0;
    for (let i = k + 1; i < n; i++) s += v[i] * x[i];
    s *= 2;
    for (let i = k + 1; i < n; i++) x[i] -= s * v[i];
  }
  const order = [...diag.keys()].sort((x, y) => diag[y] - diag[x]);
  return { values: order.map((i) => diag[i]), vectors: order.map((i) => z[i]) };
}

// ---------------------------------------------------------------- LSA

export interface LsaModel {
  tfidf: TfidfModel;
  /** Descending. At most `dims`; fewer when the matrix has a lower rank. */
  singularValues: readonly number[];
  /** `components[c][term]`: the right singular vectors, signed so that each one's largest entry is positive. */
  components: readonly Float64Array[];
  /** One embedding per document: its TF-IDF row projected on the components (U S). Not normalised. */
  embeddings: readonly Float64Array[];
  /** Share of the TF-IDF matrix's squared entries that the kept components explain. */
  energy: number;
}

/** Project a TF-IDF vector on the components. Folding in a document of the corpus gives back exactly its embedding. */
export function lsaProject(components: readonly Float64Array[], v: SparseVector): Float64Array {
  return Float64Array.from(components, (c) => {
    let s = 0;
    for (const [j, w] of v) s += w * c[j];
    return s;
  });
}

/** The full decomposition, once; `take` then gives a model of any size without repeating it. */
export function lsaFactor(tfidf: TfidfModel): { rank: number; take: (dims: number) => LsaModel } {
  const { rows } = tfidf, terms = tfidf.idf.length;
  // Eigenvectors of A A^T are the left singular vectors. Forming A A^T squares the condition number, so directions with a
  // singular value below 1e-5 of the largest are noise and are dropped.
  const { values, vectors } = eigSym(rows.map((r) => rows.map((s) => sparseDot(r, s))));
  const total = values.reduce((s, v) => s + Math.max(v, 0), 0);
  const rank = values.filter((v) => v > 1e-10 * values[0]).length;
  const singular = values.slice(0, rank).map(Math.sqrt);
  const components = singular.map((s, c) => {
    const v = new Float64Array(terms);
    rows.forEach((r, d) => { for (const [j, w] of r) v[j] += (w * vectors[c][d]) / s; });
    let top = 0;
    for (let j = 1; j < terms; j++) if (Math.abs(v[j]) > Math.abs(v[top])) top = j;
    return v[top] < 0 ? v.map((x) => -x) : v;
  });
  const full = rows.map((r) => lsaProject(components, r));
  return {
    rank,
    take(dims) {
      if (!Number.isInteger(dims) || dims < 1) throw new RangeError("dims must be a positive integer");
      const k = Math.min(dims, rank);
      const singularValues = singular.slice(0, k);
      return {
        tfidf, singularValues, components: components.slice(0, k), embeddings: full.map((e) => e.slice(0, k)),
        energy: total > 0 ? singularValues.reduce((s, x) => s + x * x, 0) / total : 0,
      };
    },
  };
}

export const lsaModel = (tfidf: TfidfModel, dims: number): LsaModel => lsaFactor(tfidf).take(dims);

/** Embed a new text without refitting. All zeros if it shares no term with the corpus. */
export const lsaEmbed = (model: LsaModel, tokens: readonly string[]): Float64Array => lsaProject(model.components, tfidfVector(model.tfidf, tokens));

/** 0 if either vector is (numerically) zero: no direction, so no similarity. */
export function cosineOrZero(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length !== b.length) throw new RangeError("vectors must have the same length");
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) {
    ab += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  return aa < 1e-24 || bb < 1e-24 ? 0 : ab / Math.sqrt(aa * bb);
}

export function lsaScores(model: LsaModel, query: readonly string[]): number[] {
  const q = lsaEmbed(model, query);
  return model.embeddings.map((e) => cosineOrZero(q, e));
}

// ---------------------------------------------------------------- fusion

/**
 * Reciprocal rank fusion: each list gives an item weight / (k + rank), ranks from 1, and an item missing from a list gets
 * nothing from it. Uses ranks only, so scores on different scales (BM25, cosine) never meet. Ties go to the lower index.
 */
export function rrf(rankings: readonly (readonly number[])[], k = 60, weights: readonly number[] = rankings.map(() => 1)): number[] {
  if (!(k >= 0)) throw new RangeError("k must not be negative");
  if (weights.length !== rankings.length) throw new RangeError("need one weight per ranking");
  const score = new Map<number, number>();
  rankings.forEach((list, l) => {
    if (new Set(list).size !== list.length) throw new RangeError("a ranking lists an item twice");
    list.forEach((item, i) => score.set(item, (score.get(item) ?? 0) + weights[l] / (k + i + 1)));
  });
  return [...score.keys()].sort((a, b) => score.get(b)! - score.get(a)! || a - b);
}

// ---------------------------------------------------------------- reranker

/** What the reranker looks at. It reads the question and the chunk together, which a vector index cannot do. */
export const RERANK_FEATURES = ["bm25", "cosine", "coverage", "title", "phrase", "sentence"] as const;
export type RerankFeatures = readonly number[];

const pairsOf = (tokens: readonly string[]): string[] => tokens.slice(1).map((t, i) => `${tokens[i]} ${t}`);

/**
 * One row of features per candidate, all at most 1: BM25 as a share of the best candidate's, the embedding cosine, and four
 * idf-weighted or plain shares of the question: words in the chunk, words in its title, headings and table header, adjacent word pairs
 * kept together, and words in its single best sentence.
 */
export function rerankFeatures(
  query: readonly string[], candidates: readonly number[], chunks: readonly Chunk[], index: Bm25Index, bm25: readonly number[], cosine: readonly number[],
): number[][] {
  const words = [...new Set(query)];
  const idf = new Map(words.map((t) => [t, bm25Idf(index.lengths.length, index.postings.get(t)?.length ?? 0)]));
  const total = words.reduce((s, t) => s + idf.get(t)!, 0);
  const share = (tokens: readonly string[]) => {
    const have = new Set(tokens);
    return total > 0 ? words.reduce((s, t) => s + (have.has(t) ? idf.get(t)! : 0), 0) / total : 0;
  };
  const wanted = [...new Set(pairsOf(query))];
  const best = Math.max(0, ...candidates.map((c) => bm25[c]));
  return candidates.map((c) => {
    const { text, context } = chunks[c];
    const body = contentTokens(text), about = contentTokens(context);
    const headings = contentTokens(text.split("\n").filter((l) => l.startsWith("#")).join("\n"));
    const pairs = new Set([...pairsOf(body), ...pairsOf(about)]);
    return [
      best > 0 ? bm25[c] / best : 0,
      cosine[c],
      share([...about, ...body]),
      share([...about, ...headings]),
      wanted.length > 0 ? wanted.filter((p) => pairs.has(p)).length / wanted.length : 0,
      Math.max(0, ...textUnits(text).map((u) => share(contentTokens(text.slice(u.start, u.end))))),
    ];
  });
}

export interface RerankGroup {
  /** One row per candidate of one question. */
  features: readonly RerankFeatures[];
  /** Whether each candidate helps to answer it. */
  relevant: readonly boolean[];
}

/**
 * Learn weights so that a helpful candidate scores above an unhelpful one of the same question: logistic loss on the score
 * difference, every question counting equally, plus an L2 penalty (l2 / 2) |w|^2. The loss is convex and the step is 1 / its
 * smoothness bound, so plain gradient descent from zero gives the same weights every time. Questions with only one kind of
 * candidate teach nothing and are skipped.
 */
export function trainReranker(groups: readonly RerankGroup[], { l2 = 0.01, steps = 3000 } = {}): { weights: number[]; losses: number[] } {
  if (!(l2 > 0)) throw new RangeError("l2 must be positive");
  const diffs = groups.flatMap(({ features, relevant }) => {
    const good = features.filter((_, i) => relevant[i]), bad = features.filter((_, i) => !relevant[i]);
    const weight = 1 / (good.length * bad.length);
    return good.flatMap((g) => bad.map((b) => ({ x: g.map((v, j) => v - b[j]), weight })));
  });
  if (diffs.length === 0) throw new RangeError("no question has both a helpful and an unhelpful candidate");
  const total = diffs.reduce((s, d) => s + d.weight, 0);
  const smooth = Math.max(...diffs.map(({ x }) => x.reduce((s, v) => s + v * v, 0))) / 4 + l2;
  const w = new Array<number>(diffs[0].x.length).fill(0);
  const losses: number[] = [];
  for (let step = 0; step <= steps; step++) {
    const grad = w.map((v) => l2 * v);
    let loss = (l2 / 2) * w.reduce((s, v) => s + v * v, 0);
    for (const { x, weight } of diffs) {
      const m = x.reduce((s, v, j) => s + v * w[j], 0);
      loss += (weight / total) * (Math.max(0, -m) + Math.log1p(Math.exp(-Math.abs(m))));
      const p = m > 0 ? Math.exp(-m) / (1 + Math.exp(-m)) : 1 / (1 + Math.exp(m));
      x.forEach((v, j) => { grad[j] -= (weight / total) * p * v; });
    }
    losses.push(loss);
    if (step < steps) grad.forEach((g, j) => { w[j] -= g / smooth; });
  }
  return { weights: w, losses };
}

/** Reorder the candidates by weighted feature sum. Ties keep the order they came in. */
export function rerank(candidates: readonly number[], features: readonly RerankFeatures[], weights: readonly number[]): number[] {
  const score = features.map((f) => f.reduce((s, v, j) => s + v * weights[j], 0));
  return candidates.map((_, i) => i).sort((a, b) => score[b] - score[a] || a - b).map((i) => candidates[i]);
}

// ---------------------------------------------------------------- versions

export interface Versioned {
  id: string;
  /** ISO date from which this version applies. */
  effective: string;
  supersededBy?: string;
}

/** Ids of the documents in force on an ISO date: already effective, and not yet replaced by a version that is. */
export function inForceOn(docs: readonly Versioned[], date: string): Set<string> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new RangeError("need an ISO date");
  const effective = new Map(docs.map((d) => [d.id, d.effective]));
  return new Set(docs.filter((d) => {
    if (d.effective > date) return false;
    if (d.supersededBy === undefined) return true;
    const next = effective.get(d.supersededBy);
    if (next === undefined) throw new Error(`no document "${d.supersededBy}"`);
    return date < next;
  }).map((d) => d.id));
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/**
 * The date a question asks about: an ISO date, or the last day of a "June 2025"; null if it names none (ask about today).
 * A rule, not language understanding: "last summer" and "before the move" are missed.
 */
export function dateInQuestion(question: string): string | null {
  const iso = /\b\d{4}-\d{2}-\d{2}\b/.exec(question);
  if (iso) return iso[0];
  const m = new RegExp(`\\b(${MONTHS.join("|")}) (\\d{4})\\b`, "i").exec(question);
  if (!m) return null;
  const month = MONTHS.indexOf(m[1].toLowerCase()) + 1, year = Number(m[2]);
  return `${m[2]}-${String(month).padStart(2, "0")}-${new Date(Date.UTC(year, month, 0)).getUTCDate()}`;
}
