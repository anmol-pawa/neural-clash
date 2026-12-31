// Generates game/sprites/tiles/retrieval-reef-tiles.ts
// Retrieval Reef: a sunken library on a coral shelf. Everything here is under water: rippled sand,
// seagrass, magenta fan corals, scallop-shell roofs, and an indigo drop-off with rising bubbles.
// The chunking board shows one fact on a page: whole, cut in two, then kept whole by a cut that
// moved to the boundary. The statue is the reranker: four tablets in first-stage order, sorted
// by a second score until the pearl tablet is on top. The bench is the inverted index: a drawer per
// term, one brass peg per posting. The anemone bed is a pair of embedding clusters with a query
// pearl that joins the nearer one. The railing is a chain of linked neighbours, as in a graph index.
// The arena pad is top-k search: the script measures every distance and lights the k nearest.
// Original.
import { writeFileSync } from "node:fs";
import { Canvas, toModule } from "./raster.mjs";

const T = 16;
const rng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const tile = (fn) => { const c = new Canvas(T, T); fn(c); return c.rows(); };
const frames = (fn, n) => Array.from({ length: n }, (_, i) => tile((c) => fn(c, i)));
const fillAll = (c, ch) => c.rect(0, 0, T, T, ch);
const speckle = (c, seed, chars, n, region = [0, 0, T, T]) => {
  const r = rng(seed);
  for (let i = 0; i < n; i++) c.set(region[0] + Math.floor(r() * region[2]), region[1] + Math.floor(r() * region[3]), chars[Math.floor(r() * chars.length)], -1);
};
/** 1px dark frame around a rectangle (tiles are opaque, so outlines are drawn by hand). */
const box = (c, x, y, w, h, ch = "k") => { c.rect(x, y, w, 1, ch, -1); c.rect(x, y + h - 1, w, 1, ch, -1); c.rect(x, y, 1, h, ch, -1); c.rect(x + w - 1, y, 1, h, ch, -1); };

const PAL = {
  k: "#101a38",
  a: "#1c5a6c", b: "#2a7880", c: "#3c9890", d: "#74c8a4", // seagrass bed
  e: "#7c8a94", f: "#a8b4ac", h: "#cccfb8", i: "#ecead0", // pale sand under water
  l: "#141c50", m: "#1e3074", n: "#2e509c", o: "#78b4e4", // indigo drop-off
  p: "#4c2444", q: "#80305c", r: "#bc4474", s: "#ec7898", // fan coral magenta
  t: "#a03c34", u: "#dc6440", v: "#f89868", w: "#ffd0a0", // shell roofs, warm coral
  1: "#5c5478", 2: "#8c84a0", 3: "#bcb4c4", 4: "#e8e0e4", // shell-stone walls
  5: "#4a3428", 6: "#7c5838", 7: "#a88050", // drowned timber
  8: "#c08820", 9: "#ffd860", // brass
  g: "#30b070", j: "#a0f4b0", // found, relevant
  z: "#e03048", // cut, missed
  y: "#ffffff",
};

