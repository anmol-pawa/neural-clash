// Generates game/sprites/tiles/tuning-terraces-tiles.ts
// Tuning Terraces: an autumn hillside of flooded rice terraces where a pretrained model is adapted
// rather than rebuilt. The stone steps are frost-grey and never move (the frozen base weights); thin
// jade channels and bamboo pipes are the only things that change (low-rank adapters). The signboard
// shows a big frozen W plus a tall thin A times a short wide B; the door carries the same two-bar
// glyph; the statue is a preference balance whose chosen bowl (gold) outweighs the rejected one; the
// bench is a teacher teapot pouring into a student cup (distillation); the arena pad is a frosted
// 4x4 base grid where a jade column A and row B light their outer product one rank at a time.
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
  k: "#1c1620",
  a: "#5a5a26", b: "#7e7a32", c: "#a8a040", d: "#d4c866", // autumn turf (shadow -> lit)
  e: "#4a5466", f: "#6c788c", h: "#98a4b6", i: "#cad4e2", // frost-grey stone: the frozen base
  l: "#2a5a5e", m: "#3e8486", n: "#7cbcb4", o: "#d2eee6", // paddy water reflecting a pale sky
  p: "#4a2c1c", q: "#6e4228", r: "#9a6034", s: "#c48a4e", // timber, bark, earth bank
  t: "#1e4a3c", u: "#2e6e52", v: "#4aa07a", // glazed roof tiles
  w: "#efe6d2", x: "#ffffff", // plaster, highlight
  y: "#ffcc3a", z: "#ff9a2a", 1: "#fff3b4", // lantern glow, chosen gold
  2: "#1e7a5a", 3: "#3cc48c", 4: "#a6f4c8", // jade adapter (LoRA) ramp
  5: "#8e1e22", 6: "#c8382e", 7: "#ee6a3a", 8: "#ffa860", // maple ramp
  9: "#6a8a2a", g: "#a8c43c", j: "#5c3a6a", // rice shoots (dark, lit), rejected plum
};

