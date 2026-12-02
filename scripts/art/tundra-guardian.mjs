// Generates game/sprites/creatures/mergodon.ts (96x96 guardian, Token Tundra).
// Mergodon: a shaggy, frost-furred mastodon carrying a row of lettered ice blocks on its back. The
// blocks are tokens: over the idle loop a glowing merge bracket fuses one adjacent pair after
// another into a single wider block (a BPE merge), and its attack stomps the merged block loose.
// Tusks curl like brackets. Original design.
import { writeFileSync } from "node:fs";
import { Canvas, toModule } from "./raster.mjs";

const W = 96, H = 96;
const pal = {
  k: "#121828", i: "#2a3450",
  a: "#4a5a7c", b: "#7a8cb0", c: "#b6c6de", d: "#eef4fc", // frost fur ramp
  f: "#3a2a3a", g: "#5c4458", // trunk skin / feet
  l: "#9a8460", m: "#d4c094", n: "#fff4d8", // tusk ivory
  p: "#4a2244", q: "#7c3a70", r: "#b45ea2", s: "#e2a0d0", // token block A (plum)
  t: "#164a4e", u: "#2a7c7c", v: "#52b8aa", w: "#a6ece0", // token block B (teal)
  y: "#ffd24a", z: "#fff4a8", o: "#ff8a3c", // merge glow
  e: "#0a0c14", h: "#ffffff", x: "#ff4f6d",
  j: "#8ea4c8", // snow shadow
};
const FUR = ["a", "b", "c", "d"], TUSK = ["l", "m", "n"], A = ["p", "q", "r", "s"], B = ["t", "u", "v", "w"], GLOW = ["o", "y", "z", "z"];
const base = { dy: 0, merge: -1, eye: "open", raise: 0, flash: 0, sink: 0, throwN: 0, breath: 0 };
// four tokens on the back: x offset, width, ramp
const TOKENS = [[38, 9, A], [48, 8, B], [57, 10, A], [68, 8, B]];

function block(c, x, y, w, h, ramp) {
  const part = c.nextPart();
  c.rect(x, y, w, h, ramp[1], part);
  c.rect(x, y, w, 2, ramp[3], part); c.rect(x, y + 2, w, 1, ramp[2], part);
  c.rect(x, y + h - 2, w, 2, ramp[0], part);
  c.rect(x + w - 1, y + 2, 1, h - 4, ramp[0], part);
  // a tiny glyph mark so each block reads as a lettered tile
  c.rect(x + Math.floor(w / 2) - 1, y + 4, 3, 1, ramp[3], part); c.rect(x + Math.floor(w / 2), y + 5, 1, 2, ramp[3], part);
}

