// Generates game/sprites/creatures/rankraken.ts (96x96 guardian, Retrieval Reef).
// Rankraken: an octopus librarian. A card-index cabinet is set in its mantle (the inverted index), and
// three arms hold pages on a podium: the higher the page, the better its rank. Every idle beat a drawer
// lights, the pages are scored, and the page with the gold evidence line climbs to the top. Its attack,
// Cited Strike, casts the arms wide (search), scores and re-sorts the catch (rank), then thrusts the top
// page forward with its evidence line ringed (cite). When hurt, a cut splits pages through the evidence;
// when it faints the pages sink and the drawers go dark. Original design.
import { writeFileSync } from "node:fs";
import { Canvas, toModule } from "./raster.mjs";

const W = 96, H = 96;
const pal = {
  k: "#1a1028", i: "#451638",
  a: "#5c1c44", b: "#9c305c", c: "#dc5c74", d: "#ffa494", // coral-magenta skin ramp
  n: "#c88470", m: "#ffd4b4", // sucker shade (also drawer edges), sucker
  u: "#4a3024", v: "#805634", // drowned-timber cabinet
  f: "#80500f", g: "#c88a1c", G: "#ffd050", y: "#fff2b0", // brass, lit drawer, evidence line
  q: "#a89c90", p: "#d8ccb4", P: "#fbf3de", t: "#6c6484", // page, text
  l: "#1e3074", L: "#4c7cd0", r: "#1f7a48", j: "#4fd07c", J: "#c4ffd4", // score bar, top rank
  z: "#d8344a", Z: "#ff8a94", e: "#0c0814", h: "#ffffff", S: "#2c3058",
};
const SKIN = ["a", "b", "c", "d"];

/** Points on a Catmull-Rom curve through `pts`, as [x, y, t] with t from 0 to 1. */
function curve(pts, per = 26) {
  const out = [], at = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))], segs = pts.length - 1;
  for (let s = 0; s < segs; s++) for (let k = 0; k <= per; k++) {
    const u = k / per, [A, B, C, D] = [at(s - 1), at(s), at(s + 1), at(s + 2)];
    const f = (n) => 0.5 * (2 * B[n] + (C[n] - A[n]) * u + (2 * A[n] - 5 * B[n] + 4 * C[n] - D[n]) * u * u + (3 * B[n] - A[n] - 3 * C[n] + D[n]) * u ** 3);
    out.push([f(0), f(1), (s + u) / segs]);
  }
  return out;
}
/** Tapered, shaded arm. `side` puts the suckers on one edge of the curve (0 for none). */
function arm(c, pts, r0, r1, side = 0) {
  const part = c.nextPart(), R = (t) => r0 + (r1 - r0) * t;
  const path = curve(pts).map(([x, y, t]) => [Math.max(R(t) + 1, Math.min(W - 2 - R(t), x)), Math.min(H - 3 - R(t), y), t]); // stay on the canvas
  for (const [x, y, t] of path) c.disc(x, y, R(t), R(t), "a", part);
  for (const [x, y, t] of path) c.disc(x - 0.4, y - 0.5, Math.max(0.8, R(t) - 0.9), Math.max(0.8, R(t) - 0.9), "b", part);
  for (const [x, y, t] of path) if (R(t) > 1.7) c.disc(x - 0.8, y - 0.9, R(t) - 1.7, R(t) - 1.7, "c", part);
  path.forEach(([x, y, t], i) => { if (R(t) > 2.6 && i % 9 < 6) c.set(x - R(t) * 0.45, y - R(t) * 0.45, "d", part); }); // wet highlight
  if (!side) return;
  let last = null;
  path.forEach(([x, y, t], i) => {
    const [x2, y2] = path[Math.min(path.length - 1, i + 1)], len = Math.hypot(x2 - x, y2 - y);
    if (!len || t < 0.15 || t > 0.95 || (last && Math.hypot(x - last[0], y - last[1]) < 4.5)) return;
    last = [x, y];
    const o = side * (R(t) - 1), sx = Math.round(x - ((y2 - y) / len) * o), sy = Math.round(y + ((x2 - x) / len) * o);
    c.set(sx, sy, "m", part); c.set(sx + 1, sy, "m", part); c.set(sx, sy + 1, "n", part); c.set(sx + 1, sy + 1, "n", part);
  });
}

// Three candidate pages. Page 0 holds the evidence. The scores are illustrative; the order is sorted.
const FIRST = [0.55, 0.8, 0.3], SECOND = [0.95, 0.6, 0.35];
const order = (s) => [0, 1, 2].sort((p, q) => s[q] - s[p]);
const TABS = ["G", "L", "c"];

