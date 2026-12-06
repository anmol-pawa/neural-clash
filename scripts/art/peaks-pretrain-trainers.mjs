// Generates game/sprites/characters/{quarrier-tamsin,guide-corrie}{,-portrait}.ts
// Two Pretrain Peaks trainers (original designs). Overworld 16x24 with idle, stand and 4-frame walk cycles; portraits 48x48 with idle/talk/smile/think.
//  - Quarrier Tamsin: quarries and sieves the corpus. Yellow hard hat with a headlamp, hi-vis orange vest with reflective bands over slate overalls, a dedup sieve slung on the back.
//  - Guide Corrie: leads the long climb (the compute budget). Rose wool beanie with a pompom and glacier goggles, teal anorak, a coil of rope over one shoulder.
import { writeFileSync } from "node:fs";
import { Canvas, toModule } from "./raster.mjs";

const base = { k: "#141a2c", w: "#ffffff", i: "#1a1236", q: "#e8e2d0", r: "#9aa0b8" };
const tamsinPal = {
  ...base,
  a: "#8a3410", b: "#c45a18", c: "#ee8424", d: "#ffb45a", // hi-vis vest ramp
  e: "#5a3424", f: "#844e34", g: "#b07450", h: "#dca07a", // skin
  l: "#8a6a10", m: "#c49a18", n: "#eec83a", o: "#fff08a", // hard hat ramp
  p: "#3a4258", s: "#eef2c8", t: "#3a2e2a", u: "#9a3a3a", v: "#2a1a14", // overalls, reflective band, gloves, mouth, hair
  x: "#241c18", y: "#94643a", z: "#9aa0b8", // boots, sieve rim, sieve mesh
};
const corriePal = {
  ...base,
  a: "#6a1e44", b: "#a83a6a", c: "#e06a98", d: "#ffb6d0", // rose wool beanie
  e: "#6a4030", f: "#946048", g: "#c08a68", h: "#ecb894", // skin
  l: "#0e3c38", m: "#1a6a60", n: "#2e9a8a", o: "#6ad4c0", // teal anorak
  p: "#2a2a34", s: "#ffd04a", t: "#c4a070", u: "#9a3a3a", v: "#6a3a1a", // trousers, goggle lens, rope, mouth, hair
  x: "#1c1c22", y: "#e2dccc", z: "#7a5a30", // boots, beanie cuff, rope shadow
};
const SKIP = new Set();
const STEPS = [
  { l: 0, r: 0, bob: 0, arm: 0 },
  { l: -2, r: 1, bob: -1, arm: 1 },
  { l: 0, r: 0, bob: 0, arm: 0 },
  { l: 1, r: -2, bob: -1, arm: -1 },
];

