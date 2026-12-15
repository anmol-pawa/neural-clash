// Generates game/sprites/creatures/cachelon.ts (96x96 guardian, Inference Interchange).
// Cachelon: an old station tortoise in a conductor's cap. Its shell is a wall of left-luggage lockers,
// one column per token already served: a cyan Key door above a magenta Value door. Every idle beat
// it files one more column (decode appends one token's K and V; nothing earlier is recomputed), and
// the newest pair glows while it is being written. Its attack, Prefill Burst, flings every door open
// at once (the prompt is processed in one parallel pass) and then fires tokens from its beak one at a
// time (decode). When hurt, doors flash red (evicted entries); when it faints, the lockers go dark
// column by column and it pulls its head into the shell. Original design.
import { writeFileSync } from "node:fs";
import { Canvas, toModule } from "./raster.mjs";

const W = 96, H = 96;
const pal = {
  k: "#14121c", i: "#2a2838",
  a: "#1e3a3e", b: "#2f5a5c", c: "#4f8582", d: "#86b8a8", // tortoise skin ramp
  s: "#2b2d40", t: "#45496a", u: "#6e7598", v: "#a9b0cc", // steel shell ramp
  p: "#8a6a40", q: "#d2b884", // plastron
  l: "#145f80", m: "#34bde2", o: "#b4f2ff", // Key doors (cyan)
  r: "#741a62", w: "#dc48a2", z: "#ffb6e2", // Value doors (magenta)
  f: "#9a5410", g: "#ffb22e", y: "#fff0a6", // sodium amber
  n: "#1a2250", B: "#33428a", // conductor's cap
  e: "#0a0910", h: "#ffffff", x: "#ff4f6d", j: "#2c3a44",
};
const SKIN = ["a", "b", "c", "d"], STEEL = ["s", "t", "u", "v"];
const COLS = 7;
const base = { dy: 0, breathe: 0, fill: 5, writing: true, lamp: 0, eye: "open", pull: 0, flare: 0, beam: 0, miss: 0, dark: 0, retract: 0, sink: 0, mouth: 0 };

