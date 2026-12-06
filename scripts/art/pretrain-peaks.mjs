// Generates game/sprites/tiles/pretrain-peaks-tiles.ts
// Pretrain Peaks: an alpine range where a whole corpus is quarried, sieved and refined before a
// model is trained on it. Paths are stratified scree slabs (data shards), a glacier stream carries
// ice chunks that are sieved out when they repeat (dedup), the signboard plots a straight falling
// line on log-log axes (a scaling law), lanterns are compute braziers, the statue is a dedup
// cairn where a duplicate stone flickers out, the bench is an ore cart of shards and the arena pad
// is four expert slots where a router lights two at a time (top-2 mixture of experts). Original.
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
  k: "#1a1624",
  a: "#2e5a3c", b: "#3f7a48", c: "#5e9e58", d: "#9ccc74", // alpine meadow (shadow -> lit)
  e: "#4e4658", f: "#6e6678", h: "#968ea0", i: "#c4bece", // granite and scree
  l: "#1e4a6e", m: "#2f78a6", n: "#62b4d8", o: "#c4ecf8", // glacier water
  3: "#163a2a", 4: "#24563a", // fir needles (dark)
  p: "#46301e", q: "#6a4628", r: "#94643a", s: "#bc8c54", // timber
  t: "#33384c", u: "#4a5270", v: "#6e7898", // slate roof
  w: "#e2eaf6", x: "#ffffff", // snow
  y: "#ffd04a", z: "#ff8c2e", 1: "#fff4b0", // compute glow
  5: "#c0507a", 6: "#e889a8", // expert A (rose)
  7: "#2a9a8a", 8: "#6ad4c0", // expert B (teal)
  9: "#e070a0", g: "#f4e070", j: "#9a8ae8", // alpine flowers
};

