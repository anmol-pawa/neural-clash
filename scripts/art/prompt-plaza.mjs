// Generates game/sprites/tiles/prompt-plaza-tiles.ts
// Prompt Plaza: a printers' square in full sun, where wording is treated as engineering. Terracotta
// roofs and limestone paving sit under violet jacaranda trees beside an ink-teal canal. The template
// board shows a strict slot: empty braces, a value sliding in, the filled line. The railing's
// finials are curly braces. The statue is the validator press: a reply is stamped with a red cross,
// repaired, then stamped with a green tick (validate-repair-retry). The type case on the terrace is
// the context budget: required blocks first, optional ones only while the gauge has room. The flower
// bed is few-shot prompting: three example pairs, then a bud that opens to match them. The arena pad
// is self-consistency: five sampled answers vote and the centre takes the majority colour, which the
// script counts rather than hard-codes. Original.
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
/** Pixel glyphs drawn from rows of "#". */
const glyph = (c, x, y, rows, ch) => rows.forEach((row, j) => [...row].forEach((p, i) => { if (p === "#") c.set(x + i, y + j, ch, -1); }));
const LBRACE = [".##", ".#.", "#..", ".#.", ".##"];
const RBRACE = ["##.", ".#.", "..#", ".#.", "##."];

const PAL = {
  k: "#241a2e",
  a: "#4f7a3e", b: "#6c9a4a", c: "#88b45a", d: "#b4d47a", // sunlit lawn
  e: "#a08a74", f: "#cdb698", h: "#e2d0b2", i: "#f6ead0", // limestone paving
  l: "#0e4a5c", m: "#17707e", n: "#2f9c9e", o: "#9ae4d4", // ink-teal canal
  p: "#4a2c2a", q: "#74443a", r: "#9c6248", // bark and timber
  s: "#8c3526", t: "#b84e32", u: "#dc7448", v: "#f4a070", // terracotta
  w: "#d8c4b0", x: "#f2e6d2", y: "#ffffff", // stucco, paper
  1: "#4c3478", 2: "#7450a8", 3: "#9c78d0", 4: "#cdb0f0", // jacaranda violet
  5: "#34324a", 6: "#56566e", 7: "#8e90a6", // wrought iron, type metal
  8: "#c88a1c", 9: "#ffd050", // brass, lamplight
  g: "#2a9a58", j: "#7ae08c", // valid green
  z: "#d8344a", // invalid red
};

