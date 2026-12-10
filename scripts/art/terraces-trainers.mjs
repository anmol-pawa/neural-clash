// Generates game/sprites/characters/{grafter-ines,ranker-tobin}{,-portrait}.ts
// Two Tuning Terraces trainers (original designs). Overworld 16x24 with idle, stand and 4-frame walk cycles; portraits 48x48 with idle/talk/smile/think.
//  - Grafter Ines: grafts small adapters onto old stock instead of replanting the orchard (LoRA). Wide straw hat, jade work apron over a cream shirt, a roll of grafting tape on the back.
//  - Ranker Tobin: labels pairs of answers, chosen vs rejected (preference data). Plum flat cap with a gold band, mustard waistcoat, round spectacles, a clipboard of A/B cards on the back.
import { writeFileSync } from "node:fs";
import { Canvas, toModule } from "./raster.mjs";

const base = { k: "#141a2c", w: "#ffffff", i: "#1a1236", q: "#e8e2d0", r: "#9aa0b8" };
const inesPal = { // Grafter Ines
  ...base,
  a: "#145a40", b: "#1e7a5a", c: "#3cc48c", d: "#a6f4c8", // jade apron ramp
  e: "#4a2a1c", f: "#6e4230", g: "#9a6448", h: "#c48e6a", // skin
  l: "#8a6a24", m: "#b8963a", n: "#e0c46a", o: "#fff0a8", // straw hat ramp
  p: "#5a4a3a", s: "#efe6d2", t: "#7a5a3a", u: "#8a2a2a", v: "#1c1410", // trousers, shirt, gloves, mouth, hair
  x: "#2a1c14", y: "#c8382e", z: "#efe6d2", // boots, tape spool rim (maple red), tape
};
const tobinPal = { // Ranker Tobin
  ...base,
  a: "#3a1a4a", b: "#5c3a6a", c: "#8a5a9a", d: "#c49ad4", // plum cap ramp
  e: "#7a4a32", f: "#a06a4a", g: "#cc9670", h: "#f0c49c", // skin
  l: "#6a4a10", m: "#9a7418", n: "#ccaa3a", o: "#f0d880", // mustard waistcoat ramp
  p: "#2c3040", s: "#cad4e2", t: "#ffcc3a", u: "#8a2a2a", v: "#3a2414", // trousers, spectacle glass, gold band, mouth, hair
  x: "#1c1c22", y: "#efe6d2", z: "#6e4228", // boots, shirt / card, clipboard
};
const SKIP = new Set();
const STEPS = [
  { l: 0, r: 0, bob: 0, arm: 0 },
  { l: -2, r: 1, bob: -1, arm: 1 },
  { l: 0, r: 0, bob: 0, arm: 0 },
  { l: 1, r: -2, bob: -1, arm: -1 },
];

