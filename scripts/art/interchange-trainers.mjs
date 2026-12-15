// Generates game/sprites/characters/{dispatcher-odile,drafter-juno}{,-portrait}.ts
// Two Inference Interchange trainers (original designs). Overworld 16x24 with idle, stand and 4-frame walk cycles; portraits 48x48 with idle/talk/smile/think.
//  - Dispatcher Odile: runs the platforms like continuous batching: the moment one rider alights, the next is waved into the free seat. Navy station coat with an orange hi-vis vest and silver stripes, a peaked cap with a sodium-yellow band, a round green "slot free" signal paddle carried on the back.
//  - Drafter Juno: a courier who runs ahead with guessed tickets for the verifier to stamp (speculative decoding). Teal windbreaker with a white stripe, magenta beanie, ginger hair, a leather satchel of ticket stubs.
import { writeFileSync } from "node:fs";
import { Canvas, toModule } from "./raster.mjs";

const base = { k: "#141a2c", w: "#ffffff", i: "#1a1236", q: "#e8e2d0", r: "#9aa0b8" };
const odilePal = { // Dispatcher Odile
  ...base,
  a: "#1a2250", b: "#2c3a78", c: "#4a5aa8", d: "#8a9ad8", // navy coat ramp
  e: "#5a3422", f: "#7e4c32", g: "#a66c4a", h: "#cc9470", // skin
  l: "#10142e", m: "#1e2650", n: "#34407c", o: "#5c6aaa", // cap ramp
  p: "#20243a", s: "#e8e2d0", t: "#ffb22e", u: "#8a2a2a", v: "#2a1a14", // trousers, shirt, sodium band/buttons, mouth, hair
  x: "#141418", y: "#ff7a2a", z: "#e8eef8", // boots, hi-vis orange, reflective silver
  j: "#3ad46a", J: "#1a7a3a", // signal paddle green
};
const junoPal = { // Drafter Juno
  ...base,
  a: "#0e4a52", b: "#1a7680", c: "#2eaab0", d: "#8ae8e0", // teal windbreaker ramp
  e: "#8a5a40", f: "#b87e5a", g: "#e0a880", h: "#f8d0aa", // skin
  l: "#741a62", m: "#a8307e", n: "#dc48a2", o: "#ffb6e2", // magenta beanie ramp
  p: "#2a2a3a", s: "#e8eef8", t: "#34bde2", u: "#8a2a2a", v: "#b8541a", // trousers, stripe, cyan stamp, mouth, ginger hair
  x: "#3a3a48", y: "#6e4228", z: "#f4ecd0", // trainers, satchel leather, ticket paper
  R: "#e83a4a", Y: "#4a2a18", // rejected stamp, satchel shadow
};
const SKIP = new Set();
const STEPS = [
  { l: 0, r: 0, bob: 0, arm: 0 },
  { l: -2, r: 1, bob: -1, arm: 1 },
  { l: 0, r: 0, bob: 0, arm: 0 },
  { l: 1, r: -2, bob: -1, arm: -1 },
];

