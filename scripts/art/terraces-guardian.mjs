// Generates game/sprites/creatures/graftox.ts (96x96 guardian, Tuning Terraces).
// Graftox: a colossal ox carved from frost-grey stone. Its body is the frozen base model: cracked,
// rimed, and it never changes. Two slender living jade vines are grafted onto it: a tall thin one
// climbing its flank (adapter A) and a long thin one running along its back (adapter B). Where they
// meet, a blossom opens: the low-rank update. Everything that moves is vine; the stone only breathes.
// Its attack lashes both vines forward and "merges" them, lighting jade veins through the carved
// weight panel on its flank for an instant (zero-latency merged adapter). When it faints the vines
// wither and the stone settles. Original design.
import { writeFileSync } from "node:fs";
import { Canvas, toModule } from "./raster.mjs";

const W = 96, H = 96;
const pal = {
  k: "#16141e", i: "#2a2a38",
  a: "#4a5466", b: "#6c788c", c: "#98a4b6", d: "#cad4e2", // frost stone ramp
  f: "#323a4a", g: "#e8f2fa", // deep crack, rime
  l: "#145a40", m: "#1e7a5a", n: "#3cc48c", o: "#a6f4c8", // jade vine ramp
  p: "#4a2c1c", q: "#7a5230", // withered vine
  r: "#8e1e22", s: "#ee6a3a", // maple leaf
  y: "#ffcc3a", z: "#fff3b4", // blossom core / glow
  e: "#0a0910", h: "#ffffff", x: "#ff4f6d",
  j: "#3e4a3a", // ground shadow
};
const STONE = ["a", "b", "c", "d"], JADE = ["l", "m", "n", "o"], DEAD = ["p", "p", "q", "q"];
const base = { dy: 0, breathe: 0, sway: 0, bloom: 1, eye: "open", lash: 0, merge: 0, sink: 0, wither: 0, dim: 0 };