function figure(who, dir, step) {
  const corrie = who === "guide-corrie";
  const c = new Canvas(16, 24);
  const st = STEPS[step];
  const skin = ["e", "f", "g", "h"];
  const body = corrie ? ["l", "m", "n", "o"] : ["a", "b", "c", "d"];
  const hat = corrie ? ["a", "b", "c", "d"] : ["l", "m", "n", "o"];
  const side = dir === "left" || dir === "right";
  const legTop = 17;
  // gear behind the body when seen from the side: Tamsin's sieve, Corrie's rope coil
  if (side) {
    const bx = dir === "left" ? 9 : 2;
    if (corrie) { c.ellipse(bx + 2.5, 12 + st.bob, 3, 3, ["z", "t", "t", "t"]); c.set(bx + 2, 12 + st.bob, "z", -1); }
    else { c.ellipse(bx + 2.5, 11 + st.bob, 3.2, 3.6, ["y", "y", "y", "y"]); c.ellipse(bx + 2.5, 11 + st.bob, 2, 2.4, ["z", "z", "z", "z"], { part: -1 }); }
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
  if (!corrie) { // slate overalls under the vest
    c.ellipse(8, ty + tlen / 2, side ? 4.2 : 5.4, tlen / 2 + 0.6, ["p", "p", "p", "p"]);
    c.rect(side ? 6 : 5, ty, side ? 4 : 6, tlen, body[2]);
    c.rect(side ? 6 : 5, ty, 1, tlen, body[1]);
    c.rect(side ? 6 : 5, ty + 3, side ? 4 : 6, 1, "s"); // reflective band
  } else {
    c.ellipse(8, ty + tlen / 2, side ? 4.2 : 5.4, tlen / 2 + 0.6, body);
    c.rect(side ? 4 : 3, ty + tlen - 1, side ? 8 : 10, 1, body[0]); // drawcord hem
    if (dir === "down") { c.line(8, ty + 1, 8, ty + tlen - 1, body[0]); c.set(9, ty + 2, "o", c.nextPart()); }
    if (dir !== "up") { c.line(3, ty, 11, ty + 6, "t"); c.line(4, ty, 12, ty + 6, "z"); } // rope coil across the chest
  }
  if (!corrie && dir === "up") { // sieve slung on the back
    c.ellipse(8, ty + 3, 4.4, 4, ["y", "y", "y", "y"]); c.ellipse(8, ty + 3, 3, 2.6, ["z", "z", "z", "z"], { part: -1 });
    for (const [x, y] of [[7, ty + 2], [9, ty + 3], [7, ty + 4]]) c.set(x, y, "r", -1);
  }
  if (corrie && dir === "up") { c.ellipse(8, ty + 3, 3.6, 3.2, ["z", "t", "t", "t"]); c.ellipse(8, ty + 3, 1.6, 1.4, ["z", "z", "z", "z"], { part: -1 }); }
  const armY = ty + 1;
  const glove = corrie ? skin[2] : "t";
  const sleeve = corrie ? body[1] : "p";
  if (side) {
    const f = dir === "left" ? -1 : 1;
    c.rect(7 + st.arm * f, armY, 2, 5, sleeve);
    c.rect(7 + st.arm * f, armY + 4, 2, 2, glove);
  } else {
    c.rect(2, armY + (st.arm > 0 ? 1 : 0), 2, 5, sleeve);
    c.rect(2, armY + 4 + (st.arm > 0 ? 1 : 0), 2, 2, glove);
    c.rect(12, armY + (st.arm < 0 ? 1 : 0), 2, 5, sleeve);
    c.rect(12, armY + 4 + (st.arm < 0 ? 1 : 0), 2, 2, glove);
  }
  const hy = 5 + st.bob;
  c.ellipse(8, hy + 3, 4.6, 4.4, skin);
  if (dir === "up") c.ellipse(8, hy + 3.4, 4.6, 3.6, ["v", "v", "v", "v"]);
  if (corrie) {
    // rose beanie with a cream cuff, a pompom and goggles pushed up on the band
    c.ellipse(8, hy, 5, 3.4, hat);
    c.rect(3, hy + 1, 10, 2, "y");
    c.disc(8, hy - 3.5, 1.6, 1.4, "d");
    if (dir !== "up") { c.rect(side ? (dir === "left" ? 3 : 8) : 4, hy + 1, side ? 5 : 8, 1, "k"); c.rect(side ? (dir === "left" ? 4 : 9) : 5, hy + 1, 2, 1, "s"); if (!side) c.rect(9, hy + 1, 2, 1, "s"); }
  } else {
    // hard hat with a brim and a headlamp
    c.ellipse(8, hy - 0.2, 5, 3.2, hat);
    c.rect(2, hy + 1.5, 12, 1, hat[1]);
    if (dir !== "up") { const lx = side ? (dir === "left" ? 4 : 10) : 7; c.rect(lx, hy - 1, 2, 2, "w"); c.set(lx, hy - 1, "o", -1); }
  }
  if (dir === "down") {
    c.set(6, hy + 4, "i", c.nextPart()); c.set(9, hy + 4, "i", c.nextPart());
    c.set(7, hy + 6, "u", c.nextPart()); c.set(8, hy + 6, "u", c.nextPart());
    if (!corrie) c.rect(5, hy + 3, 6, 1, "v"); // a smudge of quarry dust on the brow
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
  const corrie = who === "guide-corrie";
  const c = new Canvas(48, 48);
  const skin = ["e", "f", "g", "h"];
  const body = corrie ? ["l", "m", "n", "o"] : ["a", "b", "c", "d"];
  const hat = corrie ? ["a", "b", "c", "d"] : ["l", "m", "n", "o"];
  if (!corrie) { // the sieve over the shoulder: timber rim, mesh, two flagged duplicates
    c.ellipse(39, 36, 9, 10, ["y", "y", "y", "y"]);
    c.ellipse(39, 36, 6.5, 7.5, ["z", "z", "z", "z"], { part: -1 });
    for (let y = 30; y < 43; y += 3) c.line(32, y, 46, y, "p", -1); for (let x = 33; x < 46; x += 3) c.line(x, 27, x, 45, "p", -1); c.ellipse(39, 36, 9, 10, ["y", "y", "y", "y"], { part: -1, clip: (x, y) => (x - 39) ** 2 / 42 + (y - 36) ** 2 / 56 > 1 });
    c.rect(37, 33, 2, 2, "c", -1); c.rect(41, 38, 2, 2, "c", -1);
  }
  c.ellipse(24, 52, 22, 13, corrie ? body : ["p", "p", "p", "p"]);
  if (!corrie) {
    c.rect(10, 40, 9, 8, body[2]); c.rect(29, 40, 9, 8, body[2]); c.rect(10, 40, 2, 8, body[1]); c.rect(36, 40, 2, 8, body[1]); // vest panels
    c.rect(10, 44, 9, 2, "s"); c.rect(29, 44, 9, 2, "s"); // reflective bands
  } else {
    c.line(24, 40, 24, 48, "l");
    for (let k = 0; k < 3; k++) { c.line(8 + k, 38, 36 + k, 48, k === 1 ? "z" : "t"); } // rope across the chest
    c.rect(21, 37, 6, 3, body[3]); // collar
  }
  c.rect(20, 33, 8, 5, skin[1]);
  c.ellipse(24, 23, 13, 14.5, skin);
  c.ellipse(11, 25, 2.4, 3.4, skin);
  c.ellipse(37, 25, 2.4, 3.4, skin);
  if (corrie) {
    c.rect(11, 14, 26, 3, "v"); // fringe
    c.ellipse(24, 8, 15, 9, hat); // beanie
    for (let x = 12; x < 37; x += 3) c.line(x, 3, x, 13, "b", -1); // knit ribs
    c.rect(9, 11, 30, 5, "y"); // cuff
    c.disc(24, -1, 4, 3, "d"); // pompom
    // glacier goggles on the cuff
    c.rect(11, 12, 26, 2, "k", -1);
    c.ellipse(18, 12.5, 4, 2.6, ["k", "s", "s", "s"], { part: -1 });
    c.ellipse(30, 12.5, 4, 2.6, ["k", "s", "s", "s"], { part: -1 });
  } else {
    c.rect(11, 15, 26, 2, "v"); // hair under the hat
    c.ellipse(24, 10, 15, 9, hat); // hard hat dome
    c.rect(6, 15, 36, 3, hat[1]); c.rect(6, 15, 36, 1, hat[3]); // brim
    c.rect(23, 3, 2, 12, hat[3]); // ridge
    c.rect(20, 7, 8, 5, "k"); c.rect(21, 8, 6, 3, "w"); c.rect(22, 9, 2, 1, "o"); // headlamp
    c.rect(28, 21, 4, 1, "v", -1); c.set(16, 31, "v", -1); c.set(17, 30, "v", -1); // dust smudges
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
  if (corrie) { c.disc(14, 29, 2, 1.4, "c", -1); c.disc(34, 29, 2, 1.4, "c", -1); } // cold-pink cheeks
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
  ["quarrier-tamsin", "QUARRIER TAMSIN", tamsinPal, "QUARRIER_TAMSIN", "Quarrier Tamsin, a Pretrain Peaks trainer, overworld, 16×24: yellow hard hat with a headlamp, hi-vis orange vest with reflective bands over slate overalls, a dedup sieve slung on the back."],
  ["guide-corrie", "GUIDE CORRIE", corriePal, "GUIDE_CORRIE", "Guide Corrie, a Pretrain Peaks trainer, overworld, 16×24: rose wool beanie with a pompom and glacier goggles, teal anorak, a coil of rope over one shoulder."],
];
for (const [id, name, pal, ex, doc] of defs) {
  writeFileSync(out + `${id}.ts`, toModule({ id, name, doc, exportName: ex, w: 16, h: 24, palette: pal, fps: ow, anims: charAnims(id), generator: "scripts/art/peaks-pretrain-trainers.mjs" }));
  writeFileSync(
    out + `${id}-portrait.ts`,
    toModule({ id: `${id}-portrait`, name, doc: doc.replace("overworld, 16×24", "dialogue portrait, 48×48"), exportName: `${ex}_PORTRAIT`, w: 48, h: 48, palette: pal, fps: { idle: 3, talk: 6, smile: 2, think: 2 }, anims: portraitAnims(id), generator: "scripts/art/peaks-pretrain-trainers.mjs" }),
  );
}
console.log("wrote pretrain peaks trainers");
