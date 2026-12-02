// Generates game/sprites/tiles/token-tundra-tiles.ts
// Token Tundra: a snowfield where text freezes into blocks. Paths are laid from ice bricks of
// uneven length (subword tokens), signboards show three token bars fusing into two (a BPE merge),
// the totem is a stack of token blocks, and the arena pad is a row of four tokens where a glowing
// merge bracket slides along the most frequent adjacent pair. Original.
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
  k: "#141a2c",
  a: "#8ea4c8", b: "#b4c8e4", c: "#dce8f6", d: "#f6fbff", // snow (shadow -> lit)
  e: "#1c3e6a", f: "#2c64a0", h: "#58a0d4", i: "#a6dcf4", // ice and meltwater
  l: "#16382e", m: "#245a40", n: "#3a8456", o: "#6cb27a", // pine
  p: "#3c2618", q: "#5e3c22", r: "#865a34", s: "#b0844e", // timber
  t: "#5c2a52", u: "#8c4078", v: "#c26aa6", // token block A (plum)
  w: "#1e5a5e", x: "#2c8a8a", y: "#5cc4b8", // token block B (teal)
  z: "#ffcf4a", 1: "#fff2a8", 2: "#ff8a3c", // merge glow, lantern
  3: "#6a5a8a", 4: "#9a8cbc", // frost berry
  5: "#5a6478", 6: "#8892a8", 7: "#b8c0d0", // stone
};