function meadow(c, seed, f = 0, rocks = false) { // short alpine turf with wind-combed blades
  fillAll(c, "b");
  speckle(c, seed, ["a", "c", "a", "c"], 26);
  const r = rng(seed + 7);
  for (let i = 0; i < 5; i++) {
    const x = 1 + Math.floor(r() * 13), y = 3 + Math.floor(r() * 11);
    c.set(x, y, "a", -1); c.set(x + (f ? 1 : 0), y - 1, "d", -1);
  }
  if (rocks) for (const [x, y, w] of [[2, 10, 4], [10, 3, 3]]) {
    c.rect(x, y, w, 2, "h", -1); c.rect(x, y, w, 1, "i", -1); c.rect(x, y + 2, w, 1, "e", -1); c.set(x - 1, y + 1, "e", -1);
  }
}
function flowers(c, f) { // gentian, saxifrage and edelweiss-like tufts that nod in the wind
  meadow(c, 11, f);
  for (const [x, y, col] of [[3, 4, "j"], [11, 3, "9"], [6, 10, "g"], [12, 11, "j"], [2, 13, "9"]]) {
    const dx = f && x % 2 ? 1 : 0;
    c.set(x + dx, y, col, -1); c.set(x + dx - 1, y, col, -1); c.set(x + dx + 1, y, col, -1); c.set(x + dx, y - 1, col, -1);
    c.set(x + dx, y, "x", -1); c.set(x, y + 1, "a", -1); c.set(x, y + 2, "a", -1);
  }
}
function scree(c) { // stratified slabs: each band is a shard of the corpus, sorted by size
  fillAll(c, "f");
  const bands = [[6, 4, 3, 3], [3, 5, 5, 3], [4, 4, 4, 4], [5, 2, 6, 3]];
  bands.forEach((lens, bi) => {
    let x = bi % 2; const y = bi * 4;
    for (const L of lens) {
      c.rect(x, y, L - 1, 3, bi % 2 ? "h" : "f", -1); c.rect(x, y, L - 1, 1, "i", -1); c.set(x + L - 2, y + 2, "e", -1);
      x += L;
    }
    c.rect(0, y + 3, T, 1, "e", -1);
  });
  speckle(c, 17, ["i", "e"], 5);
}
function glacier(c, f) { // glacial stream; ice chunks drift right and wrap
  fillAll(c, "m");
  for (const [y0, off] of [[1, 0], [7, 5], [12, 10]]) for (let x = 0; x < T; x++) {
    const p = (x + off + f * 2) % 16;
    if (p < 3) c.set(x, y0, "n", -1);
    if (p === 5) c.set(x, y0 + 1, "l", -1);
  }
  for (const [x0, y, w] of [[2, 4, 3], [10, 9, 3]]) {
    for (let k = 0; k < w; k++) { const x = (x0 + k + f) % T; c.set(x, y, "x", -1); c.set(x, y + 1, "o", -1); c.set(x, y + 2, "l", -1); }
  }
  speckle(c, 3 + f, ["l"], 4);
}
function shore(c, f) { // meadow edge dropping to a rock lip, then the stream
  glacier(c, f);
  c.rect(0, 0, T, 4, "b", -1);
  speckle(c, 5, ["a", "c"], 7, [0, 0, 16, 3]);
  for (let x = 0; x < T; x++) { c.set(x, 4, x % 4 === 0 ? "e" : "h", -1); c.set(x, 5, (x + f * 3) % 5 === 0 ? "x" : "o", -1); c.set(x, 3, "a", -1); }
  for (const x of [3, 8, 13]) { c.set(x, 6, "o", -1); if ((x + f) % 2) c.set(x, 7, "n", -1); }
}
function firTop(c, f) { // tall narrow fir with snow on its tiers
  meadow(c, 21, 0);
  const tiers = [[8, 0, 2], [8, 3, 4], [8, 7, 6], [8, 11, 7]];
  for (const [cx, y, hw] of tiers) for (let dy = 0; dy < 4; dy++) {
    const half = Math.max(1, Math.round((hw * (dy + 1)) / 4));
    c.rect(cx - half, y + dy, half * 2, 1, dy < 2 ? "4" : "3", -1);
    c.set(cx - half, y + dy, "k", -1); c.set(cx + half - 1, y + dy, "3", -1);
    if (dy < 2) c.set(cx - half + 1, y + dy, "a", -1);
  }
  for (const [x, y, w] of [[7, 0, 2], [6, 4, 2], [4, 8, 3], [10, 9, 2], [3, 12, 3]]) c.rect(x, y, w, 1, f && y > 6 ? "x" : "w", -1);
  c.rect(1, 15, 14, 1, "3", -1);
}
function firTrunk(c) {
  meadow(c, 22, 0);
  c.rect(1, 0, 14, 2, "3", -1); c.rect(3, 0, 3, 1, "w", -1);
  c.rect(7, 2, 3, 11, "q", -1); c.rect(7, 2, 1, 11, "r", -1); c.rect(9, 2, 1, 11, "p", -1);
  c.set(8, 5, "p", -1); c.set(8, 9, "p", -1);
  c.rect(4, 12, 9, 2, "a", -1); c.rect(5, 13, 2, 1, "e", -1); c.rect(11, 12, 2, 1, "h", -1);
  box(c, 6, 2, 5, 11);
}
function cairnFence(c) { // dry-stone wall of stacked slabs
  meadow(c, 31, 0);
  let x = 0;
  for (const [L, top] of [[6, "i"], [5, "h"], [5, "i"]]) {
    c.rect(x, 7, L, 7, "f", -1); c.rect(x, 7, L, 1, top, -1); c.rect(x, 10, L, 1, "e", -1); c.rect(x, 12, L, 2, "e", -1);
    box(c, x, 6, L, 9);
    x += L;
  }
  c.rect(2, 5, 4, 1, "w", -1); c.rect(11, 5, 3, 1, "w", -1);
}
function signboard(c, f) { // log-log axes with a straight falling line; a dot walks down it
  meadow(c, 41, 0);
  c.rect(7, 12, 2, 4, "q", -1); c.rect(7, 12, 1, 4, "r", -1);
  c.rect(1, 1, 14, 11, "q", -1); c.rect(2, 2, 12, 9, "w", -1); c.rect(1, 0, 14, 1, "x", -1);
  box(c, 1, 1, 14, 11);
  c.rect(3, 3, 1, 7, "t", -1); c.rect(3, 9, 10, 1, "t", -1); // axes
  for (let k = 0; k < 8; k++) c.set(4 + k, 3 + Math.floor((k * 6) / 8), "z", -1); // power law: straight on log-log
  const k = f ? 6 : 2; c.set(4 + k, 3 + Math.floor((k * 6) / 8), "y", -1); c.set(4 + k, 2 + Math.floor((k * 6) / 8), "1", -1);
  c.set(5, 9, "v", -1); c.set(8, 9, "v", -1); c.set(11, 9, "v", -1); // decade ticks
  c.rect(5, 15, 6, 1, "a", -1);
}
function brazier(c, f) { // compute brazier on a scree path: flame height breathes
  scree(c);
  c.rect(5, 10, 6, 5, "e", -1); c.rect(5, 10, 6, 1, "h", -1); c.rect(4, 9, 8, 1, "f", -1);
  box(c, 4, 9, 8, 6);
  c.rect(6, f ? 4 : 5, 4, f ? 5 : 4, "z", -1); c.rect(7, f ? 5 : 6, 2, f ? 4 : 3, "y", -1); c.set(7, f ? 3 : 4, "1", -1);
  c.set(6, 8, "1", -1); c.set(9, 8, "1", -1);
  if (f) { c.set(3, 5, "1", -1); c.set(12, 3, "y", -1); } else { c.set(11, 6, "y", -1); }
}
function roof(c, part) { // slate roof under a snow cap
  fillAll(c, "u");
  for (let y = 4; y < T; y += 3) { c.rect(0, y + 2, T, 1, "t", -1); for (let x = (y % 2) * 2; x < T; x += 4) c.rect(x, y, 1, 2, "t", -1); }
  for (let y = 5; y < T; y += 3) for (let x = 1 + (y % 2) * 2; x < T; x += 4) c.set(x, y, "v", -1);
  c.rect(0, 0, T, 4, "w", -1); c.rect(0, 0, T, 1, "x", -1); c.rect(0, 3, T, 1, "v", -1);
  for (const x of [2, 7, 11]) c.set(x, 4, "w", -1);
  if (part === "l") { c.rect(0, 0, 1, T, "k", -1); c.rect(1, 4, 1, 12, "t", -1); }
  if (part === "r") { c.rect(15, 0, 1, T, "k", -1); c.rect(14, 4, 1, 12, "t", -1); }
}
function graniteWall(c) { // coursed granite blocks
  fillAll(c, "h");
  for (let y = 0; y < T; y += 4) {
    c.rect(0, y + 3, T, 1, "e", -1);
    for (let x = (y / 4) % 2 ? 2 : 6; x < T; x += 8) c.rect(x, y, 1, 3, "e", -1);
    c.rect(0, y, T, 1, "i", -1);
  }
  speckle(c, 9, ["f", "i"], 8);
}
function windowTile(c, f) { // timber-framed window with the furnace glow inside
  graniteWall(c);
  c.rect(3, 2, 10, 10, "q", -1); c.rect(4, 3, 8, 8, f ? "y" : "z", -1); c.rect(4, 3, 8, 2, "1", -1);
  c.rect(7, 3, 2, 8, "q", -1); c.rect(4, 7, 8, 1, "q", -1);
  box(c, 3, 2, 10, 10);
  c.rect(2, 12, 12, 2, "s", -1); c.rect(2, 13, 12, 1, "r", -1); c.rect(3, 12, 3, 1, "w", -1);
}
function door(c, f) { // timber door with a router glyph: one line splits to four, two of them lit
  graniteWall(c);
  c.rect(3, 1, 10, 15, "q", -1); c.rect(4, 2, 8, 14, "r", -1); c.rect(4, 2, 8, 1, "s", -1);
  c.rect(7, 4, 2, 2, "y", -1); // router
  c.rect(5, 6, 6, 1, "s", -1);
  const lit = f ? [0, 2] : [1, 3];
  for (let i = 0; i < 4; i++) { const x = 5 + i + (i > 1 ? 1 : 0); c.set(x, 7, lit.includes(i) ? "y" : "p", -1); c.set(x, 8, lit.includes(i) ? "1" : "p", -1); }
  c.set(10, 11, "y", -1);
  box(c, 3, 1, 10, 15);
}
function dedupCairn(c, f) { // a cairn on a plinth; one of the two identical stones flickers out
  meadow(c, 61, 0);
  c.rect(3, 13, 10, 3, "e", -1); c.rect(3, 13, 10, 1, "h", -1); box(c, 3, 13, 10, 3);
  const stones = [[4, 9, 8, "f", "i"], [5, 5, 6, "7", "8"], [6, 1, 4, "7", "8"]];
  stones.forEach(([x, y, w, m, l], i) => {
    const gone = f && i === 2; // the duplicate is sieved away
    if (gone) { for (let dx = 0; dx < w; dx += 2) c.set(x + dx, y + 2, "o", -1); c.set(x + 1, y + 1, "x", -1); return; }
    c.rect(x, y, w, 4, m, -1); c.rect(x, y, w, 1, l, -1); c.rect(x, y + 3, w, 1, "e", -1);
    box(c, x, y, w, 4);
  });
  if (!f) { c.set(2, 3, "y", -1); c.set(13, 2, "y", -1); c.set(12, 4, "1", -1); }
}
function oreCart(c) { // a cart of quarried shards on rails
  scree(c);
  c.rect(0, 13, T, 1, "p", -1); c.rect(0, 14, T, 1, "e", -1);
  c.rect(2, 7, 12, 5, "q", -1); c.rect(2, 7, 12, 1, "s", -1); c.rect(3, 9, 10, 1, "p", -1); box(c, 2, 7, 12, 5);
  c.rect(3, 4, 3, 3, "5", -1); c.rect(3, 4, 3, 1, "6", -1); box(c, 3, 4, 3, 3);
  c.rect(6, 3, 4, 4, "7", -1); c.rect(6, 3, 4, 1, "8", -1); box(c, 6, 3, 4, 4);
  c.rect(10, 5, 3, 2, "i", -1); box(c, 10, 5, 3, 2);
  for (const x of [4, 11]) { c.rect(x - 1, 11, 3, 3, "k", -1); c.set(x, 12, "h", -1); }
}
function pad(c, f) { // arena pad: four expert slots; the router lights the top-2 pair, cycling
  scree(c);
  c.rect(0, 2, 16, 12, "t", -1); box(c, 0, 2, 16, 12);
  c.rect(7, 3, 2, 2, "y", -1); c.rect(2, 5, 12, 1, "u", -1); // router feeding a bus
  const picks = [[0, 2], [1, 3], [0, 3]][f % 3];
  const cols = [["5", "6"], ["7", "8"], ["5", "6"], ["7", "8"]];
  for (let i = 0; i < 4; i++) {
    const x = 1 + i * 4; const on = picks.includes(i);
    c.rect(x, 7, 3, 5, on ? cols[i][0] : "u", -1); c.rect(x, 7, 3, 1, on ? cols[i][1] : "v", -1);
    c.rect(x + 1, 6, 1, 1, on ? "y" : "t", -1);
    if (on) { c.set(x + 1, 9, "1", -1); c.rect(x, 12, 3, 1, "y", -1); }
  }
}