function figure(who, dir, step) {
  const tobin = who === "ranker-tobin";
  const c = new Canvas(16, 24);
  const st = STEPS[step];
  const skin = ["e", "f", "g", "h"];
  const body = tobin ? ["l", "m", "n", "o"] : ["a", "b", "c", "d"];
  const hat = tobin ? ["a", "b", "c", "d"] : ["l", "m", "n", "o"];
  const side = dir === "left" || dir === "right";
  const legTop = 17;
  // gear behind the body when seen from the side: Ines's tape spool, Tobin's clipboard
  if (side) {
    const bx = dir === "left" ? 9 : 2;
    if (tobin) { c.rect(bx, 9 + st.bob, 5, 7, "z"); c.rect(bx + 1, 10 + st.bob, 3, 2, "y", -1); c.rect(bx + 1, 13 + st.bob, 3, 2, "y", -1); }
    else { c.ellipse(bx + 2.5, 12 + st.bob, 3, 3, ["y", "y", "y", "y"]); c.ellipse(bx + 2.5, 12 + st.bob, 1.6, 1.6, ["z", "z", "z", "z"], { part: -1 }); }
  }
  if (side) {
    const f = dir === "left" ? -1 : 1;
    c.rect(7 + st.l * f, legTop, 3, 4, "p");
    c.rect(6 + st.l * f, 21, 4, 2, "x");
    c.rect(7 + st.r * f, legTop, 3, 4, "p");
    c.rect(6 + st.r * f, 21, 4, 2, "x");
  } else {
    c.rect(5, legTop, 3, 4 + (st.l < 0 ? -1 : 0), "p");
    c.rect(5, 21 + (st.l < 0 ? -1 : 0), 3, 2, "x");
    c.rect(8, legTop, 3, 4 + (st.r < 0 ? -1 : 0), "p");
    c.rect(8, 21 + (st.r < 0 ? -1 : 0), 3, 2, "x");
  }
  const ty = 11 + st.bob;
  const tlen = 7;
  if (!tobin) { // cream shirt under a jade apron with a pocket of scions
    c.ellipse(8, ty + tlen / 2, side ? 4.2 : 5.4, tlen / 2 + 0.6, ["s", "s", "s", "s"]);
    if (dir !== "up") { c.rect(side ? 6 : 5, ty + 1, side ? 4 : 6, tlen, body[1]); c.rect(side ? 6 : 5, ty + 1, side ? 4 : 6, 1, body[2]); c.rect(side ? 7 : 7, ty + 4, 2, 2, body[0]); }
  } else { // mustard waistcoat over a cream shirt
    c.ellipse(8, ty + tlen / 2, side ? 4.2 : 5.4, tlen / 2 + 0.6, body);
    if (dir === "down") { c.rect(7, ty, 2, tlen - 1, "y"); c.set(8, ty + 2, "t", -1); c.set(8, ty + 4, "t", -1); }
  }
  if (!tobin && dir === "up") { c.ellipse(8, ty + 3, 3, 3, ["y", "y", "y", "y"]); c.ellipse(8, ty + 3, 1.6, 1.6, ["z", "z", "z", "z"], { part: -1 }); c.rect(5, ty + 1, 6, 1, body[1], -1); } // apron ties + spool
  if (tobin && dir === "up") { c.rect(5, ty, 6, 7, "z"); c.rect(6, ty + 1, 4, 2, "y", -1); c.rect(6, ty + 4, 4, 2, "y", -1); c.set(7, ty + 1, "t", -1); }
  const armY = ty + 1;
  const hand = skin[2];
  const sleeve = tobin ? "y" : "s";
  if (side) {
    const f = dir === "left" ? -1 : 1;
    c.rect(7 + st.arm * f, armY, 2, 5, sleeve);
    c.rect(7 + st.arm * f, armY + 4, 2, 2, tobin ? hand : "t");
  } else {
    c.rect(2, armY + (st.arm > 0 ? 1 : 0), 2, 5, sleeve);
    c.rect(2, armY + 4 + (st.arm > 0 ? 1 : 0), 2, 2, tobin ? hand : "t");
    c.rect(12, armY + (st.arm < 0 ? 1 : 0), 2, 5, sleeve);
    c.rect(12, armY + 4 + (st.arm < 0 ? 1 : 0), 2, 2, tobin ? hand : "t");
  }
  const hy = 5 + st.bob;
  c.ellipse(8, hy + 3, 4.6, 4.4, skin);
  if (dir === "up") c.ellipse(8, hy + 3.4, 4.6, 3.6, ["v", "v", "v", "v"]);
  if (tobin) { // plum flat cap with a gold band and a short peak
    c.ellipse(8, hy, 5, 2.8, hat);
    c.rect(3, hy + 1, 10, 1, "t");
    if (dir === "down") c.rect(4, hy + 2, 8, 1, hat[0]);
    else if (side) c.rect(dir === "left" ? 1 : 11, hy + 1, 4, 1, hat[1]);
    if (dir === "down") { c.rect(5, hy + 4, 2, 1, "s"); c.rect(9, hy + 4, 2, 1, "s"); c.set(7, hy + 4, "k", -1); c.set(8, hy + 4, "k", -1); } // spectacles
  } else { // wide straw hat
    c.ellipse(8, hy + 0.5, 4, 2.6, hat);
    c.rect(1, hy + 2, 14, 1, hat[2]); c.rect(1, hy + 2, 14, 1, hat[2]); c.set(1, hy + 2, hat[1], -1); c.set(14, hy + 2, hat[1], -1);
    c.rect(4, hy + 1, 8, 1, "y"); // maple-red hat band
  }
  if (dir === "down") {
    if (!tobin) { c.set(6, hy + 4, "i", c.nextPart()); c.set(9, hy + 4, "i", c.nextPart()); }
    c.set(7, hy + 6, "u", c.nextPart()); c.set(8, hy + 6, "u", c.nextPart());
  } else if (side) {
    const ex = dir === "left" ? 5 : 10;
    c.set(dir === "left" ? ex : ex + 1, hy + 4, "i", c.nextPart());
  }
  c.outline("k", null, SKIP);
  return c.rows();
}