function seagrass(c, seed, f = 0, shells = false) { // low meadow; blades lean with the swell
  fillAll(c, "b");
  speckle(c, seed, ["a", "c", "a"], 16);
  const r = rng(seed + 7);
  for (let i = 0; i < 6; i++) {
    const x = 1 + Math.floor(r() * 13), y = 3 + Math.floor(r() * 11);
    c.set(x, y + 1, "a", -1); c.set(x, y, "c", -1); c.set(x + f, y - 1, "d", -1);
  }
  if (shells) for (const [x, y, ch] of [[3, 5, "w"], [11, 11, "4"]]) { c.rect(x, y, 3, 1, ch, -1); c.set(x + 1, y - 1, ch, -1); c.rect(x, y + 1, 3, 1, "a", -1); }
}
function anemones(c, f) { // two embedding clusters; the query pearl drifts to the nearer one
  seagrass(c, 11);
  c.disc(8, 9, 7.8, 6.2, "e", -1); c.disc(8, 8.4, 7, 5.4, "h", -1); // sandy hollow
  const bloom = (x, y, lo, mid, hi) => {
    c.rect(x, y + 1, 3, 2, lo, -1); c.rect(x, y, 3, 1, mid, -1);
    for (const dx of [0, 2]) c.set(x + dx, y - 1, hi, -1);
    c.set(x + 1, y, hi, -1);
  };
  for (const [x, y] of [[2, 6], [4, 10], [6, 6]]) bloom(x, y, "q", "r", "s");
  for (const [x, y] of [[11, 6], [10, 11]]) bloom(x, y, "t", "u", "w");
  const [qx, qy] = f ? [5, 8] : [8, 2];
  c.rect(qx, qy, 2, 2, "9", -1); c.set(qx, qy, "y", -1);
}
function sandPath(c) { // raked sand with soft ripple marks and shell grit
  fillAll(c, "h");
  for (const [y0, off] of [[3, 0], [8, 5], [13, 10]]) for (let x = 0; x < T; x++) {
    const p = (x + off) % T;
    if (p < 11) { const y = y0 + (p > 2 && p < 8 ? -1 : 0); c.set(x, y, "i", -1); c.set(x, y + 1, "f", -1); }
  }
  speckle(c, 17, ["i", "f"], 7); c.set(12, 6, "s", -1); c.set(4, 11, "3", -1);
}
function dropOff(c, f) { // open deep water: faint swells and bubbles that rise one step per frame
  fillAll(c, "m");
  for (const [y0, off, len] of [[3, 1, 6], [9, 9, 5], [14, 4, 6]]) for (let x = 0; x < T; x++) {
    const p = (x + off + f * 4) % T;
    if (p < len) c.set(x, y0, "n", -1);
    if (p > 0 && p < len + 1) c.set(x, y0 + 1, "l", -1);
  }
  for (const [x, y] of [[4, 13], [11, 5]]) { const yy = (y - f * 4 + 32) % T; c.set(x + (f % 2), yy, "o", -1); }
}
function shelfEdge(c, f) { // the reef's lip: sand, then a crust of coral, then the drop
  dropOff(c, f);
  c.rect(0, 0, T, 4, "h", -1); c.rect(0, 0, T, 1, "i", -1); speckle(c, 23, ["f", "i"], 6, [0, 1, T, 2]);
  const depth = [7, 8, 9, 9, 8, 7, 6, 7, 8, 10, 10, 9, 8, 7, 6, 6];
  for (let x = 0; x < T; x++) {
    const ramp = x < 6 ? ["s", "r", "q"] : x < 9 ? ["w", "v", "t"] : x < 14 ? ["s", "r", "q"] : ["w", "u", "t"];
    c.set(x, 4, ramp[0], -1);
    for (let y = 5; y < depth[x]; y++) c.set(x, y, y < 7 ? ramp[1] : ramp[2], -1);
    c.set(x, depth[x], "p", -1); c.set(x, depth[x] + 1, "l", -1);
  }
  for (const [x, y] of [[2, 6], [11, 6], [7, 5], [4, 7]]) c.set(x, y, "p", -1);
}
function fanTop(c, f) { // sea fan: a wide scalloped lace crown, ribs branching from the base
  seagrass(c, 21);
  const lobes = [[3.6, 7.5, 3], [6.2, 4.2, 3.4], [10.6, 4.4, 3.4], [12.6, 8, 2.8], [8, 9.5, 5]];
  for (const [x, y, r] of lobes) c.disc(x, y, r + 1, r + 1, "k", -1);
  c.rect(5, 13, 6, 3, "k", -1);
  for (const [x, y, r] of lobes) c.disc(x, y, r, r, x + y < 12 ? "r" : "q", -1);
  c.rect(6, 13, 4, 3, "q", -1);
  const body = c.px.map((row) => row.map((ch) => "qr".includes(ch)));
  for (let y = 1; y < 14; y++) for (let x = 1; x < 15; x++) if (body[y][x] && (x * 2 + y * 3) % 7 === 0) c.set(x, y, "p", -1); // lace holes
  for (const [x0, y0, x1, y1] of [[7, 15, 7, 9], [7, 11, 2, 7], [7, 10, 5, 3], [8, 9, 10, 3], [8, 12, 13, 8]]) c.line(x0, y0, x1, y1, "s", -1);
  for (const [x, y] of [[2, 6], [5, 2], [10, 2], [13, 7]]) c.set(x + f, y, "w", -1); // feeding polyps
}
function fanTrunk(c) { // stem gripping a boulder
  seagrass(c, 22);
  c.disc(8, 11, 6.8, 4.6, "k", -1); c.ellipse(8, 11, 5.8, 3.8, ["1", "2", "2", "3"], { part: -1 });
  c.rect(5, 0, 6, 9, "k", -1); c.rect(6, 0, 4, 9, "q", -1); c.rect(6, 0, 1, 9, "s", -1); c.rect(7, 0, 1, 9, "r", -1); c.rect(9, 0, 1, 9, "p", -1);
  c.rect(5, 8, 6, 2, "q", -1); c.set(5, 8, "r", -1); c.set(4, 10, "q", -1); c.set(11, 10, "p", -1);
}
function linkRail(c) { // graph index as a railing: nodes joined to their neighbours, near and far
  seagrass(c, 31);
  c.rect(0, 14, T, 1, "a", -1);
  c.line(0, 4, 8, 4, "8", -1); c.line(8, 4, 15, 4, "8", -1); // long links on the upper layer
  for (const [x0, y0, x1, y1] of [[0, 11, 4, 9], [4, 9, 8, 11], [8, 11, 12, 9], [12, 9, 15, 11]]) { c.line(x0, y0, x1, y1, "7", -1); c.line(x0, y0 + 1, x1, y1 + 1, "5", -1); }
  for (const x of [0, 8]) { c.rect(x, 3, 2, 12, "6", -1); c.rect(x, 3, 1, 12, "7", -1); c.rect(x + 1, 5, 1, 10, "5", -1); }
  for (const [x, y] of [[0, 3], [8, 3]]) { c.rect(x, y, 2, 2, "9", -1); c.set(x + 1, y + 1, "8", -1); }
  for (const x of [4, 12]) { c.rect(x - 1, 8, 3, 3, "u", -1); c.set(x - 1, 8, "w", -1); c.set(x + 1, 10, "t", -1); }
}
function chunkBoard(c, f) { // one page, one fact (gold): whole, cut in two, boundary moved, kept whole
  seagrass(c, 41);
  c.rect(3, 13, 2, 3, "5", -1); c.rect(11, 13, 2, 3, "5", -1); c.rect(3, 13, 1, 3, "7", -1); c.rect(11, 13, 1, 3, "7", -1);
  c.rect(0, 0, T, 13, "6", -1); c.rect(0, 0, T, 1, "7", -1); box(c, 0, 0, T, 13);
  const cut = [null, 6, 8, 8][f]; // row where the page is split
  for (let y = 2, row = 0; row < 8; row++, y++) {
    const shift = cut !== null && y >= cut ? 1 : 0;
    c.rect(2, y + shift, 12, 1, "4", -1);
    if (row === 1) c.rect(3, y + shift, 9, 1, "2", -1);
    if (row === 3 || row === 5) c.rect(3, y + shift, row === 3 ? 10 : 7, 1, f === 3 ? "g" : "8", -1); // the fact spans two lines
    if (row === 7) c.rect(3, y + shift, 8, 1, "2", -1);
  }
  if (cut !== null) c.rect(1, cut, 14, 1, f === 1 ? "z" : f === 2 ? "9" : "j", -1);
}
function jellyLamp(c, f) { // a lamp jelly tethered to a post
  sandPath(c);
  c.rect(7, 10, 2, 5, "6", -1); c.rect(7, 10, 1, 5, "7", -1); c.rect(5, 14, 6, 2, "5", -1); c.rect(5, 14, 6, 1, "7", -1);
  const y = f ? 0 : 1;
  c.disc(8, y + 4.2, 6, 4.4, "k", -1); c.ellipse(8, y + 4.2, 5, 3.4, f ? ["u", "v", "9", "w"] : ["q", "r", "s", "w"], { part: -1, bias: -0.25 });
  c.rect(3, y + 6, 10, 1, "k", -1);
  for (const [x, len] of [[4, 3], [6, 2], [9, 2], [11, 3]]) for (let i = 0; i < len; i++) c.set(x + ((i + f) % 2), y + 7 + i, i ? "r" : "s", -1);
}
const SCALLOP = ["tuuuuuut", "tvuvvuut", "twvvvvut", "ttwvvutt", ".tttttt."]; // one shell: lit lower lip, dark rim
function shellRoof(c, part) { // overlapping scallop shells, each row tucked under the one above
  fillAll(c, "t");
  for (let row = 3; row >= 0; row--) for (let x = -4; x < T; x += 8) {
    const x0 = x + (row % 2) * 4, y0 = row * 4;
    SCALLOP.forEach((line, dy) => [...line].forEach((ch, dx) => { if (ch !== ".") c.set(x0 + dx, y0 + dy, ch, -1); }));
  }
  c.rect(0, 0, T, 1, "k", -1); c.rect(0, 1, T, 1, "w", -1); c.rect(0, 14, T, 1, "t", -1); c.rect(0, 15, T, 1, "k", -1);
  if (part === "l") { c.rect(0, 0, 1, T, "k", -1); c.rect(1, 1, 1, 14, "w", -1); }
  if (part === "r") { c.rect(15, 0, 1, T, "k", -1); c.rect(14, 1, 1, 14, "t", -1); }
}
function shellWall(c) { // shell-stone blocks, crusted at the foot
  fillAll(c, "3");
  c.rect(0, 0, T, 2, "1", -1);
  for (const [y, off] of [[2, 0], [7, 4]]) { c.rect(0, y, T, 1, "4", -1); c.rect(0, y + 4, T, 1, "2", -1); for (const x of [off + 3, off + 11]) c.rect(x % T, y, 1, 5, "2", -1); }
  c.rect(0, 12, T, 4, "2", -1); c.rect(0, 12, T, 1, "3", -1); c.rect(0, 15, T, 1, "1", -1);
  for (const [x, ch] of [[1, "r"], [2, "s"], [9, "u"], [10, "v"], [14, "r"]]) { c.set(x, 14, ch, -1); c.set(x, 13, ch, -1); }
}
function stackWindow(c, f) { // round window onto the stacks; a small fish swims past the spines
  shellWall(c);
  c.disc(8, 7.5, 7, 6.6, "k", -1); c.disc(8, 7.5, 6, 5.6, "8", -1); c.disc(8, 7.5, 5, 4.6, "l", -1);
  const spines = ["r", "9", "d", "o", "s", "v", "c", "4"];
  for (let i = 0; i < 8; i++) {
    const h = [2, 3, 3, 2, 3, 3, 2, 2][i];
    for (let d = 0; d < h; d++) { c.set(4 + i, 6 - d, spines[i], -1); if (d < 2) c.set(4 + i, 10 - d, spines[(i + 3) % 8], -1); }
  }
  c.rect(3, 7, 10, 1, "7", -1); c.rect(4, 11, 8, 1, "7", -1);
  const x = f ? 8 : 5;
  c.rect(x, 8, 3, 2, "9", -1); c.set(x - 1, f ? 8 : 9, "8", -1); c.set(x + 2, 8, "k", -1);
}
function shellDoor(c, f) { // arched timber door under a fan shell; lamplight when it opens
  shellWall(c);
  c.disc(8, 7, 6.8, 6.4, "k", -1); c.rect(1, 7, 14, 9, "k", -1);
  c.disc(8, 7, 5.8, 5.4, "6", -1); c.rect(2, 7, 12, 9, "6", -1);
  for (let x = 3; x < 13; x++) for (let y = 2; y < 6; y++) { const dx = x - 7.5, dy = 6 - y; if (dx * dx + dy * dy < 20) c.set(x, y, Math.round(Math.atan2(dy, dx) * 5) % 2 ? "v" : "w", -1); }
  c.rect(2, 6, 12, 1, "5", -1);
  for (const x of [4, 10]) c.rect(x, 7, 1, 9, "7", -1);
  if (f) { c.rect(6, 7, 4, 9, "9", -1); c.rect(7, 7, 2, 9, "i", -1); c.rect(5, 7, 1, 9, "5", -1); c.rect(10, 7, 1, 9, "5", -1); }
  else { c.rect(7, 7, 2, 9, "5", -1); c.rect(6, 10, 1, 2, "9", -1); c.rect(9, 10, 1, 2, "9", -1); }
}
// Illustrative second-stage scores, listed in first-stage order. The relevant tablet starts third.
const RERANK = [{ score: 6 }, { score: 3 }, { score: 8, pearl: true }, { score: 4 }];
/** Selection sort, one swap per frame: the order of the tablets after `swaps` swaps. */
function reranked(swaps) {
  const a = [...RERANK];
  for (let i = 0, done = 0; i < a.length && done < swaps; i++) {
    let best = i;
    for (let j = i + 1; j < a.length; j++) if (a[j].score > a[best].score) best = j;
    if (best !== i) { [a[i], a[best]] = [a[best], a[i]]; done++; }
  }
  return a;
}
function rerankStele(c, f) { // one swap per frame, sorted after three; four tablets on a stele; bar length is the second-stage score
  sandPath(c);
  c.rect(0, 13, T, 3, "k", -1); c.rect(1, 13, 14, 2, "2", -1); c.rect(1, 13, 14, 1, "4", -1);
  c.rect(1, 0, 14, 13, "k", -1); c.rect(2, 1, 12, 12, "1", -1); c.rect(2, 1, 1, 12, "3", -1);
  reranked(f).forEach((t, i) => {
    const y = 1 + i * 3;
    c.rect(4, y, 9, 2, "l", -1);
    c.rect(4, y, t.score, 2, t.pearl ? "9" : "c", -1); c.rect(4, y, t.score, 1, t.pearl ? "y" : "d", -1);
  });
}
// Which of four documents (pegs, left to right) contain each term; a common term has a long list.
const POSTINGS = [[0, 1, 2, 3], [1, 3], [2]];
function indexDrawers(c) { // inverted index: one drawer per term, one brass peg per posting
  sandPath(c);
  c.rect(1, 15, 15, 1, "e", -1); c.rect(0, 1, T, 14, "6", -1); c.rect(1, 1, 14, 1, "7", -1); box(c, 0, 1, T, 14);
  POSTINGS.forEach((docs, i) => {
    const y = 3 + i * 4;
    c.rect(1, y, 14, 3, "7", -1); c.rect(1, y + 3, 14, 1, "5", -1);
    c.rect(2, y, 3, 3, "4", -1); c.rect(2, y + 1, 1 + i, 1, "r", -1); // term label
    for (let d = 0; d < 4; d++) c.rect(6 + d * 2, y + 1, 1, 1, docs.includes(d) ? "9" : "5", -1);
  });
}
// Pad pixels relative to the query at (8, 8). K nearest are found by distance, never listed by hand.
const POINTS = [[-5, -4], [3, -2], [-2, 3], [5, 4], [-4, 1], [1, -6], [2, 5], [-1, -3]];
const K = 3;
const dist = ([x, y]) => Math.hypot(x, y);
const NEAREST = [...POINTS].sort((p, q) => dist(p) - dist(q)).slice(0, K);
function topKPad(c, f) { // the search ring grows from the query until it holds k points
  fillAll(c, "2");
  c.rect(0, 0, T, 1, "3", -1); c.rect(0, 0, 1, T, "3", -1); c.rect(0, 15, T, 1, "1", -1); c.rect(15, 0, 1, T, "1", -1);
  c.disc(8.5, 8.5, 7, 7, "1", -1); c.disc(8.5, 8.5, 6.4, 6.4, "l", -1);
  const reach = (dist(NEAREST[K - 1]) * f) / 3;
  if (f) for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (Math.hypot(x, y) <= reach + 0.3) c.set(8 + x, 8 + y, "n", -1);
  for (const p of POINTS) c.set(8 + p[0], 8 + p[1], NEAREST.includes(p) && dist(p) <= reach + 1e-9 ? "j" : "v", -1);
  c.set(8, 8, "y", -1); for (const [x, y] of [[7, 8], [9, 8], [8, 7], [8, 9]]) c.set(x, y, "9", -1);
}

