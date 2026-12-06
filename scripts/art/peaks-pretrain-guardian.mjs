// Generates game/sprites/creatures/routhorn.ts (96x96 guardian, Pretrain Peaks).
// Routhorn: a massive mountain ram with ridged, back-swept horns. Four crystal spines grow along
// its back; they are its experts. A router gem on its brow picks two of the four for every step
// (top-2 mixture of experts): the chosen spines blaze in their own colour while the others stay
// dim, so only part of the beast is ever "active". Its attack rears up, the router flares and the
// two chosen experts discharge in a forward charge. Original design.
import { writeFileSync } from "node:fs";
import { Canvas, toModule } from "./raster.mjs";

const W = 96, H = 96;
const pal = {
  k: "#14121e", i: "#2c2838",
  a: "#6a5e6c", b: "#9c8e96", c: "#cbbfba", d: "#f2ece2", // fleece ramp
  f: "#3a3040", g: "#5a4c5e", // face, hooves
  l: "#5a4a34", m: "#8c7650", n: "#c4ac7c", // horn
  p: "#6a1e44", q: "#a83a6a", r: "#e06a98", s: "#ffb6d0", // expert A (rose)
  t: "#124a44", u: "#1e8276", v: "#46c4ae", w: "#aef2e0", // expert B (teal)
  1: "#3c3a58", 2: "#5c5a80", 3: "#8a88aa", // idle expert (dim)
  y: "#ffd04a", z: "#fff4b0", // router glow
  e: "#0a0910", h: "#ffffff", x: "#ff4f6d",
  j: "#4e4658", // scree shadow
};
const FLEECE = ["a", "b", "c", "d"], HORN = ["l", "m", "n", "n"], A = ["p", "q", "r", "s"], B = ["t", "u", "v", "w"], DIM = ["1", "2", "3", "3"];
// four expert spines along the back: x, height, colour ramp when active
const SPINES = [[44, 16, A], [54, 20, B], [64, 18, A], [73, 13, B]];
const base = { dy: 0, picks: [], eye: "open", rear: 0, flare: 0, sink: 0, charge: 0, flicker: 0 };

/** A faceted crystal shard: left facet lit, right facet shaded, bright core line. */
function shard(c, x, yBase, hgt, ramp, lean = 0) {
  const part = c.nextPart();
  for (let k = 0; k < hgt; k++) {
    const y = yBase - k, half = Math.max(1, Math.round(4 * (1 - k / hgt) + 0.6)), cx = x + Math.round((lean * k) / hgt);
    for (let dx = -half; dx < half; dx++) c.set(cx + dx, y, dx < -1 ? ramp[2] : dx < 0 ? ramp[3] : dx < half - 1 ? ramp[1] : ramp[0], part);
  }
  c.set(x + lean, yBase - hgt, ramp[3], part);
  return part;
}

