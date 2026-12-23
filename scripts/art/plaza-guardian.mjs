// Generates game/sprites/creatures/mandibrace.ts (96x96 guardian, Prompt Plaza).
// Mandibrace: a stag beetle reared up in a printer's apron. Its mandibles are a pair of brass curly
// braces, and the gap between them is a template slot. Every idle beat a value drops into the empty
// slot (strict rendering: the slot must be filled) and one more field of the schema form on its belly
// is ticked. Its attack, Strict Parse, shows validate-repair-retry: the braces snap on a reply, one
// field fails in red, the field is repaired, and the stamp comes down with a green tick. When hurt,
// fields fail and the braces are knocked askew; when it faints the value drops out, the form goes
// blank and the braces sag apart. Original design.
import { writeFileSync } from "node:fs";
import { Canvas, toModule } from "./raster.mjs";

const W = 96, H = 96;
const pal = {
  k: "#1a1226", i: "#30223e",
  a: "#35225c", b: "#5a3c94", c: "#8660c8", d: "#c4a4f2", // jacaranda-violet shell ramp
  n: "#0e3a4a", m: "#17707e", o: "#2f9c9e", q: "#9ae4d4", // ink-teal limbs and head
  f: "#7a4a12", g: "#c88a1c", G: "#ffd050", y: "#fff2b0", // brass ramp (the braces)
  s: "#8c3526", t: "#b84e32", u: "#dc7448", // terracotta apron
  w: "#b8a488", v: "#e2d0b2", p: "#fbf3de", // paper
  z: "#d8344a", Z: "#ff8a94", r: "#1f7a48", j: "#4fd07c", J: "#c4ffd4", // invalid / valid
  e: "#0c0814", h: "#ffffff", S: "#3a2f48",
};
const SHELL = ["a", "b", "c", "d"], INK = ["n", "m", "o", "q"];
const TICK = ["....#", "#..#.", ".##.."], CROSS = ["#.#", ".#.", "#.#"];
const glyph = (c, x, y, rows, ch) => rows.forEach((row, jy) => [...row].forEach((g, ix) => { if (g === "#") c.set(x + ix, y + jy, ch, -1); }));

/** Shaded tube along a polyline: a dark core, a mid layer, then a highlight offset towards the light. */
function tube(c, pts, r, ramp, part) {
  const walk = (fn) => {
    for (let s = 0; s < pts.length - 1; s++) {
      const [x0, y0] = pts[s], [x1, y1] = pts[s + 1], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2) || 1;
      for (let k = 0; k <= n; k++) fn(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n);
    }
  };
  walk((x, y) => c.disc(x, y, r, r, ramp[0], part));
  walk((x, y) => c.disc(x - 0.4, y - 0.4, r - 0.8, r - 0.8, ramp[1], part));
  walk((x, y) => c.disc(x - 0.8, y - 0.8, Math.max(0.6, r - 1.8), Math.max(0.6, r - 1.8), ramp[2], part));
}

// rows: state of the three form fields: 0 blank, 1 valid, 2 invalid, 3 being repaired
const base = { dy: 0, lean: 0, breathe: 0, gape: 0, tilt: 0, value: "in", rows: [1, 1, 1], eye: "open", stamp: "rest", wings: 0, sink: 0, ant: 0, flash: 0 };

function brace(c, side, p, hy) { // side -1 draws "{", side 1 draws "}"; the nib points away from the slot
  const cx = 48 + p.lean, off = 17 + p.gape;
  const P = (dx, y, sag = 0) => [cx + side * (off + dx) + (p.tilt * (30 - (hy - y))) / 14 * (side === 1 ? 1 : 0.5) + side * sag, y];
  const top = hy - 33 + (p.droop ?? 0), sag = p.droop ?? 0;
  const mid = hy - 18 + (p.droop ?? 0) / 2;
  const pts = [P(-7, top, sag), P(-3, top, sag), P(0, top + 3, sag), P(1, mid - 5, sag / 2), P(3, mid - 2, sag / 2), P(8, mid, sag / 2), P(3, mid + 2, sag / 2), P(1, mid + 5, sag / 2), P(0, hy - 6), P(-4, hy - 2), P(-8, hy)];
  const part = c.nextPart();
  tube(c, pts, 3, ["f", "g", "G"], part);
  const [tx, ty] = pts[0]; c.set(tx, ty - 1, "y", part); c.set(tx + 1, ty - 1, "y", part);
  const [nx, ny] = pts[5]; c.set(nx, ny - 1, "y", part);
}

