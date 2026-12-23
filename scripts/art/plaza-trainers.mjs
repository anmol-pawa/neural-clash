// Generates game/sprites/characters/{compositor-vesna,proofer-anselm}{,-portrait}.ts
// Two Prompt Plaza trainers (original designs). Overworld 16x24 with idle, stand and 4-frame walk cycles; portraits 48x48 with idle/talk/smile/think.
//  - Compositor Vesna: sets prompts like type. Every template has named slots, and she will not print a line while a slot is empty. Plum printer's apron over a cream blouse, black hair in a high bun held by a brass pin, round brass spectacles, a brass composing stick. The portrait shows the stick: its slot between two curly braces is empty, and it is filled when she smiles.
//  - Proofer Anselm: proofs every revision of a prompt against the same test sheet before it ships. Green eyeshade under a bald crown, white beard, rust waistcoat, teal sleeves, a rolled proof on the back. The portrait shows two proofs of the same five items: the old revision with two misses and the new one with none.
import { writeFileSync } from "node:fs";
import { Canvas, toModule } from "./raster.mjs";

const base = { k: "#241a2e", w: "#ffffff", i: "#1a1230", r: "#8e90a6", z: "#f2e6d2", t: "#ffd050", y: "#c88a1c", u: "#8a2a2a" };
const vesnaPal = { // Compositor Vesna
  ...base,
  a: "#3e1e4e", b: "#64327a", c: "#8c50a4", d: "#c08ad2", // plum apron ramp
  e: "#7a4a34", f: "#a86c4c", g: "#d09870", h: "#ecc09a", // skin
  l: "#181424", m: "#2a2440", n: "#443c62", o: "#6e6690", // black hair ramp
  p: "#3a3a52", x: "#4a2c2a", s: "#fff6e4", S: "#cdb698", // skirt, boots, blouse
  j: "#2f9c9e", J: "#9ae4d4", // the value that fills the slot
};
const anselmPal = { // Proofer Anselm
  ...base,
  a: "#6e2a1c", b: "#a04428", c: "#cc6a3c", d: "#f0a26e", // rust waistcoat ramp
  e: "#4e2e22", f: "#744632", g: "#9a6448", h: "#be8a68", // skin
  l: "#8e90a6", m: "#b8bccc", n: "#dcdfe8", o: "#ffffff", // white hair and beard ramp
  p: "#34324a", x: "#1c1826", s: "#17707e", S: "#0e4a5c", // trousers, shoes, teal sleeves
  j: "#3ca45a", J: "#8ee49a", R: "#e03a3a", // eyeshade green, tick, miss
};
const STEPS = [
  { l: 0, r: 0, bob: 0, arm: 0 },
  { l: -2, r: 1, bob: -1, arm: 1 },
  { l: 0, r: 0, bob: 0, arm: 0 },
  { l: 1, r: -2, bob: -1, arm: -1 },
];
const SKIN = ["e", "f", "g", "h"], BODY = ["a", "b", "c", "d"], HAIR = ["l", "m", "n", "o"];