function figure(who, dir, step) {
  const juno = who === "drafter-juno";
  const c = new Canvas(16, 24);
  const st = STEPS[step];
  const skin = ["e", "f", "g", "h"];
  const body = ["a", "b", "c", "d"];
  const hat = ["l", "m", "n", "o"];
  const side = dir === "left" || dir === "right";
  const legTop = 17;
  // gear behind the body when seen from the side: Odile's signal paddle, Juno's satchel
  if (side) {
    const bx = dir === "left" ? 9 : 2;
    if (juno) { c.rect(bx, 11 + st.bob, 5, 5, "y"); c.rect(bx, 11 + st.bob, 5, 1, "Y", -1); c.rect(bx + 1, 10 + st.bob, 3, 1, "z", -1); }
    else { c.rect(bx + 2, 12 + st.bob, 1, 5, "J"); c.ellipse(bx + 2.5, 9.5 + st.bob, 2.6, 2.6, ["J", "j", "j", "j"]); c.rect(bx + 1, 9 + st.bob, 3, 1, "w", -1); }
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
  c.ellipse(8, ty + tlen / 2, side ? 4.2 : 5.4, tlen / 2 + 0.6, body);
  if (!juno) { // hi-vis vest: orange panels with a silver reflective band
    if (dir === "down") { c.rect(4, ty + 1, 3, tlen - 1, "y", -1); c.rect(9, ty + 1, 3, tlen - 1, "y", -1); c.rect(4, ty + 4, 8, 1, "z", -1); c.set(8, ty + 2, "t", -1); c.set(8, ty + 5, "t", -1); }
    else if (dir === "up") { c.rect(4, ty + 1, 8, tlen - 1, "y", -1); c.rect(4, ty + 4, 8, 1, "z", -1); c.rect(7, ty, 2, 4, "J", -1); c.ellipse(8, ty - 0.5, 2.2, 2.2, ["J", "j", "j", "j"], { part: -1 }); } // paddle across the back
    else { c.rect(side ? 6 : 5, ty + 1, 4, tlen - 1, "y", -1); c.rect(6, ty + 4, 4, 1, "z", -1); }
  } else { // windbreaker with a white chest stripe and a satchel strap
    if (dir !== "up") { c.rect(side ? 5 : 3, ty + 2, side ? 6 : 10, 1, "s", -1); }
    if (dir === "down") { c.line(4, ty, 11, ty + tlen - 1, "y", -1); c.rect(7, ty + 3, 2, 1, "z", -1); }
    if (dir === "up") { c.rect(5, ty + 3, 6, 4, "y"); c.rect(5, ty + 3, 6, 1, "Y", -1); c.rect(6, ty + 2, 4, 1, "z", -1); c.line(4, ty, 11, ty + 3, "y", -1); } // satchel on the back, stubs poking out
  }
  const armY = ty + 1;
  const hand = skin[2];
  const sleeve = body[1];
  if (side) {
    const f = dir === "left" ? -1 : 1;
    c.rect(7 + st.arm * f, armY, 2, 5, sleeve);
    c.rect(7 + st.arm * f, armY + 4, 2, 2, hand);
  } else {
    c.rect(2, armY + (st.arm > 0 ? 1 : 0), 2, 5, sleeve);
    c.rect(2, armY + 4 + (st.arm > 0 ? 1 : 0), 2, 2, hand);
    c.rect(12, armY + (st.arm < 0 ? 1 : 0), 2, 5, sleeve);
    c.rect(12, armY + 4 + (st.arm < 0 ? 1 : 0), 2, 2, hand);
  }
  const hy = 5 + st.bob;
  c.ellipse(8, hy + 3, 4.6, 4.4, skin);
  if (dir === "up") c.ellipse(8, hy + 3.4, 4.6, 3.6, ["v", "v", "v", "v"]);
  if (!juno) { // peaked station cap with a sodium-yellow band
    c.ellipse(8, hy, 4.8, 2.6, hat);
    c.rect(3, hy + 1, 10, 1, "t");
    if (dir === "down") { c.rect(4, hy + 2, 8, 1, hat[0]); c.set(8, hy - 1, "t", -1); }
    else if (side) c.rect(dir === "left" ? 1 : 11, hy + 2, 4, 1, hat[0]);
  } else { // magenta beanie with a pom
    c.ellipse(8, hy + 1, 4.9, 2.3, hat);
    c.rect(3, hy + 2, 10, 1, hat[0]);
    c.ellipse(8, hy - 1.3, 1.3, 1.1, ["n", "o", "o", "o"]);
    if (dir !== "up") { c.set(side ? (dir === "left" ? 11 : 4) : 3, hy + 4, "v", -1); if (!side) c.set(12, hy + 4, "v", -1); } // ginger tufts
  }
  if (dir === "down") {
    c.set(6, hy + 4, "i", c.nextPart()); c.set(9, hy + 4, "i", c.nextPart());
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
  const juno = who === "drafter-juno";
  const c = new Canvas(48, 48);
  const skin = ["e", "f", "g", "h"];
  const body = ["a", "b", "c", "d"];
  const hat = ["l", "m", "n", "o"];
  if (juno) { // three guessed tickets fanned out: two stamped accepted (cyan tick), the third rejected (red cross)
    const tickets = [[33, 22, "t"], [38, 31, "t"], [2, 30, "R"]];
    for (const [x, y, stamp] of tickets) {
      c.rect(x, y, 10, 13, "z"); c.rect(x + 2, y + 2, 6, 1, "r", -1); c.rect(x + 2, y + 4, 4, 1, "r", -1);
      if (stamp === "t") { c.line(x + 2, y + 8, x + 4, y + 10, "t", -1); c.line(x + 4, y + 10, x + 8, y + 6, "t", -1); }
      else { c.line(x + 2, y + 6, x + 7, y + 11, "R", -1); c.line(x + 7, y + 6, x + 2, y + 11, "R", -1); }
    }
  } else { // the round signal paddle held up: green, the slot is free
    c.rect(39, 30, 2, 16, "J");
    c.ellipse(40, 22, 7, 7, ["J", "j", "j", "j"]);
    c.rect(35, 21, 11, 2, "w", -1);
  }
  c.ellipse(24, 52, 22, 13, body);
  if (!juno) {
    c.rect(14, 39, 6, 9, "y"); c.rect(28, 39, 6, 9, "y"); c.rect(14, 44, 6, 1, "z"); c.rect(28, 44, 6, 1, "z"); // hi-vis vest panels
    c.rect(20, 38, 8, 10, "s"); c.line(20, 38, 24, 44, body[0]); c.line(28, 38, 24, 44, body[0]); // shirt V
    c.set(24, 46, "t", -1);
  } else {
    c.rect(4, 42, 40, 2, "s"); // white chest stripe
    c.line(12, 38, 34, 48, "y"); c.line(12, 39, 34, 49, "y"); // satchel strap
    c.rect(21, 37, 6, 3, body[3]); // zip collar
  }
  c.rect(20, 33, 8, 5, skin[1]);
  c.ellipse(24, 23, 13, 14.5, skin);
  c.ellipse(11, 25, 2.4, 3.4, skin);
  c.ellipse(37, 25, 2.4, 3.4, skin);
  if (!juno) {
    c.rect(11, 14, 26, 4, "v"); // hair
    c.ellipse(24, 8, 14, 6.5, hat); // cap crown
    c.rect(10, 11, 28, 3, "t"); // sodium band
    c.rect(10, 14, 28, 2, hat[0]); // peak
    c.ellipse(24, 7, 2.2, 2, ["f", "t", "t", "t"], { part: -1 }); // badge
  } else {
    c.ellipse(13, 20, 4, 7, ["v", "v", "v", "v"]); c.ellipse(35, 20, 4, 7, ["v", "v", "v", "v"]); // ginger hair at the sides
    c.ellipse(24, 11, 14, 6.5, hat); // beanie
    c.rect(10, 13, 28, 3, hat[0]); c.rect(10, 13, 28, 1, hat[1], -1); // ribbed cuff
    c.ellipse(24, 4, 3, 2.5, ["n", "o", "o", "o"]); // pom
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
  if (juno) { c.set(15, 28, "f", -1); c.set(17, 29, "f", -1); c.set(31, 29, "f", -1); c.set(33, 28, "f", -1); } // freckles
  else { c.disc(14, 29, 2, 1.4, "g", -1); c.disc(34, 29, 2, 1.4, "g", -1); }
  const bl = mood === "think" ? [-1, 1] : [0, 0];
  c.line(14, 19 + bl[0], 21, 19 - bl[1], juno ? "v" : "i");
  c.line(27, 19 - bl[1], 34, 19 + bl[0], juno ? "v" : "i");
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
  ["dispatcher-odile", "DISPATCHER ODILE", odilePal, "DISPATCHER_ODILE", "Dispatcher Odile, an Inference Interchange trainer, overworld, 16×24: peaked navy cap with a sodium-yellow band, navy coat under an orange hi-vis vest with a silver stripe, a round green signal paddle on the back. The moment one rider alights, the next is waved into the free seat (continuous batching)."],
  ["drafter-juno", "DRAFTER JUNO", junoPal, "DRAFTER_JUNO", "Drafter Juno, an Inference Interchange trainer, overworld, 16×24: magenta beanie with a pom, ginger hair, teal windbreaker with a white stripe, a leather satchel of ticket stubs. Runs ahead with guessed tickets for the verifier to stamp (speculative decoding)."],
];
for (const [id, name, pal, ex, doc] of defs) {
  writeFileSync(out + `${id}.ts`, toModule({ id, name, doc, exportName: ex, w: 16, h: 24, palette: pal, fps: ow, anims: charAnims(id), generator: "scripts/art/interchange-trainers.mjs" }));
  writeFileSync(
    out + `${id}-portrait.ts`,
    toModule({ id: `${id}-portrait`, name, doc: doc.replace("overworld, 16×24", "dialogue portrait, 48×48"), exportName: `${ex}_PORTRAIT`, w: 48, h: 48, palette: pal, fps: { idle: 3, talk: 6, smile: 2, think: 2 }, anims: portraitAnims(id), generator: "scripts/art/interchange-trainers.mjs" }),
  );
}
console.log("wrote inference interchange trainers");