function shiftUp(rows) {
  return rows.map((r, y) => (y < 19 ? rows[y + 1] : r));
}

function charAnims(who) {
  const anims = {};
  for (const dir of ["down", "up", "left", "right"]) {
    anims[`walk-${dir}`] = [0, 1, 2, 3].map((s) => figure(who, dir, s));
    anims[`stand-${dir}`] = [figure(who, dir, 0), shiftUp(figure(who, dir, 0))];
  }
  anims.idle = anims["stand-down"];
  return anims;
}

function portrait(who, mood) {
  const tobin = who === "ranker-tobin";
  const c = new Canvas(48, 48);
  const skin = ["e", "f", "g", "h"];
  const body = tobin ? ["l", "m", "n", "o"] : ["a", "b", "c", "d"];
  const hat = tobin ? ["a", "b", "c", "d"] : ["l", "m", "n", "o"];
  if (tobin) { // two answer cards held up: A chosen (gold tick), B rejected (plum cross)
    c.rect(33, 27, 11, 14, "y"); c.rect(35, 29, 7, 1, "r", -1); c.rect(35, 31, 5, 1, "r", -1);
    c.line(36, 36, 38, 38, "t", -1); c.line(38, 38, 42, 33, "t", -1); c.line(37, 36, 38, 37, "t", -1);
    c.rect(1, 30, 10, 13, "y"); c.rect(3, 32, 6, 1, "r", -1); c.rect(3, 34, 4, 1, "r", -1);
    c.line(3, 37, 7, 41, "b", -1); c.line(7, 37, 3, 41, "b", -1);
  } else { // a grafted twig: old brown stock with a jade scion bound by red tape
    c.rect(38, 26, 3, 20, "t"); c.rect(38, 26, 1, 20, "g", -1);
    c.rect(38, 16, 3, 10, "b"); c.rect(38, 16, 1, 10, "c", -1);
    c.ellipse(43, 17, 3, 2, ["a", "b", "c", "d"], { angle: -0.5 }); c.ellipse(35, 20, 3, 2, ["a", "b", "c", "d"], { angle: 0.5 });
    c.rect(37, 24, 5, 3, "y");
  }
  c.ellipse(24, 52, 22, 13, tobin ? body : ["s", "s", "s", "s"]);
  if (!tobin) {
    c.rect(14, 40, 20, 8, body[1]); c.rect(14, 40, 20, 2, body[2]); c.rect(21, 43, 6, 4, body[0]); // apron bib + pocket
    c.rect(14, 38, 2, 3, body[1]); c.rect(32, 38, 2, 3, body[1]); // straps
  } else {
    c.rect(20, 38, 8, 10, "y"); c.line(20, 38, 24, 46, body[0]); c.line(28, 38, 24, 46, body[0]); // shirt V between lapels
    c.set(24, 42, "t", -1); c.set(24, 45, "t", -1);
  }
  c.rect(20, 33, 8, 5, skin[1]);
  c.ellipse(24, 23, 13, 14.5, skin);
  c.ellipse(11, 25, 2.4, 3.4, skin);
  c.ellipse(37, 25, 2.4, 3.4, skin);
  if (tobin) {
    c.rect(11, 14, 26, 3, "v"); // hair
    c.ellipse(24, 9, 15, 7, hat); // cap crown
    c.rect(9, 12, 30, 3, "t"); // gold band
    c.rect(9, 15, 22, 2, hat[0]); // peak
  } else {
    c.rect(11, 14, 26, 4, "v"); // dark fringe
    c.ellipse(24, 8, 11, 7, hat); // crown
    c.ellipse(24, 14, 23, 3.4, hat); // wide brim
    c.rect(13, 10, 22, 2, "y"); // red band
  }
  const blink = mood === "blink";
  const ey = 24;
  for (const ex of [18, 30]) {
    if (blink) c.line(ex - 3, ey + 1, ex + 3, ey + 1, "k");
    else {
      c.ellipse(ex, ey, 3.6, 3.2, ["w", "w", "w", "w"]);
      c.disc(ex + (mood === "think" ? 1 : 0), ey + 0.5, 1.9, 2.1, "i");
      c.set(ex - 0.5, ey - 1, "w", c.nextPart());
    }
  }
  if (tobin) { // round spectacles
    for (const ex of [18, 30]) { c.ellipse(ex, ey, 5, 4.6, ["k", "k", "k", "k"], { part: -1, clip: (x, y) => (x + 0.5 - ex) ** 2 / 16 + (y + 0.5 - ey) ** 2 / 13 > 1 }); }
    c.rect(23, ey - 1, 2, 1, "k", -1);
  } else { c.disc(14, 29, 2, 1.4, "g", -1); c.disc(34, 29, 2, 1.4, "g", -1); c.set(15, 28, "e", -1); c.set(33, 29, "e", -1); } // sun-warmed cheeks, freckles
  const bl = mood === "think" ? [-1, 1] : [0, 0];
  c.line(14, 19 + bl[0], 21, 19 - bl[1], "v");
  c.line(27, 19 - bl[1], 34, 19 + bl[0], "v");
  c.line(24, 27, 23, 30, skin[0]);
  if (mood === "talk") {
    c.ellipse(24, 34, 3.2, 2.2, ["u", "u", "u", "u"]);
    c.rect(22, 33, 5, 1, "w");
  } else {
    c.line(21, 34, 27, 34, "u");
    if (mood === "smile") { c.set(20, 33, "u", c.nextPart()); c.set(28, 33, "u", c.nextPart()); }
  }
  c.outline("k", null, SKIP);
  return c.rows();
}