function figure(who, dir, step) {
  const vesna = who === "compositor-vesna";
  const c = new Canvas(16, 24);
  const st = STEPS[step];
  const side = dir === "left" || dir === "right";
  const f = dir === "left" ? -1 : 1;
  // Anselm's rolled proof, slung behind the shoulder
  if (side && !vesna) { const bx = dir === "left" ? 11 : 3; c.rect(bx, 8 + st.bob, 2, 9, "z"); c.rect(bx, 12 + st.bob, 2, 1, "R", -1); }
  if (side) {
    for (const o of [st.l, st.r]) { c.rect(7 + o * f, 17, 3, 4, "p"); c.rect(6 + o * f, 21, 4, 2, "x"); }
  } else {
    for (const [x, o] of [[5, st.l], [8, st.r]]) { const up = o < 0 ? -1 : 0; c.rect(x, 17, 3, 4 + up, "p"); c.rect(x, 21 + up, 3, 2, "x"); }
  }
  const ty = 11 + st.bob;
  if (vesna) { // cream blouse, then the long apron with a brace embroidered on the bib
    c.ellipse(8, ty + 3, side ? 4 : 5.2, 3.8, ["S", "s", "s", "s"]);
    if (dir === "up") { c.rect(4, ty + 5, 8, 4, "b"); c.rect(4, ty + 5, 8, 1, "c", -1); c.line(5, ty, 10, ty + 4, "b", -1); c.line(10, ty, 5, ty + 4, "b", -1); c.rect(7, ty + 5, 2, 2, "d", -1); }
    else {
      const ax = side ? (dir === "left" ? 4 : 7) : 5, aw = side ? 5 : 6;
      const p = c.rect(ax, ty + 1, aw, 8, "b"); c.rect(ax, ty + 1, 1, 8, "c", p); c.rect(ax + aw - 1, ty + 2, 1, 7, "a", p); c.rect(ax, ty + 5, aw, 1, "a", p);
      if (!side) { c.set(6, ty + 3, "t", p); c.set(9, ty + 3, "t", p); c.set(7, ty + 2, "t", p); c.set(8, ty + 2, "t", p); c.set(7, ty + 4, "t", p); c.set(8, ty + 4, "t", p); }
    }
  } else { // rust waistcoat over teal sleeves
    c.ellipse(8, ty + 3.5, side ? 4.2 : 5.4, 4.1, BODY);
    if (dir === "down") { c.rect(7, ty, 2, 3, "z", -1); c.rect(7, ty + 3, 1, 4, "a", -1); c.set(8, ty + 4, "t", -1); c.set(8, ty + 6, "t", -1); }
    if (dir === "up") { c.line(3, ty + 6, 11, ty - 1, "z"); c.line(4, ty + 6, 12, ty - 1, "z", -1); c.set(7, ty + 3, "R", -1); c.set(8, ty + 3, "R", -1); }
  }
  const sleeve = "s", cuff = "S";
  const arm = (x, dy) => { c.rect(x, ty + 1 + dy, 2, 4, sleeve); c.rect(x, ty + 4 + dy, 2, 1, cuff, -1); c.rect(x, ty + 5 + dy, 2, 2, "g"); };
  if (side) arm(7 + st.arm * f, 0);
  else { arm(2, st.arm > 0 ? 1 : 0); arm(12, st.arm < 0 ? 1 : 0); }
  if (vesna && dir !== "up") { const sx = side ? 7 + st.arm * f + (f < 0 ? -2 : 1) : 11; c.rect(sx, ty + 6 + (!side && st.arm < 0 ? 1 : 0), 4, 1, "t"); } // composing stick
  const hy = 5 + st.bob;
  c.ellipse(8, hy + 3, 4.6, 4.4, SKIN);
  if (vesna) {
    c.ellipse(8, hy - 2.6, 2.5, 2.2, HAIR); // bun
    if (dir === "up") c.ellipse(8, hy + 2.6, 4.8, 4.2, HAIR);
    else {
      c.ellipse(8, hy + 0.4, 4.9, 2.5, HAIR);
      if (side) c.rect(dir === "left" ? 9 : 4, hy + 1, 3, 5, "m"); else { c.rect(3, hy + 1, 1, 4, "m"); c.rect(12, hy + 1, 1, 4, "m"); }
    }
    c.line(5, hy - 2, 11, hy - 4, "t"); // brass pin
  } else {
    if (dir === "up") { c.ellipse(8, hy + 4.4, 4.7, 3, HAIR); c.rect(3, hy + 1, 10, 1, "p"); }
    else {
      c.ellipse(8, hy + 0.4, 4.2, 2.8, SKIN); // bald crown above the band
      c.rect(3, hy + 1, 10, 1, "p");
      if (side) { c.rect(dir === "left" ? 2 : 9, hy + 2, 5, 1, "j"); c.ellipse(dir === "left" ? 6 : 10, hy + 7, 2.8, 2.4, HAIR); c.rect(dir === "left" ? 9 : 4, hy + 2, 3, 4, "m"); }
      else { c.rect(3, hy + 2, 10, 1, "j"); c.rect(5, hy + 2, 3, 1, "J", -1); c.ellipse(8, hy + 7.2, 4, 2.6, HAIR); }
    }
  }
  if (dir === "down") {
    if (vesna) { for (const x of [5, 9]) { c.rect(x, hy + 3, 2, 2, "t", -1); c.set(x + (x === 5 ? 1 : 0), hy + 4, "i", -1); } c.set(7, hy + 6, "u", -1); c.set(8, hy + 6, "u", -1); }
    else { c.set(6, hy + 4, "i", -1); c.set(9, hy + 4, "i", -1); c.set(7, hy + 6, "u", -1); c.set(8, hy + 6, "u", -1); }
  } else if (side) {
    const ex = dir === "left" ? 5 : 10;
    if (vesna) c.rect(ex - (f < 0 ? 0 : 1), hy + 3, 2, 2, "t", -1);
    c.set(ex, hy + 4, "i", -1);
  }
  c.outline("k", null);
  return c.rows();
}