/** One page, 18x15: a coloured tab, two lines of text (gold if it is the evidence) and a score bar. */
function page(c, x, y, id, { score = 0, top = false, cut = false, ring = false } = {}) {
  x = Math.round(x); y = Math.round(y);
  const part = c.nextPart();
  c.rect(x, y, 18, 15, "P", part); c.rect(x, y + 14, 18, 1, "q", part); c.rect(x + 17, y, 1, 15, "p", part);
  c.rect(x + 2, y - 2, 6, 2, TABS[id], part);
  c.rect(x + 2, y + 2, [13, 11, 12][id], 1, "t", part);
  if (id === 0) { c.rect(x + 1, y + 4, 15, 4, "G", part); c.rect(x + 2, y + 5, 12, 1, "f", part); c.rect(x + 2, y + 7, 9, 1, "g", part); }
  else { c.rect(x + 2, y + 5, [0, 13, 9][id], 1, "t", part); c.rect(x + 2, y + 7, [0, 8, 12][id], 1, "t", part); }
  c.rect(x + 2, y + 10, 13, 3, "p", part);
  if (score) { const n = Math.round(13 * score); c.rect(x + 2, y + 10, n, 3, top ? "r" : "l", part); c.rect(x + 2, y + 10, n, 2, top ? "j" : "L", part); }
  if (cut) for (let k = 0; k < 18; k++) { const cy = y + 6 + [0, 1, 1, 0, -1, -1][k % 6]; c.set(x + k, cy, "z", -1); c.set(x + k, cy + 1, "Z", -1); }
  if (ring) { c.rect(x - 1, y + 3, 19, 1, "z", -1); c.rect(x - 1, y + 8, 19, 1, "z", -1); c.rect(x - 1, y + 3, 1, 6, "z", -1); c.rect(x + 17, y + 3, 1, 6, "z", -1); }
}

const base = { dy: 0, lean: 0, puff: 0, sink: 0, reach: 0, curl: 0, eye: "open", drawer: -1, scores: null, rank: order(FIRST), pages: "podium", cut: false, lift: [0, 0, 0], win: false, spark: 0 };