const tiles = {
  grass: frames((c, f) => seagrass(c, 1, f), 2),
  "grass-alt": frames((c, f) => seagrass(c, 2, f, true), 2),
  flowers: frames(anemones, 2),
  path: [tile(sandPath)],
  water: frames(dropOff, 4),
  shore: frames(shelfEdge, 4),
  "tree-top": frames(fanTop, 2),
  "tree-trunk": [tile(fanTrunk)],
  fence: [tile(linkRail)],
  sign: frames(chunkBoard, 4),
  lamp: frames(jellyLamp, 2),
  "roof-left": [tile((c) => shellRoof(c, "l"))],
  roof: [tile((c) => shellRoof(c, "c"))],
  "roof-right": [tile((c) => shellRoof(c, "r"))],
  wall: [tile(shellWall)],
  window: frames(stackWindow, 2),
  door: frames(shellDoor, 2),
  statue: frames(rerankStele, 4),
  bench: [tile(indexDrawers)],
  pad: frames(topKPad, 4),
};
const anims = { idle: tiles.grass, ...tiles };
const FPS = { water: 4, shore: 4 };
const fps = Object.fromEntries(Object.keys(anims).map((k) => [k, FPS[k] ?? 2]));
writeFileSync("game/sprites/tiles/retrieval-reef-tiles.ts", toModule({
  id: "retrieval-reef-tiles", name: "RETRIEVAL REEF TILES", exportName: "RETRIEVAL_REEF_TILES", w: T, h: T, palette: PAL, fps, anims,
  doc: "Retrieval Reef tileset, 16×16 opaque tiles (a sunken library on a coral shelf: rippled sand, seagrass, magenta sea fans, scallop-shell roofs, an indigo drop-off with bubbles, a railing of linked neighbours, a chunking board where a cut splits a fact and then moves to the boundary, a reranking stele that sorts four tablets, an inverted-index cabinet with a peg per posting, an anemone bed of two embedding clusters, and a top-k arena pad that lights the nearest points). `idle` is an alias of `grass`.",
  generator: "scripts/art/retrieval-reef.mjs",
}));
console.log("wrote retrieval reef tiles");