const shiftUp = (rows) => rows.map((r, y) => (y < 19 ? rows[y + 1] : r));
function charAnims(who) {
  const anims = {};
  for (const dir of ["down", "up", "left", "right"]) {
    anims[`walk-${dir}`] = [0, 1, 2, 3].map((s) => figure(who, dir, s));
    anims[`stand-${dir}`] = [figure(who, dir, 0), shiftUp(figure(who, dir, 0))];
  }
  anims.idle = anims["stand-down"];
  return anims;
}

const glyph = (c, x, y, rows, ch) => rows.forEach((row, j) => [...row].forEach((p, i) => { if (p === "#") c.set(x + i, y + j, ch, -1); }));
const LBRACE = ["..##", ".#..", ".#..", "#...", ".#..", ".#..", "..##"], RBRACE = LBRACE.map((r) => [...r].reverse().join(""));

function portrait(who, mood) {
  const vesna = who === "compositor-vesna";
  const c = new Canvas(48, 48);
  if (vesna) c.ellipse(24, 7, 8, 6.5, HAIR); // bun behind the crown
  c.ellipse(24, 52, 22, 13, vesna ? ["S", "s", "s", "s"] : ["S", "S", "s", "s"]);
  if (vesna) { // apron bib and straps
    const p = c.rect(14, 41, 20, 7, "b"); c.rect(14, 41, 20, 1, "d", p); c.rect(32, 42, 2, 6, "a", p);
    c.rect(13, 38, 3, 4, "c"); c.rect(32, 38, 3, 4, "b");
  } else { // waistcoat over a teal shirt
    c.ellipse(24, 53, 15, 14, BODY);
    c.rect(20, 38, 8, 4, "z");
  }
  c.rect(20, 33, 8, 6, "f");
  c.ellipse(24, 23, 13, 14.5, SKIN);
  c.ellipse(11, 25, 2.4, 3.4, SKIN);
  c.ellipse(37, 25, 2.4, 3.4, SKIN);
  if (vesna) {
    c.ellipse(24, 12, 14, 7, HAIR); c.ellipse(12, 19, 3, 8, HAIR); c.ellipse(36, 19, 3, 8, HAIR);
    c.ellipse(24, 18.5, 9, 3.4, ["g", "g", "h", "h"]); // parted hairline
    c.line(14, 9, 35, 2, "y"); c.line(14, 8, 35, 1, "t"); c.disc(35.5, 2.5, 2, 2, "t");
  } else {
    c.ellipse(24, 12, 12.5, 8.5, SKIN); c.line(22, 3, 19, 1, "n"); c.line(25, 3, 26, 1, "n"); /* bald crown, two wisps */ c.ellipse(10.5, 12, 2.6, 5, HAIR); c.ellipse(37.5, 12, 2.6, 5, HAIR); c.ellipse(11.5, 21, 2.6, 6, HAIR); c.ellipse(36.5, 21, 2.6, 6, HAIR);
    c.rect(10, 12, 28, 2, "p"); // band
    const v = c.rect(9, 14, 30, 3, "j"); c.rect(11, 17, 26, 1, "j", v); c.rect(12, 14, 13, 1, "J", v); // eyeshade
    c.ellipse(24, 36, 11, 7, HAIR); c.ellipse(15, 31, 3.5, 5, HAIR); c.ellipse(33, 31, 3.5, 5, HAIR); // beard
    c.ellipse(20.5, 31, 4, 1.8, ["m", "n", "o", "o"]); c.ellipse(27.5, 31, 4, 1.8, ["m", "n", "o", "o"]); // moustache
  }
  const ey = 24;
  for (const ex of [18, 30]) {
    if (mood === "blink") c.line(ex - 3, ey + 1, ex + 3, ey + 1, "k");
    else {
      c.ellipse(ex, ey, 3.6, 3, ["w", "w", "w", "w"]);
      c.disc(ex + (mood === "think" ? 1 : 0), ey + 0.5, 1.9, 2.1, "i");
      c.set(ex - 1, ey - 1, "w", -1);
    }
    if (vesna) for (let a = 0; a < 40; a++) c.set(ex - 0.5 + Math.cos((a * Math.PI) / 20) * 5, ey + Math.sin((a * Math.PI) / 20) * 4.6, a > 20 && a < 34 ? "t" : "y", -1); // spectacles
  }
  if (vesna) c.rect(23, 23, 2, 1, "t", -1);
  const lift = mood === "think" ? 1 : 0, bc = vesna ? "m" : "n", by = vesna ? 18 : 20;
  c.line(15, by - lift, 21, by, bc); c.line(27, by, 33, by - lift, bc);
  c.line(24, 26, 23, 29, "e");
  const my = vesna ? 33 : 34;
  if (mood === "talk") { c.ellipse(24, my, 3.2, 2, ["u", "u", "u", "u"]); c.rect(22, my - 1, 4, 1, "w", -1); }
  else { c.line(21, my, 27, my, "u"); if (mood === "smile") { c.set(20, my - 1, "u", -1); c.set(28, my - 1, "u", -1); } }
  if (vesna) { // composing stick: { slot }, filled only once a value has been set
    const p = c.rect(25, 37, 22, 10, "p"); c.rect(25, 46, 22, 1, "y", p); c.rect(25, 37, 22, 1, "t", p); c.rect(46, 37, 1, 10, "y", p);
    glyph(c, 27, 38, LBRACE, "t"); glyph(c, 41, 38, RBRACE, "t");
    if (mood === "smile" || mood === "talk") { c.rect(32, 39, 8, 5, "j", -1); c.rect(32, 39, 8, 1, "J", -1); c.rect(33, 41, 6, 1, "w", -1); }
    else for (let x = 32; x < 40; x += 2) c.set(x, 44, "r", -1); // empty slot
    c.ellipse(26, 45, 3, 2.6, SKIN); // thumb
  } else { // two proofs of the same five items: old revision (two misses), new revision (none)
    for (const [x, y, misses] of [[1, 30, [1, 3]], [36, 30, []]]) {
      const p = c.rect(x, y, 11, 17, "z"); c.rect(x + 1, y + 1, 6, 1, "p", p);
      for (let n = 0; n < 5; n++) { const bad = misses.includes(n), yy = y + 4 + n * 2.5; c.rect(x + 1, Math.round(yy), 5, 1, "r", p); c.rect(x + 8, Math.round(yy), 2, 1, bad ? "R" : "j", p); }
    }
  }
  c.outline("k", null);
  return c.rows();
}