function draw(p) {
  const c = new Canvas(W, H), dy = p.dy + p.sink;
  // snow shadow
  if (p.sink < 30) c.ellipse(52, 90, 40, 4, ["j", "j", "j"], { part: c.nextPart() });
  // far legs (darker) then near legs
  for (const [x, far] of [[44, 1], [76, 1], [32, 0], [64, 0]]) {
    const lift = !far && x === 32 ? p.raise : 0;
    const top = 60 + dy - lift, bot = Math.min(89, 88 + dy - lift);
    c.ellipse(x, (top + bot) / 2, 6, (bot - top) / 2 + 1, far ? ["a", "a", "b", "b"] : FUR, { part: c.nextPart() });
    c.rect(x - 5, bot - 3, 11, 3, "g", c.nextPart());
    for (const k of [-3, 0, 3]) c.set(x + k, bot - 1, "n", -1);
  }
  // body
  const body = c.ellipse(56, 50 + dy, 31, 20, FUR, { part: c.nextPart() });
  // shaggy fringe hanging under the body
  for (let x = 30; x <= 84; x += 3) { const len = 3 + ((x * 7) % 4); c.rect(x, 66 + dy, 2, len, x % 2 ? "b" : "a", body); c.set(x, 66 + dy + len, "a", body); }
  // tokens on the back, with a blanket strap
  c.rect(36, 34 + dy, 42, 2, "g", c.nextPart());
  const ty = 23 + dy;
  if (p.throwN === 0) {
    TOKENS.forEach(([x, w, ramp], i) => {
      if (p.merge >= 0 && (i === p.merge || i === p.merge + 1)) return;
      block(c, x, ty, w, 11, ramp);
    });
    if (p.merge >= 0) {
      const [x0] = TOKENS[p.merge], [x1, w1] = TOKENS[p.merge + 1];
      block(c, x0, ty - 1, x1 + w1 - x0, 11, GLOW);
      // the merge bracket above the fused pair
      c.rect(x0, ty - 4, x1 + w1 - x0, 1, "z", -1); c.rect(x0, ty - 4, 1, 2, "z", -1); c.rect(x1 + w1 - 1, ty - 4, 1, 2, "z", -1);
    }
  } else {
    // attack: the merged block is flung forward in an arc, the rest stay
    TOKENS.forEach(([x, w, ramp], i) => { if (i > 1) block(c, x, ty, w, 10, ramp); });
    const t = p.throwN / 3, bx = Math.round(40 - 34 * t), by = Math.round(ty - 14 * Math.sin(Math.PI * t) + 20 * t * t);
    block(c, bx, by, 17, 11, GLOW);
    for (let k = 1; k <= 3; k++) c.set(bx + 18 + k * 3, by + 5 + k, "z", -1);
  }
  // head, ear, dome
  const hy = 42 + dy - p.raise;
  c.ellipse(36, hy - 2, 9, 12, FUR, { part: c.nextPart() }); // ear flap
  const head = c.ellipse(22, hy, 14, 15, FUR, { part: c.nextPart() });
  c.ellipse(24, hy - 12, 9, 6, FUR, { part: head }); // skull dome
  for (let k = 0; k < 5; k++) c.set(16 + k * 3, hy - 16 + (k % 2), "d", -1); // frost tuft
  // trunk: a chain of discs curling forward at the tip
  const raiseT = p.raise > 0 ? 1 : 0;
  const pts = raiseT
    ? [[12, hy + 8], [8, hy + 4], [5, hy - 2], [4, hy - 8], [6, hy - 13]]
    : [[14, hy + 10], [11, hy + 16], [9, hy + 22], [8, hy + 28], [10, hy + 33], [14, hy + 35]];
  const trunk = c.nextPart();
  pts.forEach(([x, y], i) => c.ellipse(x, y, 5 - i * 0.5, 4, FUR, { part: trunk }));
  const [tx, tyy] = pts[pts.length - 1];
  c.disc(tx, tyy, 2, 2, "g", -1);
  for (const [x, y] of pts.slice(1, -1)) c.rect(x - 2, y, 4, 1, "a", -1); // trunk rings
  // tusks: bracket-shaped curves from the jaw
  for (const [sx, s] of [[18, 0], [24, 1]]) {
    const part = c.nextPart();
    for (let u = 0; u <= 1.0001; u += 0.04) {
      const x = sx - 20 * u + s * 2, y = hy + 8 + 22 * u - 26 * u * u;
      c.ellipse(x, y, 2 - u * 1.1, 2 - u * 1.1, s ? ["l", "l", "m"] : TUSK, { part });
    }
  }
  // eye
  const ex = 18, ey = hy - 3;
  if (p.eye === "dead") { c.line(ex - 2, ey - 2, ex + 2, ey + 2, "x", -1); c.line(ex - 2, ey + 2, ex + 2, ey - 2, "x", -1); }
  else if (p.eye === "blink") c.rect(ex - 3, ey, 6, 1, "e", -1);
  else { c.disc(ex, ey, 3, 3, "e", -1); c.set(ex - 1, ey - 1, p.eye === "hurt" ? "x" : "h", -1); c.set(ex, ey - 1, p.eye === "hurt" ? "x" : "y", -1); c.rect(ex - 3, ey - 4, 6, 1, "a", -1); }
  // frost breath from the trunk tip during the attack
  if (p.breath) for (let k = 0; k < p.breath * 4; k++) c.set(tx - 3 - k * 2, tyy - 2 + ((k * 5) % 7) - 3, k % 2 ? "d" : "w", -1);
  if (p.flash) for (const [x, y] of [[8, 20], [86, 30], [50, 14], [90, 60]]) { c.set(x, y + dy, "h", -1); c.set(x - 1, y + dy, "z", -1); c.set(x + 1, y + dy, "z", -1); }
  c.outline("k", "i", new Set(["y", "z", "h", "e", "x", "w", "o", "j"]));
  return c.rows();
}
const P = (o) => ({ ...base, ...o });
const anims = {
  idle: [P({ merge: -1 }), P({ merge: 0, dy: -1 }), P({ merge: 1, dy: -1 }), P({ merge: 2, eye: "blink" })].map(draw),
  attack: [P({ raise: 3, merge: 0, dy: -1 }), P({ raise: 6, merge: 0, dy: -2, breath: 1 }), P({ throwN: 1, dy: 1, breath: 2, flash: 1 }), P({ throwN: 2, dy: 2, breath: 3, flash: 1 }), P({ throwN: 3, dy: 1 })].map(draw),
  hurt: [P({ dy: 1, eye: "hurt", flash: 1 }), P({ dy: 2, eye: "hurt", merge: 2 }), P({ dy: 1, eye: "hurt" })].map(draw),
  faint: [P({ sink: 3, eye: "hurt" }), P({ sink: 10, eye: "dead" }), P({ sink: 22, eye: "dead" }), P({ sink: 36, eye: "dead" })].map(draw),
};

writeFileSync("game/sprites/creatures/mergodon.ts", toModule({
  id: "mergodon", name: "MERGODON", exportName: "MERGODON", w: W, h: H, palette: pal,
  doc: "Mergodon, the Token Tundra guardian. Front view, 96×96. A frost-furred mastodon carrying four lettered ice blocks (tokens) on its back; a glowing merge bracket fuses one adjacent pair after another into a single block (a BPE merge), and its attack flings the merged block. Tusks curl like brackets.",
  fps: { idle: 3, attack: 7, hurt: 8, faint: 4 }, anims, generator: "scripts/art/tundra-guardian.mjs",
}));
console.log("wrote mergodon");