function snow(c, seed, f = 0, tufts = false) { // wind-packed snow with a twinkle
  fillAll(c, "c");
  speckle(c, seed, ["b", "d", "b", "d"], 22);
  speckle(c, seed + 5, ["a"], 3);
  for (let x = 0; x < T; x++) if ((x + seed) % 7 === 0) c.set(x, (seed * 3 + x) % T, "b", -1);
  if (tufts) for (const [x, y] of [[3, 11], [11, 5]]) { c.set(x, y, "n", -1); c.set(x + 1, y - 1, "o", -1); c.set(x + 2, y, "m", -1); }
  const r = rng(seed + 9); const sx = Math.floor(r() * 14) + 1, sy = Math.floor(r() * 14) + 1;
  if (f) { c.set(sx, sy, "d", -1); c.set(sx - 1, sy, "i", -1); c.set(sx + 1, sy, "i", -1); c.set(sx, sy - 1, "i", -1); c.set(sx, sy + 1, "i", -1); }
}
function shrubs(c, f) { // frost-berry shrubs poking through the snow
  snow(c, 11, 0);
  for (const [x, y] of [[2, 9], [9, 4], [10, 12]]) {
    const lean = f && x % 2 === 0 ? 1 : 0;
    c.rect(x, y, 4, 3, "m", -1); c.rect(x + 1, y - 1, 2, 1, "n", -1); c.set(x + 1 + lean, y - 2, "o", -1);
    c.set(x, y + 2, "l", -1); c.set(x + 3, y + 2, "l", -1);
    c.set(x + 1, y + 1, "3", -1); c.set(x + 2, y, "4", -1);
    c.rect(x - 1, y + 3, 6, 1, "a", -1);
  }
}
function brickPath(c) { // ice bricks of uneven length: a sentence frozen into subword tokens
  fillAll(c, "b");
  const rows = [[5, 3, 6, 2], [2, 7, 4, 3], [6, 4, 2, 4], [3, 5, 5, 3]];
  rows.forEach((lens, ri) => {
    let x = 0; const y = ri * 4;
    for (const L of lens) {
      c.rect(x, y, L, 3, "c", -1); c.rect(x, y, L, 1, "d", -1); c.set(x + L - 1, y + 2, "a", -1);
      x += L;
      if (x < T) c.rect(x - 1, y, 1, 3, "a", -1);
    }
    c.rect(0, y + 3, T, 1, "a", -1);
  });
  speckle(c, 17, ["i"], 4);
}
function meltwater(c, f) { // dark meltwater with ice floes drifting right and wrapping
  fillAll(c, "f");
  for (const [y0, off] of [[2, 0], [8, 6], [13, 11]]) for (let x = 0; x < T; x++) {
    const p = (x + off + f * 2) % 16;
    if (p < 2) c.set(x, y0, "h", -1);
    if (p === 4) c.set(x, y0 + 1, "e", -1);
  }
  const floes = [[1, 4, 5], [9, 10, 4]];
  for (const [x0, y, w] of floes) {
    for (let k = 0; k < w; k++) { const x = (x0 + k + f) % T; c.set(x, y, "d", -1); c.set(x, y + 1, "i", -1); c.set(x, y + 2, "e", -1); }
  }
  speckle(c, 3 + f, ["e"], 4);
}
function iceShore(c, f) { // snowbank meeting the water with an ice rim
  meltwater(c, f);
  c.rect(0, 0, T, 4, "c", -1);
  speckle(c, 5, ["b", "d"], 7, [0, 0, 16, 3]);
  for (let x = 0; x < T; x++) { c.set(x, 4, "i", -1); c.set(x, 5, (x + f * 3) % 5 === 0 ? "d" : "h", -1); c.set(x, 3, "a", -1); }
  for (const x of [2, 7, 12]) { c.set(x, 6, "i", -1); if ((x + f) % 2) c.set(x, 7, "i", -1); }
}
function pineTop(c, f) { // snow-laden pine, tiers drawn back to front
  snow(c, 21, 0);
  const tiers = [[8, 1, 3], [8, 5, 5], [8, 9, 7]];
  for (const [cx, y, hw] of tiers) for (let dy = 0; dy < 5; dy++) {
    const half = Math.round((hw * (dy + 1)) / 5);
    c.rect(cx - half, y + dy, half * 2, 1, dy < 2 ? "n" : "m", -1);
    c.set(cx - half, y + dy, "k", -1); c.set(cx + half - 1, y + dy, "l", -1);
  }
  for (const [x, y, w] of [[7, 1, 2], [5, 6, 4], [3, 10, 5], [10, 10, 3]]) c.rect(x, y, w, 1, "d", -1);
  c.rect(7, 0, 2, 1, "k", -1);
  if (f) { c.set(12, 7, "d", -1); c.set(13, 9, "c", -1); } else { c.set(4, 8, "d", -1); }
  c.rect(1, 14, 14, 2, "m", -1); c.rect(1, 15, 14, 1, "l", -1);
}
function pineTrunk(c) {
  snow(c, 22, 0);
  c.rect(1, 0, 14, 3, "m", -1); c.rect(1, 2, 14, 1, "l", -1); c.rect(3, 0, 4, 1, "d", -1);
  c.rect(6, 3, 4, 10, "q", -1); c.rect(6, 3, 1, 10, "r", -1); c.rect(9, 3, 1, 10, "p", -1);
  c.set(7, 6, "p", -1); c.set(8, 10, "p", -1);
  c.rect(3, 12, 10, 2, "a", -1); c.rect(4, 12, 8, 1, "d", -1);
  box(c, 5, 3, 6, 10);
}
function blockFence(c) { // low wall of ice blocks, each block a different token length
  snow(c, 31, 0);
  let x = 0;
  for (const [L, col] of [[5, "c"], [4, "i"], [7, "c"]]) {
    c.rect(x, 6, L, 8, col, -1); c.rect(x, 6, L, 2, "d", -1); c.rect(x, 12, L, 2, col === "i" ? "h" : "b", -1);
    box(c, x, 5, L, 10);
    x += L;
  }
  c.rect(0, 4, T, 1, "d", -1);
}
function signboard(c, f) { // three token bars (frame 0) fuse into two (frame 1): one BPE merge
  snow(c, 41, 0);
  c.rect(7, 11, 2, 5, "q", -1); c.rect(7, 11, 1, 5, "r", -1);
  c.rect(1, 1, 14, 10, "q", -1); c.rect(2, 2, 12, 8, "p", -1); c.rect(1, 0, 14, 1, "d", -1);
  box(c, 1, 1, 14, 10);
  if (f === 0) {
    c.rect(3, 4, 3, 4, "v", -1); c.rect(3, 4, 3, 1, "1", -1);
    c.rect(7, 4, 2, 4, "y", -1); c.rect(7, 4, 2, 1, "d", -1);
    c.rect(10, 4, 3, 4, "v", -1); c.rect(10, 4, 3, 1, "1", -1);
  } else {
    c.rect(3, 4, 6, 4, "z", -1); c.rect(3, 4, 6, 1, "1", -1); c.set(5, 6, "2", -1); c.set(6, 6, "2", -1);
    c.rect(10, 4, 3, 4, "v", -1); c.rect(10, 4, 3, 1, "1", -1);
  }
  c.rect(5, 15, 6, 1, "a", -1);
}
function iceLantern(c, f) { // carved ice lantern with a flickering flame, on a brick path
  brickPath(c);
  c.rect(4, 4, 8, 11, "i", -1); c.rect(4, 4, 2, 11, "d", -1); c.rect(10, 4, 2, 11, "h", -1);
  c.rect(6, 7, 4, 5, f ? "1" : "z", -1); c.rect(7, f ? 8 : 9, 2, 3, "2", -1);
  c.rect(3, 3, 10, 1, "d", -1); c.rect(3, 14, 10, 1, "a", -1);
  box(c, 3, 3, 10, 12);
  if (f) { c.set(2, 6, "1", -1); c.set(13, 8, "1", -1); }
}
function roof(c, part) { // snow-capped shingle roof with icicles at the eave
  fillAll(c, "q");
  for (let y = 4; y < T; y += 3) { c.rect(0, y + 2, T, 1, "p", -1); for (let x = (y % 2) * 3; x < T; x += 6) c.rect(x, y, 1, 2, "p", -1); }
  c.rect(0, 0, T, 5, "d", -1); c.rect(0, 4, T, 1, "b", -1);
  for (const x of [1, 4, 6, 9, 12, 14]) c.rect(x, 5, 1, (x % 3) + 1, "i", -1);
  speckle(c, 7, ["c"], 4, [0, 0, 16, 4]);
  if (part === "l") { c.rect(0, 0, 1, T, "k", -1); c.rect(1, 5, 1, 11, "p", -1); }
  if (part === "r") { c.rect(15, 0, 1, T, "k", -1); c.rect(14, 5, 1, 11, "p", -1); }
}
function iceWall(c) { // packed ice-block masonry
  fillAll(c, "c");
  for (let y = 0; y < T; y += 5) {
    c.rect(0, y + 4, T, 1, "a", -1);
    for (let x = (y / 5) % 2 ? 3 : 7; x < T; x += 8) c.rect(x, y, 1, 4, "a", -1);
    c.rect(0, y, T, 1, "d", -1);
  }
  speckle(c, 9, ["i", "b"], 5);
}
function windowTile(c, f) { // frosted window with a warm glow behind
  iceWall(c);
  c.rect(3, 2, 10, 10, "q", -1); c.rect(4, 3, 8, 8, f ? "2" : "z", -1); c.rect(4, 3, 8, 2, "1", -1);
  c.rect(7, 3, 2, 8, "q", -1); c.rect(4, 6, 8, 1, "q", -1);
  for (const [x, y] of [[4, 3], [5, 3], [4, 4], [11, 10], [10, 10], [11, 9]]) c.set(x, y, "d", -1);
  box(c, 3, 2, 10, 10);
  c.rect(2, 12, 12, 2, "d", -1); c.rect(2, 13, 12, 1, "b", -1);
}
function door(c, f) { // timber door with a merge glyph: two blocks and a bracket
  iceWall(c);
  c.rect(3, 1, 10, 15, "q", -1); c.rect(4, 2, 8, 14, "r", -1); c.rect(4, 2, 8, 1, "s", -1);
  c.rect(5, 5, 2, 3, f ? "z" : "v", -1); c.rect(9, 5, 2, 3, f ? "z" : "y", -1);
  c.rect(5, 9, 6, 1, f ? "1" : "s", -1); c.set(5, 8, f ? "1" : "s", -1); c.set(10, 8, f ? "1" : "s", -1);
  c.set(10, 11, "z", -1);
  box(c, 3, 1, 10, 15);
}
function totem(c, f) { // a stack of token blocks; the top pair glows as it is merged
  snow(c, 61, 0);
  c.rect(3, 13, 10, 3, "5", -1); c.rect(3, 13, 10, 1, "7", -1); box(c, 3, 13, 10, 3);
  const blocks = [[4, 9, 8, "w", "x", "y"], [5, 5, 6, "t", "u", "v"], [6, 1, 4, "w", "x", "y"]];
  blocks.forEach(([x, y, w, d, m, l], i) => {
    const hot = f && i === 2;
    c.rect(x, y, w, 4, hot ? "z" : m, -1); c.rect(x, y, w, 1, hot ? "1" : l, -1); c.rect(x, y + 3, w, 1, hot ? "2" : d, -1);
    box(c, x, y, w, 4);
  });
  if (f) { c.set(2, 2, "1", -1); c.set(13, 1, "1", -1); }
}
function sled(c) { // a cargo sled loaded with two token blocks
  snow(c, 71, 0);
  c.rect(1, 12, 14, 1, "s", -1); c.rect(0, 11, 2, 1, "s", -1); c.rect(1, 13, 14, 1, "p", -1);
  c.rect(3, 10, 1, 2, "q", -1); c.rect(12, 10, 1, 2, "q", -1);
  c.rect(2, 8, 12, 2, "r", -1); c.rect(2, 8, 12, 1, "s", -1); box(c, 2, 8, 12, 2);
  c.rect(3, 4, 5, 4, "u", -1); c.rect(3, 4, 5, 1, "v", -1); box(c, 3, 4, 5, 4);
  c.rect(8, 5, 4, 3, "x", -1); c.rect(8, 5, 4, 1, "y", -1); box(c, 8, 5, 4, 3);
  c.rect(1, 14, 14, 1, "a", -1);
}
function pad(c, f) { // arena pad: four tokens; a merge bracket slides across the pairs
  brickPath(c);
  c.rect(0, 2, 16, 12, "e", -1); box(c, 0, 2, 16, 12);
  const cols = [["u", "v"], ["x", "y"], ["u", "v"], ["x", "y"]];
  for (let i = 0; i < 4; i++) { const x = 1 + i * 4 - (i > 0 ? 0 : 0); c.rect(x, 6, 3, 5, cols[i][0], -1); c.rect(x, 6, 3, 1, cols[i][1], -1); }
  const p = f % 3; const x0 = 1 + p * 4;
  c.rect(x0, 6, 7, 5, "z", -1); c.rect(x0, 6, 7, 1, "1", -1); c.rect(x0 + 3, 7, 1, 3, "2", -1);
  c.rect(x0, 4, 7, 1, "1", -1); c.set(x0, 5, "1", -1); c.set(x0 + 6, 5, "1", -1);
  c.rect(1, 12, 14, 1, "h", -1);
}