const portraitAnims = (who) => ({
  idle: [portrait(who, "neutral"), portrait(who, "neutral"), portrait(who, "blink"), portrait(who, "neutral")],
  talk: [portrait(who, "neutral"), portrait(who, "talk")],
  smile: [portrait(who, "smile"), portrait(who, "smile")],
  think: [portrait(who, "think"), portrait(who, "think")],
});

const out = "game/sprites/characters/";
const ow = { idle: 2, "stand-down": 2, "stand-up": 2, "stand-left": 2, "stand-right": 2, "walk-down": 8, "walk-up": 8, "walk-left": 8, "walk-right": 8 };
const defs = [
  ["grafter-ines", "GRAFTER INES", inesPal, "GRAFTER_INES", "Grafter Ines, a Tuning Terraces trainer, overworld, 16×24: wide straw hat with a red band, jade work apron over a cream shirt, a spool of grafting tape on the back. She adds small adapters to old stock instead of replanting."],
  ["ranker-tobin", "RANKER TOBIN", tobinPal, "RANKER_TOBIN", "Ranker Tobin, a Tuning Terraces trainer, overworld, 16×24: plum flat cap with a gold band, mustard waistcoat, round spectacles, a clipboard of A/B answer cards. He labels which of two answers is better."],
];
for (const [id, name, pal, ex, doc] of defs) {
  writeFileSync(out + `${id}.ts`, toModule({ id, name, doc, exportName: ex, w: 16, h: 24, palette: pal, fps: ow, anims: charAnims(id), generator: "scripts/art/terraces-trainers.mjs" }));
  writeFileSync(
    out + `${id}-portrait.ts`,
    toModule({ id: `${id}-portrait`, name, doc: doc.replace("overworld, 16×24", "dialogue portrait, 48×48"), exportName: `${ex}_PORTRAIT`, w: 48, h: 48, palette: pal, fps: { idle: 3, talk: 6, smile: 2, think: 2 }, anims: portraitAnims(id), generator: "scripts/art/terraces-trainers.mjs" }),
  );
}
console.log("wrote tuning terraces trainers");