function draw(p) {
  const c = new Canvas(W, H), dy = p.dy + p.sink;
  const vine = p.wither ? DEAD : p.dim ? ["l", "l", "m", "m"] : JADE;
  if (p.sink < 30) c.ellipse(52, 90, 38, 4, ["j", "j", "j"], { part: c.nextPart() });
  // four pillar legs; far pair darker
  for (const [x, far] of [[38, 1], [76, 1], [30, 0], [68, 0]]) {
    const top = 58 + dy, bot = Math.min(89, 88 + dy);
    const leg = c.nextPart();
    c.rect(x - 5, top, 10, bot - top - 3, far ? "a" : "b", leg);
    c.rect(x - 5, top, 3, bot - top - 3, far ? "b" : "c", leg);
    c.rect(x + 3, top, 2, bot - top - 3, "a", leg);
    c.rect(x - 6, bot - 4, 12, 4, far ? "a" : "b", c.nextPart()); c.rect(x - 6, bot - 4, 12, 1, "d", -1); // plinth hoof
    c.set(x - 1, top + 8, "f", -1); c.set(x, top + 9, "f", -1); c.set(x - 1, top + 10, "f", -1); // crack
  }
  // body and shoulder hump: stone, breathing by a single pixel
  const by = 48 + dy - p.breathe;
  const body = c.ellipse(58, by, 31, 18, STONE, { part: c.nextPart() });
  const hump = c.ellipse(42, by - 10, 15, 11, STONE, { part: c.nextPart() });
  // rime along the top, cracks across the flanks (the base is old and frozen)
  for (let x = 32; x < 86; x += 3) c.set(x, by - 17 + Math.round(((x - 58) / 31) ** 2 * 12), "g", body);
  for (let x = 32; x < 54; x += 3) c.set(x, by - 20 + Math.round(((x - 42) / 15) ** 2 * 8), "g", hump);
  c.line(72, by - 6, 78, by + 2, "f", -1); c.line(78, by + 2, 76, by + 8, "f", -1); c.line(40, by + 4, 44, by + 12, "f", -1);
  // carved weight panel on the flank: a square grid of the frozen W; merging lights jade veins through it
  const px0 = 54, py0 = by - 6;
  c.rect(px0, py0, 14, 14, "a", -1); c.rect(px0 + 1, py0 + 1, 12, 12, "b", -1);
  for (let k = 0; k < 4; k++) { c.rect(px0 + 1 + k * 3, py0 + 1, 1, 12, "a", -1); c.rect(px0 + 1, py0 + 1 + k * 3, 12, 1, "a", -1); }
  if (p.merge) for (const [i, j] of [[0, 1], [0, 2], [2, 1], [2, 2], [3, 1], [3, 2], [1, 0], [1, 3]].slice(0, p.merge > 1 ? 8 : 4)) c.rect(px0 + 2 + j * 3, py0 + 2 + i * 3, 2, 2, p.merge > 1 ? "o" : "n", -1);
  else c.set(px0 + 6, py0 + 6, "c", -1); // padlock keyhole when frozen
  // vine A: tall and thin, climbing the flank from the ground to the back (a d×r column)
  const ax = 82, aTop = by - 18, sw = p.sway;
  for (let y = 86 + dy; y > aTop; y--) {
    const x = ax + Math.round(Math.sin((y + sw * 3) * 0.35) * 2);
    c.rect(x - 1, y, 3, 1, vine[1], -1); c.set(x - 1, y, vine[2], -1); c.set(x + 1, y, vine[0], -1);
    if (y % 7 === sw % 7) { const side = y % 14 < 7 ? -1 : 1; c.set(x + side * 2, y, vine[2], -1); c.set(x + side * 3, y - 1, vine[3], -1); c.set(x + side * 2, y - 1, vine[2], -1); } // leaves
  }
  // vine B: long and thin, along the spine from the hump forward to the head (an r×k row)
  const bEnd = p.lash ? 4 : 24, bY = (x) => by - 20 + Math.round(((x - 50) / 34) ** 2 * 6) + Math.round(Math.sin((x + sw * 4) * 0.3));
  for (let x = ax; x > bEnd; x--) {
    let y = bY(Math.max(x, 22));
    if (x < 22) y = bY(22) - Math.round((22 - x) * (p.lash > 1 ? 0.2 : 0.7)); // lashed forward over the head
    c.rect(x, y - 1, 1, 3, vine[1], -1); c.set(x, y - 1, vine[2], -1); c.set(x, y + 1, vine[0], -1);
    if (x % 6 === (sw * 2) % 6) { c.set(x, y - 2, vine[2], -1); c.set(x - 1, y - 3, vine[3], -1); }
  }
  // head: a broad stone ox face turned left, with sweeping horns
  const hx = 22, hy = 46 + dy;
  { // far horn first, so the head and neck overlap its root
    const part = c.nextPart();
    for (let u = 0; u <= 1.0001; u += 0.04) { const r = 3 - 2 * u; c.ellipse(hx + 6 + 10 * u, hy - 8 - 14 * u * u, r, r, ["a", "a", "b", "b"], { part }); }
  }
  c.ellipse(30, hy + 2, 10, 12, STONE, { part: c.nextPart() }); // dewlap / neck
  const head = c.ellipse(hx, hy, 11, 10, STONE, { part: c.nextPart() });
  c.ellipse(hx - 6, hy + 7, 8, 6, ["a", "b", "b", "c"], { part: head }); // muzzle
  c.set(hx - 11, hy + 6, "e", -1); c.set(hx - 10, hy + 6, "e", -1); c.set(hx - 6, hy + 7, "e", -1); c.set(hx - 5, hy + 7, "e", -1); // nostrils
  c.rect(hx - 11, hy + 11, 7, 1, "f", -1); // mouth line
  c.rect(hx - 2, hy - 9, 6, 2, "g", -1); // rime on the brow
  c.ellipse(hx + 9, hy - 3, 5, 2, ["a", "b", "b", "c"], { angle: -0.3, part: c.nextPart() }); // ear
  for (const [sx, dir, far] of [[hx - 4, -1, 0]]) { // near horn sweeps out then up
    const part = c.nextPart();
    for (let u = 0; u <= 1.0001; u += 0.04) {
      const x = sx + dir * (14 * u) + (far ? 4 : 0), y = hy - 7 - 12 * u * u - (far ? 1 : 0), r = 3.2 - 2.2 * u;
      c.ellipse(x, y, r, r, far ? ["a", "a", "b", "b"] : ["b", "c", "d", "d"], { part });
    }
  }
  // eyes: a cold jade glow from inside the stone
  const ex = hx - 4, ey = hy - 2;
  if (p.eye === "dead") { c.line(ex - 2, ey - 2, ex + 2, ey + 2, "x", -1); c.line(ex - 2, ey + 2, ex + 2, ey - 2, "x", -1); }
  else if (p.eye === "blink") c.rect(ex - 2, ey, 5, 1, "e", -1);
  else { c.rect(ex - 2, ey - 1, 5, 3, "e", -1); c.rect(ex - 1, ey - 1, 3, 2, p.eye === "hurt" ? "x" : p.wither ? "q" : "n", -1); c.set(ex - 1, ey - 1, p.eye === "hurt" ? "h" : "o", -1); }
  // the blossom where A meets B: the update Delta W = B A, opening and closing with the vines' pulse
  const bx = ax, byy = bY(ax) - 1;
  if (!p.wither) {
    const r = p.bloom + 1;
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) for (let k = 1; k <= r + 1; k++) c.set(bx + ox * k, byy + oy * k, k > r ? "s" : "r", -1);
    c.set(bx, byy, "y", -1); if (r > 1) { c.set(bx - 1, byy - 1, "z", -1); c.set(bx + 1, byy + 1, "y", -1); }
  } else { c.set(bx, byy, "q", -1); c.set(bx + 1, byy + 1, "p", -1); }
  // lash tip and merge sparks
  if (p.lash) { const tx = 4, ty = bY(22) - Math.round(18 * (p.lash > 1 ? 0.2 : 0.7)); c.disc(tx + 1, ty, 2.5, 2.5, "z", -1); c.set(tx + 1, ty, "h", -1); }
  if (p.merge > 1) for (const [x, y] of [[50, 20], [70, 18], [88, 30], [60, 70]]) { c.set(x, y + dy, "o", -1); c.set(x - 1, y + dy, "n", -1); c.set(x + 1, y + dy, "n", -1); c.set(x, y + dy - 1, "h", -1); }
  c.outline("k", "i", new Set(["y", "z", "h", "e", "x", "j", "r", "s", "g", "f"]));
  return c.rows();
}
const P = (o) => ({ ...base, ...o });
const anims = {
  idle: [P({ sway: 0, bloom: 1 }), P({ sway: 1, bloom: 2, breathe: 1 }), P({ sway: 2, bloom: 2, breathe: 1 }), P({ sway: 3, bloom: 1, eye: "blink" })].map(draw),
  attack: [P({ sway: 1, bloom: 2, breathe: 1 }), P({ sway: 2, lash: 1, bloom: 2, merge: 1, dy: -1 }), P({ sway: 3, lash: 2, merge: 2, bloom: 2, dy: 1 }), P({ sway: 0, lash: 2, merge: 2, bloom: 1, dy: 2 }), P({ sway: 1, merge: 1, bloom: 1, dy: 1 })].map(draw),
  hurt: [P({ dy: 1, eye: "hurt", dim: 1, bloom: 0 }), P({ dy: 2, eye: "hurt", sway: 2, bloom: 0 }), P({ dy: 1, eye: "hurt", dim: 1, bloom: 1 })].map(draw),
  faint: [P({ sink: 3, eye: "hurt", dim: 1, bloom: 0 }), P({ sink: 10, eye: "dead", wither: 1 }), P({ sink: 22, eye: "dead", wither: 1 }), P({ sink: 34, eye: "dead", wither: 1 })].map(draw),
};

writeFileSync("game/sprites/creatures/graftox.ts", toModule({
  id: "graftox", name: "GRAFTOX", exportName: "GRAFTOX", w: W, h: H, palette: pal,
  doc: "Graftox, the Tuning Terraces guardian. Front view, 96×96. A colossal ox of cracked, frost-grey stone (the frozen base model, which never changes) with two slender jade vines grafted on: a tall thin one up its flank (adapter A) and a long thin one along its back (adapter B). A blossom opens where they meet (the low-rank update). Its attack lashes the vines forward and merges them, lighting jade veins through the carved weight panel on its flank; when it faints the vines wither.",
  fps: { idle: 3, attack: 7, hurt: 8, faint: 4 }, anims, generator: "scripts/art/terraces-guardian.mjs",
}));
console.log("wrote graftox");