function turf(c, seed, f = 0, stones = false) { // short autumn grass, wind-combed tips
  fillAll(c, "b");
  speckle(c, seed, ["a", "c", "a", "c", "a"], 28);
  const r = rng(seed + 7);
  for (let i = 0; i < 5; i++) {
    const x = 1 + Math.floor(r() * 13), y = 3 + Math.floor(r() * 11);
    c.set(x, y, "a", -1); c.set(x + (f ? 1 : 0), y - 1, "d", -1);
  }
  if (stones) for (const [x, y, w] of [[2, 10, 4], [10, 3, 3]]) {
    c.rect(x, y, w, 2, "h", -1); c.rect(x, y, w, 1, "i", -1); c.rect(x, y + 2, w, 1, "e", -1); c.set(x - 1, y + 1, "e", -1);
  }
}
function teaFlowers(c, f) { // tea shrubs with pale blossoms, and fallen maple leaves that flip in the wind
  turf(c, 11, f);
  for (const [x, y] of [[3, 5], [11, 11]]) { c.rect(x - 2, y, 5, 3, "a", -1); c.rect(x - 1, y - 1, 3, 1, "9", -1); c.set(x, y, "w", -1); c.set(x - 2 + (f ? 4 : 0), y + 1, "x", -1); }
  for (const [x, y] of [[10, 3], [5, 12], [13, 7]]) {
    const leaf = f && x % 2 ? ["7", "8"] : ["6", "7"];
    c.set(x, y, leaf[0], -1); c.set(x + 1, y, leaf[1], -1); c.set(x, y + 1, leaf[1], -1); c.set(x - 1, y, leaf[0], -1);
  }
}
function steps(c) { // frost-grey stone steps: every riser is a frozen layer, worn smooth, never edited
  fillAll(c, "f");
  for (let s = 0; s < 4; s++) {
    const y = s * 4;
    c.rect(0, y, T, 1, "i", -1); // lit tread nose
    c.rect(0, y + 1, T, 2, "h", -1); // tread
    c.rect(0, y + 3, T, 1, "e", -1); // riser shadow
    const off = (s % 2) * 5 + 3;
    for (let x = off; x < T; x += 8) { c.set(x, y + 1, "e", -1); c.set(x, y + 2, "e", -1); } // joints
  }
  speckle(c, 17, ["i", "f"], 6);
  c.set(4, 9, "i", -1); c.set(12, 13, "i", -1); // frost glints
}
function paddy(c, f) { // flooded terrace: sky reflection, rows of rice seedlings that sway, a drifting ripple
  fillAll(c, "m");
  for (let y = 0; y < T; y++) if (y % 5 === 1) c.rect(0, y, T, 1, "n", -1);
  c.rect(0, 0, T, 1, "o", -1);
  for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) {
    const x = 2 + col * 4 + (row % 2), y = 3 + row * 5, sway = (f + row + col) % 4 < 2 ? 0 : 1;
    c.set(x, y + 1, "9", -1); c.set(x, y, "9", -1); c.set(x + sway, y - 1, "g", -1); c.set(x - 1 + sway, y - 1, "g", -1);
    c.set(x, y + 2, "l", -1); // reflection
  }
  const rx = (f * 4) % T; c.set(rx, 13, "o", -1); c.set((rx + 1) % T, 13, "o", -1); c.set((rx + 8) % T, 6, "o", -1);
}
function dyke(c, f) { // terrace bank: turf on top, an earth wall with a stone footing, then the paddy
  paddy(c, f);
  c.rect(0, 0, T, 4, "b", -1);
  speckle(c, 5, ["a", "c"], 7, [0, 0, 16, 3]);
  c.rect(0, 3, T, 1, "a", -1);
  c.rect(0, 4, T, 2, "r", -1); c.rect(0, 6, T, 1, "q", -1);
  for (let x = 1; x < T; x += 4) { c.rect(x, 4, 2, 1, "s", -1); }
  for (let x = 0; x < T; x++) c.set(x, 7, (x + f * 3) % 5 === 0 ? "o" : "n", -1);
  // a thin jade irrigation pipe pokes through the bank and trickles in
  c.rect(11, 5, 3, 1, "3", -1); c.set(11, 5, "2", -1); c.set(13, 5, "4", -1);
  c.set(14, 6 + (f % 2), "o", -1); c.set(14, 8 + ((f + 1) % 2), "n", -1);
}
function mapleTop(c, f) { // rounded maple crown in three clusters; a leaf drifts down
  turf(c, 21, 0);
  for (const [cx, cy, rx, ry] of [[5, 6, 5, 5], [11, 5, 5, 5], [8, 10, 7, 5]]) c.disc(cx, cy, rx + 1, ry + 1, "k", -1);
  for (const [cx, cy, rx, ry] of [[5, 6, 5, 5], [11, 5, 5, 5], [8, 10, 7, 5]]) c.ellipse(cx, cy, rx, ry, ["5", "6", "7", "8"], { part: -1 });
  const r = rng(23); // leaf texture: lit tufts up-left, shadow notches down-right
  for (let n = 0; n < 40; n++) {
    const x = 1 + Math.floor(r() * 14), y = 1 + Math.floor(r() * 13);
    if (c.px[y][x] === "k" || c.px[y][x + 1] === "k" || c.px[y + 1]?.[x] === "k") continue;
    const lit = x + y < 14;
    c.set(x, y, lit ? "8" : "5", -1); c.set(x + 1, y, lit ? "7" : "6", -1); c.set(x, y + 1, lit ? "7" : "5", -1);
  }
  for (const [x, y] of [[2, 11], [13, 12], [7, 14]]) c.set(x, y, "5", -1);
  c.rect(1, 15, 14, 1, "a", -1);
  const ly = f ? 13 : 11, lx = f ? 14 : 13; c.set(lx, ly, "7", -1); c.set(lx, ly + 1, "6", -1);
}
function mapleTrunk(c) {
  turf(c, 22, 0);
  c.ellipse(8, 0, 7, 2, ["5", "6", "7", "7"], { part: -1 });
  c.rect(7, 2, 3, 11, "q", -1); c.rect(7, 2, 1, 11, "r", -1); c.rect(9, 2, 1, 11, "p", -1);
  c.line(9, 5, 12, 2, "p", -1); c.line(7, 6, 4, 3, "q", -1); // forked limbs
  c.rect(4, 12, 9, 2, "a", -1); c.rect(5, 13, 2, 1, "p", -1);
  c.set(3, 14, "6", -1); c.set(12, 13, "7", -1); c.set(13, 14, "6", -1); // fallen leaves
  box(c, 6, 2, 5, 11);
}
function bambooFence(c) { // lashed bamboo culms with nodes
  turf(c, 31, 0);
  for (let x = 1; x < T; x += 3) {
    c.rect(x, 4, 2, 11, "c", -1); c.rect(x, 4, 1, 11, "d", -1);
    c.set(x, 7, "a", -1); c.set(x + 1, 7, "a", -1); c.set(x, 11, "a", -1); c.set(x + 1, 11, "a", -1); // nodes
    c.set(x, 3, "k", -1); c.set(x + 1, 3, "k", -1); c.set(x, 15, "a", -1);
  }
  c.rect(0, 8, T, 2, "q", -1); c.rect(0, 8, T, 1, "s", -1); // rail
  for (let x = 2; x < T; x += 6) c.set(x, 9, "p", -1); // lashings
}
function signboard(c, f) { // W (frozen, grey, with a lock) + A (tall thin jade) x B (short wide jade)
  turf(c, 41, 0);
  c.rect(7, 12, 2, 4, "q", -1); c.rect(7, 12, 1, 4, "r", -1);
  c.rect(1, 1, 14, 11, "q", -1); c.rect(2, 2, 12, 9, "w", -1); c.rect(1, 0, 14, 1, "s", -1);
  box(c, 1, 1, 14, 11);
  c.rect(3, 3, 5, 5, "h", -1); c.rect(3, 3, 5, 1, "i", -1); box(c, 3, 3, 5, 5, "e"); // W
  c.set(5, 5, "e", -1); c.set(5, 4, "f", -1); // padlock
  c.set(9, 5, "e", -1); c.set(8, 5, "e", -1); c.set(10, 5, "e", -1); c.set(9, 4, "e", -1); c.set(9, 6, "e", -1); // +
  const lit = f ? ["3", "4"] : ["2", "3"];
  c.rect(11, 3, 1, 5, lit[0], -1); c.set(11, 3, lit[1], -1); // A: d x r, a thin column
  c.rect(4, 9, 7, 1, lit[0], -1); c.set(4, 9, lit[1], -1); // B: r x k, a thin row
  if (f) { c.set(12, 2, "4", -1); c.set(11, 9, "4", -1); }
  c.rect(5, 15, 6, 1, "a", -1);
}
function stoneLantern(c, f) { // a stone lantern on the steps; the flame breathes
  steps(c);
  c.rect(6, 13, 4, 3, "e", -1); c.rect(7, 10, 2, 3, "f", -1); // foot and post
  c.rect(4, 5, 8, 5, "f", -1); c.rect(4, 5, 8, 1, "h", -1); box(c, 4, 5, 8, 5); // fire box
  c.rect(6, 6, 4, 3, f ? "y" : "z", -1); c.rect(7, f ? 6 : 7, 2, f ? 2 : 1, "1", -1); // window glow
  c.rect(3, 3, 10, 2, "e", -1); c.rect(4, 3, 8, 1, "h", -1); c.rect(6, 2, 4, 1, "f", -1); c.set(7, 1, "i", -1); c.set(8, 1, "i", -1); // cap
  box(c, 3, 3, 10, 2);
  if (f) { c.set(2, 7, "1", -1); c.set(13, 6, "y", -1); } else c.set(13, 8, "y", -1);
}
function roof(c, part) { // glazed jade-green tiles in curved rows under a grey ridge
  fillAll(c, "u");
  for (let y = 3; y < T; y += 3) { c.rect(0, y + 2, T, 1, "t", -1); for (let x = (y % 2) * 2; x < T; x += 4) { c.rect(x, y, 1, 2, "t", -1); c.set(x + 1, y, "v", -1); } }
  c.rect(0, 0, T, 3, "f", -1); c.rect(0, 0, T, 1, "i", -1); c.rect(0, 2, T, 1, "e", -1);
  if (part === "l") { c.rect(0, 0, 1, T, "k", -1); c.rect(1, 3, 1, 13, "t", -1); c.set(1, 0, "h", -1); c.set(0, 0, "i", -1); }
  if (part === "r") { c.rect(15, 0, 1, T, "k", -1); c.rect(14, 3, 1, 13, "t", -1); c.set(14, 0, "h", -1); c.set(15, 0, "i", -1); }
}
function plasterWall(c) { // whitewashed plaster between dark timber posts and a sill beam
  fillAll(c, "w");
  speckle(c, 9, ["i", "x"], 10);
  c.rect(0, 0, 2, T, "q", -1); c.rect(14, 0, 2, T, "q", -1); c.rect(0, 0, 1, T, "r", -1); c.rect(14, 0, 1, T, "r", -1);
  c.rect(0, 12, T, 4, "e", -1); c.rect(0, 12, T, 1, "h", -1); c.rect(0, 14, T, 1, "f", -1); // stone footing
}
function paperWindow(c, f) { // lattice paper window glowing from within
  plasterWall(c);
  c.rect(3, 2, 10, 9, "q", -1); c.rect(4, 3, 8, 7, f ? "1" : "y", -1);
  for (let x = 6; x < 12; x += 3) c.rect(x, 3, 1, 7, "r", -1);
  for (let y = 5; y < 10; y += 3) c.rect(4, y, 8, 1, "r", -1);
  box(c, 3, 2, 10, 9);
}
function slidingDoor(c, f) { // timber sliding door with the adapter glyph: a tall jade bar and a wide jade bar
  plasterWall(c);
  c.rect(3, 1, 10, 15, "q", -1); c.rect(4, 2, 8, 14, "r", -1); c.rect(4, 2, 8, 1, "s", -1);
  c.rect(7, 2, 1, 14, "p", -1); // the two leaves meet
  const g = f ? ["3", "4"] : ["2", "3"];
  c.rect(5, 4, 1, 6, g[0], -1); c.set(5, 4, g[1], -1); // A
  c.rect(8, 6, 3, 1, g[0], -1); c.set(8, 6, g[1], -1); // B
  c.set(6, 12, "y", -1); c.set(9, 12, "y", -1); // pulls
  box(c, 3, 1, 10, 15);
}
function preferenceScale(c, f) { // a balance: the chosen (gold) bowl sinks, the rejected (plum) bowl rises
  turf(c, 61, 0);
  c.rect(3, 13, 10, 3, "e", -1); c.rect(3, 13, 10, 1, "h", -1); box(c, 3, 13, 10, 3); // plinth
  c.rect(7, 4, 2, 9, "q", -1); c.rect(7, 4, 1, 9, "s", -1); // post
  const tilt = f ? 2 : 1;
  c.line(2, 4 + tilt, 13, 4 - tilt, "p", -1); c.set(8, 3, "y", -1); // beam and pivot
  const ly = 7 + tilt, ry = 7 - tilt;
  const bowl = (x, y, top, mid, low) => { // a shallow dish: rim, body, foot
    c.rect(x - 1, y, 7, 1, "k", -1); c.rect(x, y, 5, 1, top, -1);
    c.rect(x - 1, y + 1, 7, 1, "k", -1); c.rect(x, y + 1, 5, 1, mid, -1);
    c.rect(x, y + 2, 5, 1, "k", -1); c.rect(x + 1, y + 2, 3, 1, low, -1);
  };
  c.line(3, 4 + tilt, 3, ly - 1, "p", -1); c.line(12, 4 - tilt, 12, ry - 1, "p", -1); // cords
  bowl(1, ly, "1", "y", "z"); // chosen: heavy with gold
  bowl(10, ry, "f", "j", "j"); // rejected: light
  if (f) { c.set(1, ly - 2, "1", -1); c.set(5, ly - 3, "y", -1); }
}
function teaService(c) { // distillation: the big teacher teapot pours into a small student cup
  steps(c);
  c.disc(6, 9, 6, 5, "k", -1); c.ellipse(6, 9, 5, 4, ["e", "f", "h", "i"], { part: -1 }); // pot body (frozen teacher)
  c.rect(4, 4, 4, 1, "f", -1); c.set(5, 3, "h", -1); c.set(6, 3, "h", -1); // lid
  c.line(11, 8, 13, 6, "f", -1); c.set(13, 6, "h", -1); // spout
  c.line(1, 8, 1, 11, "q", -1); // handle
  c.set(13, 7, "n", -1); c.set(13, 9, "n", -1); c.set(13, 10, "o", -1); // pour
  c.rect(11, 11, 4, 3, "3", -1); c.rect(11, 11, 4, 1, "4", -1); box(c, 11, 11, 4, 3); // student cup (jade)
  c.set(6, 7, "x", -1);
}
function pad(c, f) { // arena pad: a frosted 4x4 base grid; jade A column and B row light their outer product
  steps(c);
  c.rect(0, 1, 16, 14, "e", -1); box(c, 0, 1, 16, 14);
  const a = [[1, 0, 1, 0], [0, 1, 1, 0], [1, 1, 0, 1]][f % 3], b = [[0, 1, 1, 0], [1, 0, 0, 1], [1, 1, 0, 0]][f % 3];
  for (let i = 0; i < 4; i++) { // A (left column) and B (top row)
    c.rect(1, 4 + i * 3, 2, 2, a[i] ? "3" : "2", -1); if (a[i]) c.set(1, 4 + i * 3, "4", -1);
    c.rect(4 + i * 3, 2, 2, 1, b[i] ? "3" : "2", -1); if (b[i]) c.set(4 + i * 3, 2, "4", -1);
  }
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const on = a[i] && b[j], x = 4 + j * 3, y = 4 + i * 3;
    c.rect(x, y, 2, 2, on ? "3" : "f", -1); c.set(x, y, on ? "4" : "h", -1);
  }
}