function stamp(c, x, y, down) { // rubber stamp: turned handle over a green tick block
  const part = c.nextPart();
  c.rect(x - 2, y - 9, 5, 4, "t", part); c.rect(x - 2, y - 9, 2, 4, "u", part);
  c.rect(x - 1, y - 5, 3, 4, "s", part);
  c.rect(x - 6, y - 1, 13, 4, "g", part); c.rect(x - 6, y - 1, 13, 1, "G", part);
  c.rect(x - 6, y + 3, 13, 2, down ? "j" : "r", part);
}

function draw(p) {
  const c = new Canvas(W, H), dy = p.dy + p.sink, cx = 48 + p.lean;
  if (p.sink < 26) c.ellipse(48, 90, 33, 4, ["S", "S", "S"], { part: c.nextPart() });
  // wing cases: part when it winds up or is struck, showing the folded teal wings
  for (const s of [-1, 1]) {
    if (p.wings) c.ellipse(cx + s * (22 + p.wings), 60 + dy, 13, 22, ["m", "o", "q"], { angle: s * -0.35, part: c.nextPart() });
    const w = c.ellipse(cx + s * (17 + p.wings), 63 + dy, 17, 24 + p.breathe, SHELL, { angle: s * -(0.1 + p.wings * 0.03), part: c.nextPart() });
    c.decal((keep) => { // lines of set type engraved in the shell
      for (let k = 0; k < 5; k++) for (let x = 0; x < 7 - (k % 2) * 2; x++) {
        const px = Math.round(cx + s * (23 + p.wings + x)), py = 50 + k * 6 + dy;
        if (keep(px, py) && keep(px + s * 2, py)) c.set(px, py, x % 4 === 3 ? "c" : "a", w);
      }
    }, w);
  }
  // back feet planted on the paving
  for (const s of [-1, 1]) {
    const part = c.nextPart(), foot = Math.min(89, 89 + dy);
    tube(c, [[cx + s * 14, 76 + dy], [cx + s * 25, 80 + dy], [cx + s * 23, foot - 2]], 3.4, ["n", "m", "o"], part);
    c.rect(Math.round(cx + s * 23) - 5, foot - 2, 10, 3, "n", part); c.rect(Math.round(cx + s * 23) - 5, foot - 2, 10, 1, "m", part);
    c.set(cx + s * 28, foot, "G", -1); c.set(cx + s * 24, foot, "G", -1);
  }
  // middle legs folded at the hips
  for (const s of [-1, 1]) tube(c, [[cx + s * 15, 66 + dy], [cx + s * 32, 63 + dy], [cx + s * 37, 73 + dy]], 2.6, ["n", "m", "o"], c.nextPart());
  // belly and apron
  c.ellipse(cx, 67 + dy, 20, 19 + p.breathe, INK, { part: c.nextPart() });
  const ap = c.ellipse(cx, 69 + dy, 18, 17, ["s", "t", "u"], { part: c.nextPart() });
  for (let x = -13; x <= 13; x += 4) c.set(cx + x, 83 + dy - Math.round((x * x) / 40), "G", ap); // stitched hem
  // the schema form pinned to the apron: three fields, each a key, a value slot and a check mark
  const fx = cx - 14, fy = 56 + dy, form = c.nextPart();
  c.rect(fx, fy, 28, 24, "p", form); c.rect(fx, fy + 23, 28, 1, "w", form); c.rect(fx + 27, fy, 1, 24, "w", form);
  c.rect(cx - 3, fy - 1, 6, 2, "g", form); c.rect(cx - 3, fy - 1, 6, 1, "G", form); // clip
  p.rows.forEach((state, k) => {
    const y = fy + 3 + k * 7;
    c.rect(fx + 2, y, 5, 4, "b", -1); c.rect(fx + 2, y, 5, 1, "c", -1); // the key
    c.set(fx + 8, y + 1, "a", -1); c.set(fx + 8, y + 3, "a", -1); // colon
    const fill = state === 0 ? "v" : state === 2 ? "Z" : state === 3 ? "G" : "o";
    c.rect(fx + 10, y, 9, 4, fill, -1);
    if (state === 0) c.rect(fx + 10, y + 3, 9, 1, "w", -1);
    else { c.rect(fx + 11, y + 1, [6, 4, 7][k], 1, state === 1 ? "n" : state === 2 ? "z" : "f", -1); }
    if (state === 1) glyph(c, fx + 21, y, TICK, "r");
    if (state === 2) glyph(c, fx + 22, y, CROSS, "z");
    if (state === 3) { c.rect(fx + 22, y + 1, 1, 1, "g", -1); c.rect(fx + 24, y + 1, 1, 1, "g", -1); }
  });
  // collar plate
  const hy = 39 + dy - p.breathe;
  c.ellipse(cx, hy + 10, 21, 8, SHELL, { part: c.nextPart() });
  c.line(cx - 13, hy + 13, cx + 13, hy + 13, "G", -1); c.line(cx - 12, hy + 14, cx + 12, hy + 14, "g", -1);
  // the braces grow from the sides of the head, so they are drawn first
  brace(c, -1, p, hy); brace(c, 1, p, hy);
  // antennae: short, clubbed like quills
  for (const s of [-1, 1]) {
    const part = c.nextPart();
    c.line(cx + s * 11, hy + 1, cx + s * 23, hy + 2 - p.ant, "m", part); c.line(cx + s * 23, hy + 2 - p.ant, cx + s * 29, hy - 3 - p.ant, "m", part);
    c.ellipse(cx + s * 30, hy - 5 - p.ant, 2.5, 3.5, ["m", "o", "q"], { part });
  }
  // head
  c.ellipse(cx, hy + 2, 14, 9, INK, { part: c.nextPart() });
  c.ellipse(cx, hy - 2, 7, 3, SHELL, { part: c.nextPart() }); // brow plate
  for (const s of [-1, 1]) {
    const ex = cx + s * 7, ey = hy + 2;
    if (p.eye === "dead") { c.line(ex - 2, ey - 2, ex + 2, ey + 2, "Z", -1); c.line(ex - 2, ey + 2, ex + 2, ey - 2, "Z", -1); continue; }
    if (p.eye === "blink") { c.rect(ex - 3, ey, 6, 1, "e", -1); continue; }
    c.disc(ex, ey, 3.5, 3.5, "e", -1);
    c.disc(ex, ey + 0.4, 2.4, 2.4, p.eye === "hurt" ? "z" : "G", -1);
    c.rect(ex - 1, ey - 1, 2, 3, "e", -1); c.set(ex - 2, ey - 2, "h", -1);
    c.line(ex - s * 4, ey - 1, ex + s * 2, ey - 4, "n", -1); // stern lid
  }
  c.rect(cx - 3, hy + 7, 6, 1, "n", -1); c.set(cx - 4, hy + 6, "n", -1); c.set(cx + 3, hy + 6, "n", -1);
  // the slot between the braces and the value that fills it
  const sy = hy - 26, sx = cx - 9;
  const block = (y, ramp, ink) => {
    const part = c.nextPart();
    c.rect(sx, y, 18, 11, ramp[1], part); c.rect(sx, y, 18, 2, ramp[2], part); c.rect(sx, y + 9, 18, 2, ramp[0], part);
    c.rect(sx + 3, y + 4, 5, 1, ink, -1); c.rect(sx + 10, y + 4, 5, 1, ink, -1); c.rect(sx + 3, y + 6, 8, 1, ink, -1);
  };
  if (p.value === "empty" || p.value === "falling") for (let k = 0; k < 18; k++) if (k % 4 < 2) {
    c.set(sx + k, sy, "y", -1); c.set(sx + k, sy + 10, "y", -1);
    if (k < 11) { c.set(sx, sy + k, "y", -1); c.set(sx + 17, sy + k, "y", -1); }
  }
  if (p.value === "falling") block(sy - 9, ["w", "v", "p"], "b");
  if (p.value === "in") block(sy, ["w", "v", "p"], "b");
  if (p.value === "glow") block(sy, ["o", "q", "h"], "m");
  if (p.value === "bad") block(sy, ["z", "Z", "p"], "z");
  if (p.value === "good") block(sy, ["r", "j", "J"], "r");
  if (p.value === "drop") block(Math.min(78, hy + 14), ["w", "v", "p"], "b");
  // forearms: the left steadies the form, the right holds the stamp
  tube(c, [[cx - 18, 51 + dy], [cx - 27, 59 + dy], [cx - 15, 68 + dy]], 2.8, ["n", "m", "o"], c.nextPart());
  const arm = { rest: [[33, 58], [34, 47]], up: [[33, 48], [35, 34]], down: [[29, 58], [15, 65]], limp: [[29, 62], [30, 74]] }[p.stamp];
  if (p.stamp !== "down") tube(c, [[cx + 18, 51 + dy], ...arm.map(([x, y]) => [cx + x, y + dy])], 2.8, ["n", "m", "o"], c.nextPart());
  const [hx, hY] = arm[1];
  if (p.stamp === "down") tube(c, [[cx + 18, 51 + dy], [cx + 31, 56 + dy], [cx + 19, 60 + dy]], 2.8, ["n", "m", "o"], c.nextPart());
  if (p.stamp !== "limp") stamp(c, cx + hx, hY + dy, p.stamp === "down");
  if (p.flash) { // the verdict: a large green tick struck across the reply in the slot, with sparks
    const tx = cx - 10, ty = sy + 4;
    for (const [w, ch] of [[3, "k"], [2, "r"], [1, "J"], [0, "h"]]) for (let o = -w; o <= w; o++) {
      c.line(tx, ty + o, tx + 5, ty + 5 + o, ch, -1); c.line(tx + 5, ty + 5 + o, tx + 15, ty - 6 + o, ch, -1);
    }
    for (const [x, y] of [[6, 40], [18, 12], [78, 10], [90, 42]]) { c.set(x, y, "h", -1); for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.set(x + ox, y + oy, "J", -1); }
  }
  c.outline("k", "i", new Set(["y", "h", "e", "S", "J", "q", "Z"]));
  return c.rows();
}
const P = (o) => ({ ...base, ...o });
const anims = {
  idle: [
    P({ value: "empty", rows: [0, 0, 0], gape: 1 }),
    P({ value: "falling", rows: [1, 0, 0], gape: 1, breathe: 1, ant: 1 }),
    P({ value: "glow", rows: [1, 1, 0], breathe: 1, ant: 1 }),
    P({ value: "in", rows: [1, 1, 1], eye: "blink" }),
  ].map(draw),
  attack: [
    P({ value: "empty", rows: [0, 0, 0], gape: 6, dy: 1, stamp: "up", wings: 4 }), // braces open wide
    P({ value: "bad", rows: [1, 2, 1], gape: -2, dy: -1, stamp: "up", wings: 6 }), // snap: one field is invalid
    P({ value: "glow", rows: [1, 3, 1], gape: -1, dy: -1, stamp: "up", wings: 6, ant: 1 }), // only that field is repaired
    P({ value: "good", rows: [1, 1, 1], gape: -2, dy: 2, stamp: "down", wings: 7, flash: 1 }), // stamped valid
    P({ value: "good", rows: [1, 1, 1], stamp: "rest", wings: 2 }),
  ].map(draw),
  hurt: [
    P({ value: "bad", rows: [2, 1, 2], tilt: 3, lean: 2, eye: "hurt", dy: 1, wings: 2 }),
    P({ value: "bad", rows: [2, 2, 2], tilt: 5, lean: 4, eye: "hurt", dy: 2, wings: 3, gape: 2 }),
    P({ value: "bad", rows: [1, 2, 1], tilt: 2, lean: 1, eye: "hurt", dy: 1, wings: 1 }),
  ].map(draw),
  faint: [
    P({ value: "bad", rows: [2, 2, 2], gape: 3, droop: 2, eye: "hurt", sink: 2, stamp: "limp" }),
    P({ value: "drop", rows: [0, 0, 0], gape: 6, droop: 6, eye: "dead", sink: 9, stamp: "limp" }),
    P({ value: "none", rows: [0, 0, 0], gape: 8, droop: 9, eye: "dead", sink: 21, stamp: "limp" }),
    P({ value: "none", rows: [0, 0, 0], gape: 9, droop: 11, eye: "dead", sink: 35, stamp: "limp" }),
  ].map(draw),
};

writeFileSync("game/sprites/creatures/mandibrace.ts", toModule({
  id: "mandibrace", name: "MANDIBRACE", exportName: "MANDIBRACE", w: W, h: H, palette: pal,
  doc: "Mandibrace, the Prompt Plaza guardian. Front view, 96×96. A stag beetle in a printer's apron whose brass mandibles are a pair of curly braces around a template slot. Each idle beat a value drops into the slot and the schema form on its belly gains a tick (strict templates, schema validation). Its attack, Strict Parse, snaps the braces on a reply, finds one invalid field, repairs only that field, then stamps the reply valid (validate, repair, retry). Hurt fields fail in red and the braces are knocked askew; when it faints the value drops out, the form goes blank and the braces sag apart.",
  fps: { idle: 3, attack: 6, hurt: 8, faint: 4 }, anims, generator: "scripts/art/plaza-guardian.mjs",
}));
console.log("wrote mandibrace");
