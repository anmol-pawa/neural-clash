// Approximate nearest-neighbour solvers for Retrieval Reef (CUR A2): IVF search over given centroids, product quantisation
// with table lookups, and index memory. Squared L2 throughout; for unit vectors it ranks exactly like cosine. Pure.

type Vec = ArrayLike<number>;

export function sqDist(a: Vec, b: Vec): number {
  if (a.length !== b.length) throw new RangeError("vectors must have the same length");
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return s;
}

/** Indices of the k nearest of `ids` (default: all points), nearest first; ties go to the lower index. */
export function nearest(points: readonly Vec[], query: Vec, k: number, ids: readonly number[] = points.map((_, i) => i)): number[] {
  if (!Number.isInteger(k) || k < 1) throw new RangeError("k must be a positive integer");
  return ids.map((i) => [sqDist(points[i], query), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, k).map(([, i]) => i);
}

/** IVF: every point lives in the list of its nearest centroid. */
export const ivfAssign = (centroids: readonly Vec[], points: readonly Vec[]): number[] => points.map((p) => nearest(centroids, p, 1)[0]);

/** Search only the `probes` lists whose centroids are nearest to the query. `scanned` counts the distances computed in them. */
export function ivfSearch(centroids: readonly Vec[], cells: readonly number[], points: readonly Vec[], query: Vec, probes: number, k: number): { ids: number[]; scanned: number } {
  const open = new Set(nearest(centroids, query, probes));
  const pool = points.map((_, i) => i).filter((i) => open.has(cells[i]));
  return { ids: nearest(points, query, k, pool), scanned: pool.length };
}

/** Product quantisation: split a vector into `codebooks.length` equal parts and keep, per part, the nearest codeword's number. */
export function pqEncode(codebooks: readonly (readonly Vec[])[], v: Vec): number[] {
  const d = v.length / codebooks.length;
  if (!Number.isInteger(d)) throw new RangeError("the dimension must divide evenly into the parts");
  const all = Array.from(v);
  return codebooks.map((book, m) => nearest(book, all.slice(m * d, (m + 1) * d), 1)[0]);
}

/** Distance from an exact query to a coded vector: the sum over parts of the distance to that part's codeword. */
export function pqDistance(codebooks: readonly (readonly Vec[])[], query: Vec, code: readonly number[]): number {
  const d = query.length / codebooks.length, q = Array.from(query);
  return codebooks.reduce((s, book, m) => s + sqDist(book[code[m]], q.slice(m * d, (m + 1) * d)), 0);
}

export const flatBytes = (dims: number, bytesPerNumber = 4): number => dims * bytesPerNumber;
export const pqBytes = (parts: number, bits = 8): number => Math.ceil((parts * bits) / 8);
/** Vector plus the bottom layer's 2M links of 4 bytes. Upper layers and per-row overhead are left out, so real indexes are larger. */
export const hnswBytes = (dims: number, m: number, bytesPerNumber = 4): number => flatBytes(dims, bytesPerNumber) + 2 * m * 4;

/** Expected survivors when a filter that passes a share `selectivity` is applied to `candidates` results, if it is unrelated to distance. */
export function expectedAfterFilter(candidates: number, selectivity: number): number {
  if (!(selectivity >= 0 && selectivity <= 1)) throw new RangeError("selectivity must be in [0, 1]");
  return candidates * selectivity;
}