function lawn(c, seed, f = 0, petals = false) { // clipped lawn; the alternate has fallen jacaranda petals
  fillAll(c, "b");
  speckle(c, seed, ["a", "c", "c", "a"], 22);
  const r = rng(seed + 7);
  for (let i = 0; i < 4; i++) {
    const x = 1 + Math.floor(r() * 13), y = 3 + Math.floor(r() * 11);
    c.set(x, y, "a", -1); c.set(x + (f ? 1 : 0), y - 1, "d", -1);
  }
  if (petals) for (const [x, y] of [[3, 4], [10, 2], [12, 9], [5, 12]]) { c.set(x + f, y, "4", -1); c.set(x + f + 1, y, "3", -1); c.set(x + f, y + 1, "a", -1); }
}
function fewShot(c, f) { // three worked examples (leaf pair + coral bloom), then a bud that opens to match
  lawn(c, 11);
  c.rect(0, 3, T, 11, "q", -1); c.rect(0, 3, T, 1, "r", -1); c.rect(0, 13, T, 1, "p", -1); // raised bed
  c.rect(0, 14, T, 1, "a", -1);
  speckle(c, 13, ["p", "r"], 14, [0, 5, T, 7]);
  const bloom = (x, y, open) => {
    c.rect(x + 1, y + 2, 1, 3, "a", -1); c.set(x, y + 4, "c", -1); c.set(x + 2, y + 3, "c", -1);
    if (open) { c.rect(x, y, 3, 2, "u", -1); c.set(x, y, "v", -1); c.set(x + 1, y, "9", -1); c.set(x + 2, y + 1, "t", -1); }
    else { c.set(x + 1, y + 1, "t", -1); c.set(x + 1, y + 2, "c", -1); }
  };
  bloom(2, 2, true); bloom(10, 2, true); bloom(2, 8, true); bloom(10, 8, f === 1);
}
function paving(c) { // limestone flags with small terracotta keystones at the joints
  fillAll(c, "h");
  for (const [x, y, w, h] of [[0, 0, 8, 8], [8, 0, 8, 8], [0, 8, 8, 8], [8, 8, 8, 8]]) {
    c.rect(x, y, w, 1, "i", -1); c.rect(x + w - 1, y, 1, h, "f", -1); c.rect(x, y + h - 1, w, 1, "f", -1);
  }
  speckle(c, 17, ["f", "i"], 9);
  c.rect(7, 7, 2, 2, "e", -1); c.set(15, 15, "e", -1);
}
function canal(c, f) { // ink-teal water: slow swells, with a sun glint that travels
  fillAll(c, "m");
  for (const [y0, off] of [[2, 0], [7, 6], [12, 11]]) for (let x = 0; x < T; x++) {
    const p = (x + off + f * 4) % T;
    if (p < 6) c.set(x, y0 + (p > 1 && p < 4 ? -1 : 0), "n", -1);
    if (p > 0 && p < 5) c.set(x, y0 + 1, "l", -1);
    if (p === 2) c.set(x, y0 - 1, "o", -1);
  }
}
function quay(c, f) { // limestone coping over a glazed mosaic wall
  canal(c, f);
  c.rect(0, 0, T, 3, "h", -1); c.rect(0, 0, T, 1, "i", -1); c.rect(0, 3, T, 1, "e", -1);
  c.set(7, 1, "f", -1); c.set(7, 2, "f", -1); c.set(15, 1, "f", -1); c.set(15, 2, "f", -1);
  for (let x = 0; x < T; x++) for (let y = 0; y < 3; y++) c.set(x, 4 + y, (x + y) % 4 === 0 ? "9" : (x + y) % 4 === 2 ? "x" : "u", -1);
  c.rect(0, 7, T, 1, "l", -1);
  for (let x = 0; x < T; x++) if ((x + f * 3) % 6 < 2) c.set(x, 8, "o", -1);
}
function jacarandaTop(c, f) { // violet crown in clusters; one petal drifts down
  lawn(c, 21);
  const blobs = [[5, 6, 5, 5], [11, 6, 4.6, 5], [8, 10, 6.6, 4.6]];
  for (const [x, y, rx, ry] of blobs) c.disc(x, y, rx + 1, ry + 1, "k", -1);
  for (const [x, y, rx, ry] of blobs) c.ellipse(x, y, rx, ry, ["1", "2", "3", "4"], { part: -1, bias: -0.12 });
  const r = rng(29);
  for (let n = 0; n < 26; n++) { // blossom sprays: light over shadow
    const x = 2 + Math.floor(r() * 12), y = 2 + Math.floor(r() * 11);
    if (!"1234".includes(c.px[y][x]) || !"1234".includes(c.px[y + 1][x])) continue;
    c.set(x, y, x + y < 15 ? "4" : "3", -1); c.set(x, y + 1, x + y < 15 ? "2" : "1", -1);
  }
  c.set(f ? 15 : 14, f ? 14 : 12, "4", -1);
}
function jacarandaTrunk(c) { // forked trunk in a round stone planter, petals on the ground
  lawn(c, 22);
  c.ellipse(8, 0, 7, 2, ["1", "1", "2", "2"], { part: -1 });
  c.disc(8, 12.5, 6, 3.4, "k", -1); c.disc(8, 12, 5.2, 2.6, "h", -1); c.disc(8, 11.6, 4, 1.7, "q", -1);
  c.rect(4, 13, 8, 1, "f", -1);
  c.rect(6, 2, 5, 10, "k", -1); c.rect(7, 2, 3, 10, "q", -1); c.rect(7, 2, 1, 10, "r", -1); c.rect(9, 2, 1, 10, "p", -1);
  c.line(6, 5, 4, 2, "q", -1); c.line(10, 5, 12, 2, "p", -1);
  for (const [x, y] of [[1, 12], [14, 13], [3, 15], [12, 9]]) c.set(x, y, "3", -1);
}
function braceRail(c) { // wrought-iron railing: each panel holds a pair of curly braces
  lawn(c, 31);
  c.rect(0, 14, T, 1, "a", -1);
  c.rect(0, 3, T, 2, "5", -1); c.rect(0, 3, T, 1, "7", -1);
  c.rect(0, 12, T, 2, "5", -1); c.rect(0, 12, T, 1, "6", -1);
  c.rect(0, 2, 2, 13, "5", -1); c.rect(0, 2, 1, 13, "7", -1); c.rect(0, 1, 2, 1, "9", -1); // post with a brass cap
  glyph(c, 4, 6, LBRACE, "5"); glyph(c, 11, 6, RBRACE, "5");
  c.rect(8, 7, 2, 2, "8", -1); c.set(8, 7, "9", -1);
}
function templateBoard(c, f) { // strict template: empty slot, value arriving, filled, then sent
  lawn(c, 41);
  c.rect(3, 12, 2, 4, "q", -1); c.rect(11, 12, 2, 4, "q", -1); c.rect(3, 12, 1, 4, "r", -1); c.rect(11, 12, 1, 4, "r", -1);
  c.rect(0, 1, T, 11, "x", -1); c.rect(1, 10, 14, 1, "w", -1); box(c, 0, 1, T, 11);
  c.rect(2, 3, f === 3 ? 12 : 7, 1, "6", -1); // the fixed instruction line
  glyph(c, 2, 5, LBRACE, "2"); glyph(c, 11, 5, RBRACE, "2");
  if (f === 0) for (const x of [6, 8]) c.set(x, 9, "7", -1); // empty slot: nothing may ship yet
  if (f === 1) { c.rect(6, 3, 4, 3, "u", -1); c.rect(6, 3, 4, 1, "v", -1); } // value drops in
  if (f >= 2) { c.rect(6, 6, 4, 3, f === 3 ? "g" : "u", -1); c.rect(6, 6, 4, 1, f === 3 ? "j" : "v", -1); }
}
function lantern(c, f) { // brass street lantern shaped like a speech bubble
  paving(c);
  c.rect(7, 9, 2, 6, "5", -1); c.rect(7, 9, 1, 6, "7", -1); c.rect(5, 14, 6, 2, "5", -1); c.rect(5, 14, 6, 1, "6", -1);
  c.rect(3, 1, 10, 7, "k", -1); c.rect(4, 2, 8, 5, f ? "9" : "i", -1); c.set(5, 8, "k", -1); c.set(6, 8, "k", -1); c.set(5, 9, "k", -1);
  c.rect(4, 2, 8, 1, f ? "i" : "y", -1);
  for (let i = 0; i < 3; i++) c.rect(5 + i * 2, 4, 1, 2, f ? "8" : "6", -1); // three dots: a reply on its way
  c.rect(6, 0, 4, 1, "8", -1);
}
function roof(c, part) { // terracotta barrel tiles, staggered rows
  fillAll(c, "t");
  for (let row = 0; row < 4; row++) for (let x = -2; x < T; x += 4) {
    const x0 = x + (row % 2) * 2, y0 = 2 + row * 4 - 1;
    c.rect(x0, y0, 1, 4, "v", -1); c.rect(x0 + 1, y0, 1, 4, "u", -1); c.rect(x0 + 2, y0, 1, 4, "t", -1); c.rect(x0 + 3, y0, 1, 4, "s", -1);
    c.rect(x0, y0 + 3, 4, 1, "s", -1);
  }
  c.rect(0, 0, T, 2, "u", -1); c.rect(0, 0, T, 1, "k", -1); c.rect(0, 1, T, 1, "v", -1);
  c.rect(0, 14, T, 1, "s", -1); c.rect(0, 15, T, 1, "k", -1);
  if (part === "l") { c.rect(0, 0, 1, T, "k", -1); c.rect(1, 1, 1, 14, "v", -1); }
  if (part === "r") { c.rect(15, 0, 1, T, "k", -1); c.rect(14, 1, 1, 14, "s", -1); }
}
function stucco(c) { // sunlit stucco with an eave shadow and a limestone plinth
  fillAll(c, "x");
  speckle(c, 51, ["w", "y"], 10);
  c.rect(0, 0, T, 2, "w", -1); c.rect(0, 0, T, 1, "e", -1);
  c.rect(0, 12, T, 4, "f", -1); c.rect(0, 12, T, 1, "h", -1); c.rect(0, 15, T, 1, "e", -1);
  c.rect(5, 13, 1, 2, "e", -1); c.rect(12, 13, 1, 2, "e", -1);
}
function pressWindow(c, f) { // striped awning over a window: inside, a platen press comes down on the page
  stucco(c);
  c.rect(1, 4, 14, 9, "k", -1); c.rect(2, 5, 12, 7, "5", -1);
  const y = f ? 7 : 5;
  c.rect(7, 4, 2, y - 3, "7", -1); c.rect(4, y, 8, 2, "8", -1); c.rect(4, y, 8, 1, "9", -1);
  c.rect(3, 10, 10, 2, "q", -1); c.rect(5, 9, 6, 1, "y", -1); if (!f) for (const x of [5, 7, 9]) c.set(x, 9, "2", -1);
  c.rect(1, 12, 14, 1, "h", -1);
  for (let x = 0; x < T; x++) { const ch = x % 4 < 2 ? "2" : "x"; c.rect(x, 1, 1, 4, ch, -1); c.set(x, 4, x % 4 < 2 ? "1" : "w", -1); }
  c.rect(0, 1, T, 1, "k", -1); c.rect(0, 5, T, 1, "k", -1);
}
function braceDoor(c, f) { // violet double door with brass brace handles; it eases open
  stucco(c);
  c.disc(8, 6, 6.2, 5.2, "k", -1); c.rect(2, 6, 12, 10, "k", -1);
  c.disc(8, 6.4, 5.2, 4.4, "2", -1); c.rect(3, 6, 10, 10, "2", -1);
  c.rect(4, 4, 8, 2, "9", -1); c.rect(6, 3, 4, 1, "9", -1); c.rect(7, 2, 2, 4, "1", -1); // fanlight
  c.rect(3, 6, 10, 1, "1", -1); c.rect(3, 7, 1, 9, "3", -1); c.rect(8, 7, 1, 9, "3", -1);
  if (f) { c.rect(7, 7, 3, 9, "9", -1); c.rect(8, 7, 1, 9, "i", -1); } else c.rect(7, 7, 1, 9, "1", -1);
  glyph(c, 3, 9, LBRACE, "9"); glyph(c, 10, 9, RBRACE, "9");
}
function validatorPress(c, f) { // reply checked, rejected (cross), repaired, accepted (tick)
  paving(c);
  c.rect(1, 13, 14, 2, "6", -1); c.rect(1, 13, 14, 1, "7", -1); box(c, 0, 12, T, 4); // bed
  c.rect(1, 2, 2, 11, "6", -1); c.rect(1, 2, 1, 11, "7", -1); c.rect(13, 2, 2, 11, "6", -1); c.rect(13, 2, 1, 11, "7", -1);
  c.rect(0, 0, T, 3, "k", -1); c.rect(1, 0, 14, 2, "6", -1); c.rect(1, 0, 14, 1, "7", -1);
  c.rect(3, 3, 10, 9, "5", -1);
  c.rect(4, 5, 8, 7, "y", -1); c.rect(4, 11, 8, 1, "w", -1); // the reply
  c.rect(7, 2, 2, 2, "8", -1); c.rect(6, 3, 4, 1, "9", -1); // stamp head
  if (f === 0) { c.rect(5, 6, 5, 1, "7", -1); c.rect(5, 8, 6, 1, "7", -1); c.rect(5, 10, 3, 1, "7", -1); }
  if (f === 1) glyph(c, 5, 6, ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"], "z");
  if (f === 2) { c.rect(5, 6, 5, 1, "7", -1); c.rect(5, 8, 3, 1, "7", -1); c.rect(8, 8, 3, 1, "u", -1); c.rect(5, 10, 3, 1, "7", -1); } // the fixed field
  if (f === 3) glyph(c, 5, 6, ["......#", ".....#.", "#...#..", ".#.#...", "..#...."], "g");
}
function typeCase(c) { // context budget: required (violet) blocks packed first, optional (coral) while the gauge has room
  paving(c);
  c.rect(1, 3, 14, 12, "r", -1); c.rect(1, 3, 14, 1, "v", -1); box(c, 0, 2, T, 13); c.rect(1, 15, 15, 1, "e", -1);
  c.rect(2, 5, 9, 8, "p", -1);
  for (const [x, y, w, ch, hi] of [[2, 5, 5, "2", "4"], [8, 5, 3, "2", "4"], [2, 8, 4, "u", "v"], [7, 8, 4, "u", "v"], [2, 11, 3, "u", "v"]]) { c.rect(x, y, w, 2, ch, -1); c.rect(x, y, w, 1, hi, -1); }
  c.rect(12, 5, 2, 8, "5", -1); c.rect(12, 7, 2, 6, "g", -1); c.rect(12, 7, 1, 6, "j", -1); // gauge, headroom left
}
const VOTES = [["A", "A", "B", "A", "B"], ["B", "A", "B", "A", "B"]]; // five illustrative samples per round
const majority = (votes) => [...new Set(votes)].sort((p, q) => votes.filter((v) => v === q).length - votes.filter((v) => v === p).length)[0];
function votePad(c, f) { // self-consistency: five sampled answers, the centre takes the majority colour
  const ink = { A: ["2", "4"], B: ["u", "9"] };
  fillAll(c, "f");
  c.rect(0, 0, T, 1, "e", -1); c.rect(0, 0, 1, T, "e", -1); c.rect(1, 1, 15, 1, "i", -1); c.rect(1, 1, 1, 15, "i", -1);
  c.disc(8.5, 8.5, 6.8, 6.8, "e", -1); c.disc(8.5, 8.5, 6, 6, "h", -1);
  const round = f >> 1, tallied = f % 2 === 1, votes = VOTES[round];
  votes.forEach((v, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5, x = Math.round(7.5 + 5 * Math.cos(a)), y = Math.round(7.5 + 5 * Math.sin(a));
    c.rect(x, y, 2, 2, ink[v][0], -1); c.set(x, y, ink[v][1], -1);
  });
  const win = ink[majority(votes)];
  c.disc(8.5, 8.5, 2.6, 2.6, "5", -1); c.disc(8.5, 8.5, 1.8, 1.8, tallied ? win[0] : "7", -1);
  if (tallied) c.set(7, 7, win[1], -1);
}

const tiles = {
  grass: frames((c, f) => lawn(c, 1, f), 2),
  "grass-alt": frames((c, f) => lawn(c, 2, f, true), 2),
  flowers: frames(fewShot, 2),
  path: [tile(paving)],
  water: frames(canal, 4),
  shore: frames(quay, 4),
  "tree-top": frames(jacarandaTop, 2),
  "tree-trunk": [tile(jacarandaTrunk)],
  fence: [tile(braceRail)],
  sign: frames(templateBoard, 4),
  lamp: frames(lantern, 2),
  "roof-left": [tile((c) => roof(c, "l"))],
  roof: [tile((c) => roof(c, "c"))],
  "roof-right": [tile((c) => roof(c, "r"))],
  wall: [tile(stucco)],
  window: frames(pressWindow, 2),
  door: frames(braceDoor, 2),
  statue: frames(validatorPress, 4),
  bench: [tile(typeCase)],
  pad: frames(votePad, 4),
};
const anims = { idle: tiles.grass, ...tiles };
const FPS = { water: 4, shore: 4 };
const fps = Object.fromEntries(Object.keys(anims).map((k) => [k, FPS[k] ?? 2]));
writeFileSync("game/sprites/tiles/prompt-plaza-tiles.ts", toModule({
  id: "prompt-plaza-tiles", name: "PROMPT PLAZA TILES", exportName: "PROMPT_PLAZA_TILES", w: T, h: T, palette: PAL, fps, anims,
  doc: "Prompt Plaza tileset, 16×16 opaque tiles (a sunlit printers' square: limestone paving, terracotta roofs, jacaranda trees, an ink-teal canal, a curly-brace railing, a template board whose slot is filled before the line ships, a validator press that rejects, repairs and accepts a reply, a type case that is the context budget, a few-shot flower bed, and a self-consistency arena pad where five answers vote and the centre takes the majority colour). `idle` is an alias of `grass`.",
  generator: "scripts/art/prompt-plaza.mjs",
}));
console.log("wrote prompt plaza tiles");