const tiles = {
  grass: frames((c, f) => snow(c, 1, f), 2),
  "grass-alt": frames((c, f) => snow(c, 2, f, true), 2),
  flowers: frames(shrubs, 2),
  path: [tile(brickPath)],
  water: frames(meltwater, 4),
  shore: frames(iceShore, 4),
  "tree-top": frames(pineTop, 2),
  "tree-trunk": [tile(pineTrunk)],
  fence: [tile(blockFence)],
  sign: frames(signboard, 2),
  lamp: frames(iceLantern, 2),
  "roof-left": [tile((c) => roof(c, "l"))],
  roof: [tile((c) => roof(c, "c"))],
  "roof-right": [tile((c) => roof(c, "r"))],
  wall: [tile(iceWall)],
  window: frames(windowTile, 2),
  door: frames(door, 2),
  statue: frames(totem, 2),
  bench: [tile(sled)],
  pad: frames(pad, 3),
};
const anims = { idle: tiles.grass, ...tiles };
const fps = Object.fromEntries(Object.keys(anims).map((k) => [k, k === "idle" ? 2 : anims[k].length === 4 ? 4 : anims[k].length === 3 ? 3 : 2]));
writeFileSync("game/sprites/tiles/token-tundra-tiles.ts", toModule({
  id: "token-tundra-tiles", name: "TOKEN TUNDRA TILES", exportName: "TOKEN_TUNDRA_TILES", w: T, h: T, palette: PAL, fps, anims,
  doc: "Token Tundra tileset, 16×16 opaque tiles (a snowfield where text freezes into blocks: paths of uneven ice bricks like subword tokens, snow-laden pines, meltwater with drifting floes, ice lanterns, a signboard where three token bars fuse into two, a token totem and a four-token arena pad with a sliding merge bracket). `idle` is an alias of `grass`.",
  generator: "scripts/art/token-tundra.mjs",
}));
console.log("wrote token tundra tiles");