const tiles = {
  grass: frames((c, f) => meadow(c, 1, f), 2),
  "grass-alt": frames((c, f) => meadow(c, 2, f, true), 2),
  flowers: frames(flowers, 2),
  path: [tile(scree)],
  water: frames(glacier, 4),
  shore: frames(shore, 4),
  "tree-top": frames(firTop, 2),
  "tree-trunk": [tile(firTrunk)],
  fence: [tile(cairnFence)],
  sign: frames(signboard, 2),
  lamp: frames(brazier, 2),
  "roof-left": [tile((c) => roof(c, "l"))],
  roof: [tile((c) => roof(c, "c"))],
  "roof-right": [tile((c) => roof(c, "r"))],
  wall: [tile(graniteWall)],
  window: frames(windowTile, 2),
  door: frames(door, 2),
  statue: frames(dedupCairn, 2),
  bench: [tile(oreCart)],
  pad: frames(pad, 3),
};
const anims = { idle: tiles.grass, ...tiles };
const fps = Object.fromEntries(Object.keys(anims).map((k) => [k, k === "idle" ? 2 : anims[k].length === 4 ? 4 : anims[k].length === 3 ? 3 : 2]));
writeFileSync("game/sprites/tiles/pretrain-peaks-tiles.ts", toModule({
  id: "pretrain-peaks-tiles", name: "PRETRAIN PEAKS TILES", exportName: "PRETRAIN_PEAKS_TILES", w: T, h: T, palette: PAL, fps, anims,
  doc: "Pretrain Peaks tileset, 16×16 opaque tiles (an alpine range where a corpus is quarried and refined: stratified scree paths of data shards, snow-tipped firs, a glacier stream, compute braziers, a signboard with a straight falling line on log-log axes (a scaling law), a dedup cairn whose duplicate stone flickers out, an ore cart of shards and a four-expert arena pad where the router lights two slots at a time). `idle` is an alias of `grass`.",
  generator: "scripts/art/pretrain-peaks.mjs",
}));
console.log("wrote pretrain peaks tiles");