const portraitAnims = (who) => ({
  idle: [portrait(who, "neutral"), portrait(who, "neutral"), portrait(who, "blink"), portrait(who, "neutral")],
  talk: [portrait(who, "neutral"), portrait(who, "talk")],
  smile: [portrait(who, "smile"), portrait(who, "smile")],
  think: [portrait(who, "think"), portrait(who, "think")],
});

const out = "game/sprites/characters/";
const generator = "scripts/art/plaza-trainers.mjs";
const ow = { idle: 2, "stand-down": 2, "stand-up": 2, "stand-left": 2, "stand-right": 2, "walk-down": 8, "walk-up": 8, "walk-left": 8, "walk-right": 8 };
const defs = [
  ["compositor-vesna", "COMPOSITOR VESNA", vesnaPal, "COMPOSITOR_VESNA", "Compositor Vesna, a Prompt Plaza trainer, overworld, 16×24: black hair in a high bun with a brass pin, round brass spectacles, a plum printer's apron over a cream blouse, a brass composing stick. No line is printed while a template slot is empty (strict prompt templates)."],
  ["proofer-anselm", "PROOFER ANSELM", anselmPal, "PROOFER_ANSELM", "Proofer Anselm, a Prompt Plaza trainer, overworld, 16×24: green eyeshade, white beard, rust waistcoat over teal sleeves, a rolled proof on the back. Every prompt revision is checked on the same test sheet before it ships (prompt regression testing)."],
];
for (const [id, name, palette, exportName, doc] of defs) {
  writeFileSync(out + `${id}.ts`, toModule({ id, name, doc, exportName, w: 16, h: 24, palette, fps: ow, anims: charAnims(id), generator }));
  writeFileSync(out + `${id}-portrait.ts`, toModule({ id: `${id}-portrait`, name, doc: doc.replace("overworld, 16×24", "dialogue portrait, 48×48"), exportName: `${exportName}_PORTRAIT`, w: 48, h: 48, palette, fps: { idle: 3, talk: 6, smile: 2, think: 2 }, anims: portraitAnims(id), generator }));
}
console.log("wrote prompt plaza trainers");