function draw(p) {
  const c = new Canvas(W, H), dy = p.dy + p.sink;
  if (p.sink < 30) c.ellipse(52, 90, 38, 4, ["j", "j", "j"], { part: c.nextPart() });
  // legs: far pair darker, near pair full ramp; the front pair lifts when rearing
  for (const [x, far] of [[40, 1], [74, 1], [30, 0], [66, 0]]) {
    const front = x < 50, lift = front ? p.rear : 0;
    const top = 60 + dy - lift, bot = Math.min(89, 88 + dy - lift - (front ? Math.floor(p.rear / 2) : 0));
    const leg = c.nextPart();
    c.ellipse(x, top + 6, 6, 8, far ? ["a", "a", "b", "b"] : FLEECE, { part: leg }); // fleeced haunch
    c.ellipse(x, (top + bot) / 2 + 4, 3, (bot - top) / 2 - 3, far ? ["f", "f", "g", "g"] : ["f", "g", "g", "b"], { part: leg }); // short-haired shank
    c.rect(x - 4, bot - 3, 8, 3, "f", c.nextPart()); c.rect(x - 4, bot - 3, 8, 1, "g", -1);
    c.set(x, bot - 1, "k", -1);
  }
  // body: deep fleece with curled tufts
  const by = 50 + dy - Math.floor(p.rear / 2);
  const body = c.ellipse(57, by, 30, 18, FLEECE, { part: c.nextPart() });
  // curls: small hooked arcs scattered over the fleece, shaded by where they sit on the body
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let n = 0; n < 34; n++) {
    const x = Math.round(31 + rnd() * 52), y = Math.round(by - 10 + rnd() * 22);
    const u = (x - 57) / 28, v = (y - by) / 16; if (u * u + v * v > 0.8) continue;
    const dark = y > by + 3 ? "a" : "b", lit = y > by + 3 ? "b" : "d";
    c.set(x, y, dark, body); c.set(x + 1, y + 1, dark, body); c.set(x + 2, y, dark, body); c.set(x + 1, y - 1, lit, body);
  }
  for (let x = 32; x <= 82; x += 4) c.rect(x, by + 15, 2, 2 + ((x * 3) % 3), x % 8 ? "b" : "a", body);
  // the expert spines along the spine; the router's picks blaze
  const flick = p.flicker;
  SPINES.forEach(([x, hgt, ramp], i) => {
    const on = p.picks.includes(i) && !(flick && i % 2 === flick % 2);
    const yb = by - 13 + Math.round(Math.abs(x - 58) / 6);
    shard(c, x, yb, hgt + (on && p.charge ? 2 : 0), on ? ramp : DIM, i < 2 ? -2 : 2);
    if (on) { c.set(x - 2, yb - hgt - 2, "z", -1); c.set(x + 3, yb - hgt + 1, "z", -1); }
  });
  // a faint bus from the brow along the neck to the chosen spines
  // head: long, ibex-like face angled down-left
  const hx = 23, hy = 40 + dy - p.rear;
  c.ellipse(34, hy + 4, 9, 11, FLEECE, { part: c.nextPart() }); // neck ruff
  const head = c.ellipse(hx, hy, 10, 11, ["g", "b", "c", "d"], { part: c.nextPart() });
  c.ellipse(hx - 6, hy + 8, 6, 6, ["g", "b", "b", "c"], { part: head }); // long muzzle
  c.rect(hx - 4, hy - 9, 3, 15, "d", -1); c.rect(hx - 3, hy - 9, 1, 15, "c", -1); // pale blaze down the face
  c.set(hx - 11, hy + 9, "e", -1); c.set(hx - 10, hy + 9, "e", -1); c.rect(hx - 10, hy + 12, 4, 1, "f", -1); // nostril, mouth
  // ear flicking back from under the horn
  c.ellipse(hx + 8, hy - 2, 5, 2, ["g", "b", "b", "c"], { angle: 0.4, part: c.nextPart() });
  // chin beard: a tapering tuft hanging straight down
  const beard = c.nextPart();
  for (let k = 0; k < 7; k++) c.rect(hx - 6 + Math.floor(k / 3), hy + 13 + k, Math.max(1, 4 - Math.floor(k / 2)), 1, k % 2 ? "b" : "a", beard);
  // horns: thick ridged arcs sweeping up and back over the body
  for (const [sx, far] of [[hx + 5, 1], [hx + 1, 0]]) {
    const part = c.nextPart();
    for (let u = 0; u <= 1.0001; u += 0.025) {
      const x = sx + 32 * u + (far ? 3 : 0) - 6 * u * u * u, y = hy - 9 - 24 * Math.sin(Math.PI * 0.7 * u) + 18 * u * u * u;
      const r = 4.6 - 3.0 * u, ridge = Math.floor(u * 16) % 2;
      c.ellipse(x, y, r, r, far ? ["l", "l", "m", "m"] : ridge ? HORN : ["l", "m", "m", "n"], { part });
    }
  }
  // router gem on the brow: a diamond that pulses with every routing decision
  const gx = hx + 1, gy = hy - 8, gl = p.flare ? 3 : 2;
  for (let k = -gl; k <= gl; k++) for (let j = -(gl - Math.abs(k)); j <= gl - Math.abs(k); j++) c.set(gx + j, gy + k, Math.abs(j) + Math.abs(k) < gl ? "z" : "y", -1);
  if (p.flare) { c.set(gx, gy - 5, "z", -1); c.set(gx - 5, gy, "z", -1); c.set(gx + 5, gy, "z", -1); c.set(gx - 4, gy - 4, "y", -1); c.set(gx + 4, gy - 4, "y", -1); }
  // eye
  const ex = hx - 3, ey = hy - 1;
  if (p.eye === "dead") { c.line(ex - 2, ey - 2, ex + 2, ey + 2, "x", -1); c.line(ex - 2, ey + 2, ex + 2, ey - 2, "x", -1); }
  else if (p.eye === "blink") c.rect(ex - 2, ey, 5, 1, "e", -1);
  else { c.rect(ex - 2, ey - 1, 5, 3, p.eye === "hurt" ? "x" : "y", -1); c.rect(ex - 1, ey, 3, 1, "e", -1); c.rect(ex - 3, ey - 2, 6, 1, "f", -1); } // goat-like bar pupil
  // charge: a two-colour streak from the chosen spines past the head
  if (p.charge) { // each chosen expert fires its own beam forward over the head; they meet at one point
    const tx = 4, ty = 14 + 6 * p.charge;
    p.picks.forEach((i) => {
      const [x, hgt, ramp] = SPINES[i]; const sy = by - 13 + Math.round(Math.abs(x - 58) / 6) - hgt;
      c.line(x, sy, tx, ty, ramp[2], -1); c.line(x, sy + 1, tx, ty + 1, ramp[3], -1);
    });
    c.disc(tx + 2, ty, 3, 3, "z", -1); c.set(tx + 2, ty, "h", -1);
  }
  if (p.flare) for (const [x, y] of [[6, 18], [88, 28], [52, 8], [90, 58]]) { c.set(x, y + dy, "h", -1); c.set(x - 1, y + dy, "z", -1); c.set(x + 1, y + dy, "z", -1); }
  c.outline("k", "i", new Set(["y", "z", "h", "e", "x", "j"]));
  return c.rows();
}
const P = (o) => ({ ...base, ...o });
const anims = {
  idle: [P({ picks: [0, 2] }), P({ picks: [1, 3], dy: -1 }), P({ picks: [0, 3], dy: -1 }), P({ picks: [1, 2], eye: "blink" })].map(draw),
  attack: [P({ picks: [1, 2], rear: 3 }), P({ picks: [1, 2], rear: 6, flare: 1, dy: -1 }), P({ picks: [1, 2], flare: 1, charge: 1, dy: 1 }), P({ picks: [1, 2], charge: 2, dy: 2 }), P({ picks: [1, 2], dy: 1 })].map(draw),
  hurt: [P({ picks: [0, 2], dy: 1, eye: "hurt", flicker: 1 }), P({ picks: [0, 1, 2, 3], dy: 2, eye: "hurt", flicker: 2 }), P({ picks: [], dy: 1, eye: "hurt" })].map(draw),
  faint: [P({ sink: 3, eye: "hurt", picks: [0] }), P({ sink: 10, eye: "dead" }), P({ sink: 22, eye: "dead" }), P({ sink: 36, eye: "dead" })].map(draw),
};

writeFileSync("game/sprites/creatures/routhorn.ts", toModule({
  id: "routhorn", name: "ROUTHORN", exportName: "ROUTHORN", w: W, h: H, palette: pal,
  doc: "Routhorn, the Pretrain Peaks guardian. Front view, 96×96. A mountain ram with ridged, back-swept horns and four crystal expert spines along its back; the router gem on its brow lights two of the four at a time (top-2 mixture of experts), so only part of the beast is ever active. Its attack rears, flares the router and discharges the two chosen experts in a charge.",
  fps: { idle: 3, attack: 7, hurt: 8, faint: 4 }, anims, generator: "scripts/art/peaks-pretrain-guardian.mjs",
}));
console.log("wrote routhorn");