const tiles = {
  grass: frames((c, f) => turf(c, 1, f), 2),
  "grass-alt": frames((c, f) => turf(c, 2, f, true), 2),
  flowers: frames(teaFlowers, 2),
  path: [tile(steps)],
  water: frames(paddy, 4),
  shore: frames(dyke, 4),
  "tree-top": frames(mapleTop, 2),
  "tree-trunk": [tile(mapleTrunk)],
  fence: [tile(bambooFence)],
  sign: frames(signboard, 2),
  lamp: frames(stoneLantern, 2),
  "roof-left": [tile((c) => roof(c, "l"))],
  roof: [tile((c) => roof(c, "c"))],
  "roof-right": [tile((c) => roof(c, "r"))],
  wall: [tile(plasterWall)],
  window: frames(paperWindow, 2),
  door: frames(slidingDoor, 2),
  statue: frames(preferenceScale, 2),
  bench: [tile(teaService)],
  pad: frames(pad, 3),
};
const anims = { idle: tiles.grass, ...tiles };
const fps = Object.fromEntries(Object.keys(anims).map((k) => [k, k === "idle" ? 2 : anims[k].length === 4 ? 4 : anims[k].length === 3 ? 3 : 2]));
writeFileSync("game/sprites/tiles/tuning-terraces-tiles.ts", toModule({
  id: "tuning-terraces-tiles", name: "TUNING TERRACES TILES", exportName: "TUNING_TERRACES_TILES", w: T, h: T, palette: PAL, fps, anims,
  doc: "Tuning Terraces tileset, 16×16 opaque tiles (an autumn hillside of flooded rice terraces where a pretrained model is adapted, not rebuilt: frost-grey stone steps that never change (the frozen base), swaying paddies fed by thin jade pipes (low-rank adapters), red maples, bamboo fences, a signboard of a frozen W plus a thin A times a thin B, a preference balance whose chosen gold bowl outweighs the rejected one, a teacher teapot pouring into a student cup (distillation) and a frosted 4×4 arena pad where a jade column and row light their outer product). `idle` is an alias of `grass`.",
  generator: "scripts/art/tuning-terraces.mjs",
}));
console.log("wrote tuning terraces tiles");