function draw(p) {
  const c = new Canvas(W, H), dy = p.dy + p.sink, cx = 48 + p.lean, held = p.pages !== "sunk";
  const floor = (y) => Math.min(88, y + dy), splay = 1 + p.sink / 60;
  c.ellipse(48, 90, 36, 4, ["S", "S", "S"], { part: c.nextPart() });
  // podium slots: top centre, then left, then right, each lower than the last
  const slots = [[cx, 9 - p.reach * 0.2 + p.lift[0]], [cx - 34 - p.reach, 32 - p.reach + p.lift[1]], [cx + 34 + p.reach, 42 - p.reach + p.lift[2]]].map(([x, y]) => [Math.max(13, Math.min(84, x)), Math.max(9, y + p.dy)]);
  // the arm that holds first place rises behind the mantle
  if (held && p.pages !== "cite") arm(c, [[cx + 14, 58 + dy], [cx + 28, 42 + dy], [cx + 21, 23 + dy], [slots[0][0] + 9, slots[0][1] + 6]], 4.2, 2, 1);
  // back pair of walking arms
  for (const s of [-1, 1]) arm(c, [[cx + s * 12, 66 + dy], [cx + s * 26 * splay, 70 + dy], [cx + s * 36 * splay, floor(82)], [cx + s * (43 + p.reach * 0.3), floor(80 - p.curl)], [cx + s * 40, floor(75 - p.curl)]], 5, 1.4, s);
  // the two arms that hold second and third place
  if (held) for (const [s, k] of [[-1, 1], [1, 2]]) {
    const [x, y] = slots[k];
    arm(c, [[cx + s * 14, 62 + dy], [cx + s * 26, 65 + dy], [x + s * 5, y + 24], [x + s * 6, y + 12]], 4.6, 2, s);
  }
  // mantle, a tall bulb that leans back a little, then the brow
  const mantle = c.ellipse(cx, 41 + dy - p.puff / 2, 21, 21 + p.puff, SKIN, { part: c.nextPart() });
  c.decal((keep) => { // pale speckles along the crown and flank
    for (const [x, y, w] of [[-9, -15, 3], [-13, -9, 2], [6, -17, 2], [13, -9, 2], [16, -1, 2], [-17, 0, 2], [0, -18, 2]])
      for (let k = 0; k < w; k++) if (keep(cx + x + k, 41 + dy + y)) c.set(cx + x + k, 41 + dy + y, x < 5 ? "d" : "c", mantle);
  }, mantle);
  // the card index set in the mantle: two rows of three drawers, each with a label and a brass pull
  const ix = cx - 13, iy = 28 + dy - p.puff, cab = c.nextPart();
  c.rect(ix, iy, 26, 19, "g", cab); c.rect(ix, iy, 26, 1, "G", cab); c.rect(ix, iy + 18, 26, 1, "f", cab);
  for (let k = 0; k < 6; k++) {
    const x = ix + 1 + (k % 3) * 8, y = iy + 1 + Math.floor(k / 3) * 9, lit = p.drawer === k;
    c.rect(x, y, 8, 8, "u", cab); c.rect(x + 1, y, 7, 7, lit ? "G" : "v", cab); c.rect(x + 1, y, 7, 1, lit ? "y" : "n", cab);
    c.rect(x + 2, y + 2, 5, 2, p.eye === "dead" ? "q" : lit ? "h" : "P", cab); c.rect(x + 4, y + 5, 2, 1, lit ? "f" : "G", cab);
  }
  // brow and face
  c.ellipse(cx, 59 + dy, 22, 12, SKIN, { part: c.nextPart() });
  for (const s of [-1, 1]) {
    const ex = cx + s * 13, ey = 56 + dy;
    c.ellipse(ex, ey, 7, 6.5, SKIN, { part: c.nextPart(), bias: 0.1 });
    if (p.eye === "dead") { for (const o of [0, 1]) { c.line(ex - 3 + o, ey - 3, ex + 2 + o, ey + 2, "e", -1); c.line(ex - 3 + o, ey + 2, ex + 2 + o, ey - 3, "e", -1); } continue; }
    if (p.eye === "blink") { c.rect(ex - 5, ey, 10, 2, "a", -1); c.rect(ex - 4, ey + 2, 8, 1, "d", -1); continue; }
    c.disc(ex, ey, 5, 4.6, "e", -1); c.disc(ex, ey, 4, 3.6, p.eye === "hurt" ? "Z" : "G", -1);
    c.rect(ex - 3, ey - 1, 6, 2, "e", -1); c.rect(ex - 1, ey, 2, 2, "e", -1); // octopus slot pupil
    c.rect(ex - 3, ey - 3, 2, 2, "h", -1);
    if (p.eye === "stern") { c.line(ex - s * 6, ey - 1, ex + s * 5, ey - 5, "a", -1); c.line(ex - s * 6, ey - 2, ex + s * 5, ey - 6, "b", -1); }
  }
  // brass reading chain between the eyes, and the siphon mouth
  c.rect(cx - 5, 55 + dy, 10, 1, "G", -1); c.rect(cx - 5, 56 + dy, 10, 1, "f", -1);
  if (p.eye === "hurt") c.disc(cx, 66 + dy, 3, 2.6, "a", -1); else { c.rect(cx - 3, 65 + dy, 6, 1, "a", -1); c.set(cx - 4, 64 + dy, "a", -1); c.set(cx + 3, 64 + dy, "a", -1); }
  // front arms, curled on the sand
  for (const s of [-1, 1]) {
    arm(c, [[cx + s * 13, 67 + dy], [cx + s * 20 * splay, 78 + dy], [cx + s * 28 * splay, floor(87)], [cx + s * 34 * splay, floor(85 - p.curl)], [cx + s * 30 * splay, floor(81 - p.curl)]], 5.2, 1.5, s);
    arm(c, [[cx + s * 5, 68 + dy], [cx + s * 7 * splay, 79 + dy], [cx + s * 13 * splay, floor(88)], [cx + s * 19 * splay, floor(86)], [cx + s * 16 * splay, floor(82 - p.curl)]], 5.2, 1.5, s);
  }
  // pages, with the arm tip curled over the edge of each
  if (p.pages === "podium" || p.pages === "cite") p.rank.forEach((id, k) => {
    if (p.pages === "cite" && k === 0) return;
    const [x, y] = slots[k];
    page(c, x - 9, y - 6, id, { score: p.scores?.[id] ?? 0, top: p.win && k === 0, cut: p.cut && k < 2 });
    const tip = c.nextPart(), tx = k === 0 ? x + 8 : x + (k === 1 ? -9 : 8);
    c.disc(tx, y + 5, 2.4, 2.4, "b", tip); c.set(tx - 1, y + 4, "d", tip);
  });
  if (p.pages === "cite") { // the top page thrust at the challenger, twice the size, its evidence ringed
    arm(c, [[cx + 8, 70 + dy], [cx + 26, 74 + dy], [cx + 25, 72 + dy]], 5, 3, 1);
    const x = cx - 21, y = 62 + dy, part = c.nextPart();
    c.rect(x, y, 42, 29, "P", part); c.rect(x, y + 27, 42, 2, "q", part); c.rect(x + 40, y, 2, 29, "p", part); c.rect(x + 15, y - 4, 12, 4, "G", part);
    c.rect(x + 4, y + 3, 30, 2, "t", part);
    c.rect(x + 3, y + 9, 35, 9, "G", part); c.rect(x + 5, y + 11, 30, 2, "f", part); c.rect(x + 5, y + 15, 22, 2, "f", part);
    for (const o of [0, 1]) { c.rect(x + 1 - o, y + 7 - o, 39 + 2 * o, 1, "z", -1); c.rect(x + 1 - o, y + 19 + o, 39 + 2 * o, 1, "z", -1); c.rect(x + 1 - o, y + 7 - o, 1, 13 + 2 * o, "z", -1); c.rect(x + 39 + o, y + 7 - o, 1, 13 + 2 * o, "z", -1); }
    c.rect(x + 4, y + 22, 34, 4, "p", part); c.rect(x + 4, y + 22, Math.round(34 * SECOND[0]), 4, "r", part); c.rect(x + 4, y + 22, Math.round(34 * SECOND[0]), 2, "j", part);
    const tip = c.nextPart(); c.disc(x + 41, y + 14, 4, 4, "b", tip); c.disc(x + 40, y + 13, 2.4, 2.4, "c", tip); c.set(x + 39, y + 12, "d", tip);
  }
  if (p.pages === "falling") p.rank.forEach((id, k) => page(c, [30, 4, 72][k] + p.lean, [16, 50, 56][k] + p.sink, id, { cut: k < 2 }));
  if (p.pages === "sunk") { page(c, 2, 76, 0, { cut: true }); page(c, 75, 77, 2); }
  if (p.spark) for (const [x, y] of [[12, 14], [84, 12], [8, 62], [89, 60]]) { c.set(x, y, "h", -1); for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.set(x + ox, y + oy, "J", -1); }
  c.outline("k", "i", new Set(["h", "J", "S", "y"]));
  return c.rows();
}
const P = (o) => ({ ...base, ...o });
const anims = {
  idle: [
    P({ drawer: 1 }), // look the term up
    P({ drawer: 1, scores: FIRST, puff: 1, dy: 1, curl: 1 }), // first-stage order
    P({ drawer: 4, scores: SECOND, puff: 1, curl: 2, lift: [3, -4, 0] }), // rescored: the evidence should climb
    P({ scores: SECOND, rank: order(SECOND), win: true, eye: "blink", curl: 1 }), // re-sorted
  ].map(draw),
  attack: [
    P({ drawer: 0, reach: 3, dy: 4, puff: -1, eye: "stern", curl: 2 }), // cast wide
    P({ drawer: 5, scores: FIRST, reach: 4, dy: -2, puff: 2, eye: "stern", curl: 4 }), // score the catch
    P({ drawer: 4, scores: SECOND, rank: order(SECOND), win: true, reach: 2, puff: 2, eye: "stern", curl: 3 }), // rerank
    P({ scores: SECOND, rank: order(SECOND), pages: "cite", dy: 2, eye: "stern", spark: 1, curl: 4 }), // cite the evidence
    P({ scores: SECOND, rank: order(SECOND), win: true, eye: "stern" }),
  ].map(draw),
  hurt: [
    P({ cut: true, lean: 2, dy: 1, eye: "hurt", curl: 3 }),
    P({ cut: true, lean: 4, dy: 3, eye: "hurt", curl: 5, lift: [2, 4, -3] }),
    P({ cut: true, lean: 1, dy: 1, eye: "hurt", curl: 2, lift: [1, 2, 0] }),
  ].map(draw),
  faint: [
    P({ cut: true, dy: 2, eye: "hurt", curl: 2, lift: [4, 6, 6] }),
    P({ pages: "falling", sink: 7, eye: "dead" }),
    P({ pages: "sunk", sink: 15, eye: "dead", puff: -2 }),
    P({ pages: "sunk", sink: 21, eye: "dead", puff: -5 }),
  ].map(draw),
};

writeFileSync("game/sprites/creatures/rankraken.ts", toModule({
  id: "rankraken", name: "RANKRAKEN", exportName: "RANKRAKEN", w: W, h: H, palette: pal,
  doc: "Rankraken, the Retrieval Reef guardian. Front view, 96×96. An octopus librarian with a card index set in its mantle, holding three pages on a podium where height is rank. Each idle beat a drawer lights, the pages are scored, and the page with the gold evidence line climbs to first place (search, then rerank). Its attack, Cited Strike, casts its arms wide, scores and re-sorts the catch, then thrusts the top page forward with the evidence ringed. Hurt pages are cut through the evidence; when it faints the pages sink and it settles on the sand.",
  fps: { idle: 3, attack: 6, hurt: 8, faint: 4 }, anims, generator: "scripts/art/reef-guardian.mjs",
}));
console.log("wrote rankraken");