function draw(p) {
  const c = new Canvas(W, H), dy = p.dy + p.sink;
  if (p.sink < 30) c.ellipse(52, 90, 40, 4, ["j", "j", "j"], { part: c.nextPart() });
  // four stumpy legs, rear pair darker; scaled skin with amber claws
  for (const [x, far] of [[76, 1], [44, 1], [82, 0], [38, 0]]) {
    const top = 70 + dy, bot = Math.min(89, 88 + dy), leg = c.nextPart();
    c.ellipse(x, top + 4, 7, 7, far ? ["a", "a", "b", "b"] : SKIN, { part: leg }); // thigh
    c.rect(x - 6, top + 4, 12, Math.max(0, bot - top - 4), far ? "a" : "b", leg);
    c.rect(x - 6, top + 4, 3, Math.max(0, bot - top - 4), far ? "b" : "c", leg);
    c.rect(x - 7, bot - 3, 14, 3, far ? "a" : "b", leg); c.rect(x - 7, bot - 3, 14, 1, far ? "b" : "c", leg); // round foot
    for (let yy = top + 7; yy < bot - 4; yy += 4) c.rect(x - 3, yy, 5, 1, "a", -1); // scale bands
    for (const cx of [x - 6, x - 1, x + 4]) { c.rect(cx, bot - 1, 2, 1, "f", -1); c.set(cx, bot - 2, "g", -1); } // claws
  }
  // tail stub
  c.ellipse(91, 72 + dy, 3, 3, SKIN, { part: c.nextPart() });
  // plastron rim under the shell
  const by = 62 + dy - p.breathe;
  c.ellipse(61, by + 9, 30, 7, ["p", "p", "q", "q"], { part: c.nextPart() });
  // the shell: a steel dome with a locker grid riveted to it
  const sx = 61, sy = by - 6, srx = 30, sry = 30;
  const inDome = (x, y) => ((x + 0.5 - sx) / srx) ** 2 + ((y + 0.5 - sy) / sry) ** 2 <= 1 && y <= by + 8;
  const shell = c.ellipse(sx, sy, srx, sry, STEEL, { part: c.nextPart(), clip: (x, y) => y <= by + 8 });
  c.rect(sx - 29, by + 6, 59, 3, "t", shell); c.rect(sx - 29, by + 6, 59, 1, "u", shell); // rim band
  for (let x = sx - 27; x <= sx + 27; x += 6) c.set(x, by + 7, "v", shell); // rim rivets
  // locker grid: COLS columns × (K door over V door). Column i holds token i's key and value.
  const gx = 41, gy = by - 22, cw = 6, kh = 10, vh = 10;
  c.rect(gx - 1, gy - 1, COLS * cw + 1, kh + vh + 3, "s", -1);
  for (let col = 0; col < COLS; col++) {
    const x0 = gx + col * cw;
    const evicted = p.dark > 0 && col >= COLS - p.dark;
    const filled = !evicted && (p.flare ? true : col < p.fill);
    const isNew = p.writing && !p.flare && !p.dark && col === p.fill - 1;
    const missed = p.miss && (col === 1 || col === 4);
    for (const [row, y0, hgt, ramp] of [[0, gy, kh, ["l", "m", "o"]], [1, gy + kh + 1, vh, ["r", "w", "z"]]]) {
      if (!inDome(x0 + 2, y0 + hgt / 2)) continue;
      if (missed && row === 0) { c.rect(x0, y0, cw - 1, hgt, "x", -1); c.rect(x0 + 1, y0 + 1, 1, hgt - 2, "z", -1); continue; }
      if (!filled) { // an empty locker: a dark steel door with a slot
        c.rect(x0, y0, cw - 1, hgt, "t", -1); c.rect(x0, y0, 1, hgt, "u", -1); c.rect(x0 + 1, y0 + 3, 3, 1, "s", -1);
        continue;
      }
      if (p.flare) { // doors thrown open: the glowing inside shows
        c.rect(x0, y0, cw - 1, hgt, ramp[p.flare > 1 ? 2 : 1], -1); c.rect(x0 + 1, y0 + 1, cw - 3, hgt - 2, p.flare > 1 ? "h" : ramp[2], -1);
        c.rect(x0 + cw - 2, y0, 1, hgt, ramp[0], -1); // the open door edge
        continue;
      }
      c.rect(x0, y0, cw - 1, hgt, ramp[1], -1); c.rect(x0, y0, 1, hgt, ramp[2], -1); c.rect(x0 + cw - 2, y0, 1, hgt, ramp[0], -1);
      c.set(x0 + 3, y0 + hgt / 2, isNew ? "h" : ramp[2], -1); // handle
      c.rect(x0 + 1, y0 + 2, 2, 1, ramp[0], -1); // number plate
      if (isNew) c.rect(x0 + 1, y0 + hgt - 3, 3, 1, "h", -1); // the pair being written now
    }
  }
  // K / V labels on the grid's left stile
  for (const [yy, ch] of [[gy + 3, "m"], [gy + kh + 4, "w"]]) { c.rect(gx - 3, yy, 1, 4, ch, -1); c.set(gx - 2, yy + 1, ch, -1); c.set(gx - 2, yy + 2, ch, -1); }
  // shell plates above the grid with rivets, and a little station lamp on top (the decode clock)
  for (const [rx, ry] of [[46, gy - 7], [61, gy - 10], [76, gy - 7], [88, gy + 6], [34, gy + 8]]) if (inDome(rx, ry)) { c.set(rx, ry, "v", -1); c.set(rx + 1, ry + 1, "s", -1); }
  c.line(sx - 22, gy - 3, sx + 22, gy - 3, "s", -1);
  const lx = 60, ltop = sy - sry - 5;
  c.rect(lx, ltop + 3, 2, 5, "s", c.nextPart());
  const lampPart = c.nextPart();
  c.rect(lx - 2, ltop, 6, 4, "t", lampPart);
  c.rect(lx - 1, ltop + 1, 4, 2, p.dark ? "s" : p.lamp ? "y" : "g", lampPart);
  // neck and head: reaching out to the left; retracts into the shell when it faints
  const hx = 21 + p.pull + p.retract, hy = 56 + dy - Math.round(p.breathe / 2) + (p.retract ? 4 : 0);
  if (p.retract < 14) {
    c.ellipse(Math.max(hx + 10, 32), hy + 6, 10, 8, SKIN, { part: c.nextPart() }); // neck
    const head = c.ellipse(hx, hy, 12, 10, SKIN, { part: c.nextPart() });
    c.ellipse(hx - 8, hy + 4, 6, 5, ["a", "b", "c", "c"], { part: head }); // beak
    c.line(hx - 12, hy + 5, hx - 4, hy + 6, "a", -1); // beak line
    if (p.mouth) { c.rect(hx - 12, hy + 5, 7, 2, "e", -1); c.set(hx - 11, hy + 5, "x", -1); }
    for (let k = 0; k < 3; k++) c.set(hx + 2 + k * 2, hy + 4 - k, "a", -1); // cheek scales
    // conductor's cap with an amber band and a brim over the eyes
    const cap = c.nextPart();
    c.ellipse(hx + 1, hy - 8, 9, 5, ["n", "n", "B", "B"], { part: cap, clip: (x, y) => y <= hy - 6 });
    c.rect(hx - 8, hy - 7, 17, 2, "g", cap); c.rect(hx - 8, hy - 7, 17, 1, "y", cap);
    c.rect(hx - 12, hy - 5, 10, 2, "n", c.nextPart()); // brim
    c.set(hx + 1, hy - 10, "y", -1); c.set(hx + 2, hy - 10, "g", -1); // badge
    // eye
    const ex = hx - 4, ey = hy - 1;
    if (p.eye === "dead") { c.line(ex - 2, ey - 2, ex + 2, ey + 2, "x", -1); c.line(ex - 2, ey + 2, ex + 2, ey - 2, "x", -1); }
    else if (p.eye === "blink") c.rect(ex - 2, ey, 5, 1, "e", -1);
    else { c.rect(ex - 2, ey - 1, 4, 3, "e", -1); c.set(ex - 1, ey, p.eye === "hurt" ? "x" : "g", -1); c.set(ex, ey - 1, p.eye === "hurt" ? "h" : "y", -1); }
  } else c.ellipse(32, by - 2, 5, 4, ["a", "a", "b", "b"], { part: c.nextPart() }); // just the crown of the head in the shell mouth
  // Prefill Burst: a fan of tokens leaves the beak; decode then sends them one by one
  if (p.beam) {
    const bx = hx - 14, bY = hy + 6;
    const cubes = p.beam === 1 ? [[0, 0], [-4, -5], [-4, 5], [-8, -10], [-8, 0], [-8, 10]] : p.beam === 2 ? [[-1, 0], [-7, 0]] : [[-5, 0]];
    for (const [ox, oy] of cubes) {
      const x = bx + ox, y = bY + oy, k = (ox + oy) & 1;
      c.rect(x - 1, y - 1, 3, 3, k ? "m" : "w", -1); c.set(x - 1, y - 1, k ? "o" : "z", -1);
    }
    if (p.beam === 1) for (const [x, y] of [[bx + 2, bY - 2], [bx + 2, bY + 2]]) c.set(x, y, "y", -1);
  }
  if (p.flare > 1) for (const [x, y] of [[36, 26], [58, 16], [86, 26], [93, 46]]) { c.set(x, y + dy, "y", -1); c.set(x - 1, y + dy, "g", -1); c.set(x + 1, y + dy, "g", -1); c.set(x, y + dy - 1, "h", -1); }
  c.outline("k", "i", new Set(["y", "h", "e", "x", "j", "g", "o", "z"]));
  return c.rows();
}
const P = (o) => ({ ...base, ...o });
const anims = {
  idle: [P({ fill: 4 }), P({ fill: 5, breathe: 1, lamp: 1 }), P({ fill: 6, breathe: 1 }), P({ fill: 7, lamp: 1, eye: "blink" })].map(draw),
  attack: [P({ fill: 7, pull: 4, writing: false }), P({ flare: 1, pull: 2, dy: -1 }), P({ flare: 2, pull: 3, mouth: 1, beam: 1, lamp: 1 }), P({ fill: 7, writing: false, pull: 1, mouth: 1, beam: 2, dy: 1 }), P({ fill: 7, writing: false, mouth: 1, beam: 3, lamp: 1 })].map(draw),
  hurt: [P({ dy: 1, eye: "hurt", miss: 1, writing: false, pull: 3 }), P({ dy: 2, eye: "hurt", writing: false, pull: 4 }), P({ dy: 1, eye: "hurt", miss: 1, writing: false, pull: 2 })].map(draw),
  faint: [P({ sink: 2, eye: "hurt", dark: 2, writing: false, retract: 6 }), P({ sink: 8, dark: 5, eye: "dead", writing: false, retract: 14 }), P({ sink: 18, dark: 7, writing: false, retract: 14 }), P({ sink: 30, dark: 7, writing: false, retract: 14 })].map(draw),
};

writeFileSync("game/sprites/creatures/cachelon.ts", toModule({
  id: "cachelon", name: "CACHELON", exportName: "CACHELON", w: W, h: H, palette: pal,
  doc: "Cachelon, the Inference Interchange guardian. Front view, 96×96. An old station tortoise in a conductor's cap whose shell is a wall of left-luggage lockers: one column per token served, a cyan Key door above a magenta Value door (the KV cache). Each idle beat files one more column, the newest pair glowing as it is written (decode appends; nothing is recomputed). Its attack, Prefill Burst, throws every door open at once (one parallel pass over the prompt) and then fires tokens from its beak one at a time (decode). Hurt doors flash red (evicted entries); when it faints the lockers go dark and it pulls its head into the shell.",
  fps: { idle: 3, attack: 7, hurt: 8, faint: 4 }, anims, generator: "scripts/art/interchange-guardian.mjs",
}));
console.log("wrote cachelon");
