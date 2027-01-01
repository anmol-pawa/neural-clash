// Generates game/sprites/characters/{splicer-nerine,sounder-tavi}{,-portrait}.ts
// Two Retrieval Reef trainers (original designs). Overworld 16x24 with idle, stand and 4-frame walk cycles; portraits 48x48 with idle/talk/smile/think.
//  - Splicer Nerine: cuts long kelp scrolls into chunks and never through a fact. Sea-green bob with a scallop clip, amber oilskin over a navy wetsuit, brass shears. The portrait shows a page whose gold fact spans two lines: the cut runs between them (red), except in the talk and smile frames, where it sits after the fact (green).
//  - Sounder Tavi: dives for the answers a search should have found and logs where each one ranked. Brass diving helmet with an open visor, crimson diving suit, white harness. The portrait shows a slate of five ranked results with a cut-off after the third: the gold result is fourth (missed) until the portrait smiles, then it is first (recall at 3).
import { writeFileSync } from "node:fs";
import { Canvas, toModule } from "./raster.mjs";

const base = { k: "#101a38", w: "#ffffff", i: "#16142c", r: "#8c84a0", z: "#ecead0", t: "#ffd860", y: "#c08820", u: "#8a2a38", G: "#30b070", R: "#e03048" };
const nerinePal = { // Splicer Nerine
  ...base,
  a: "#8a4a14", b: "#c47a1c", c: "#f0a830", d: "#ffd880", // amber oilskin ramp
  e: "#8a5040", f: "#bc7c5c", g: "#e4a880", h: "#f8d0a8", // skin
  l: "#0e4450", m: "#187068", n: "#30a488", o: "#88e0b4", // sea-green hair ramp
  p: "#22305c", x: "#161c3c", s: "#2e4480", S: "#22305c", // navy wetsuit, fins
  q: "#bc4474", v: "#f898b0", // scallop clip
};
const taviPal = { // Sounder Tavi
  ...base,
  a: "#5c1830", b: "#942840", c: "#c84850", d: "#f08878", // crimson suit ramp
  e: "#3a2220", f: "#5c3a30", g: "#845844", h: "#a87c60", // skin
  l: "#70420e", m: "#b0781c", n: "#e4b03c", o: "#fff0a0", // brass helmet ramp
  p: "#5c1830", x: "#2c2030", s: "#942840", S: "#5c1830", // trousers, lead boots, sleeves
  j: "#e8e0e4", J: "#bcb4c4", // white harness
  q: "#22305c", // slate, helmet interior
};
const STEPS = [
  { l: 0, r: 0, bob: 0, arm: 0 },
  { l: -2, r: 1, bob: -1, arm: 1 },
  { l: 0, r: 0, bob: 0, arm: 0 },
  { l: 1, r: -2, bob: -1, arm: -1 },
];
const SKIN = ["e", "f", "g", "h"], BODY = ["a", "b", "c", "d"], HEAD = ["l", "m", "n", "o"];

function figure(who, dir, step) {
  const nerine = who === "splicer-nerine";
  const c = new Canvas(16, 24);
  const st = STEPS[step];
  const side = dir === "left" || dir === "right";
  const f = dir === "left" ? -1 : 1;
  const back = (x, w) => (dir === "left" ? 16 - x - w : x); // mirrors things worn on the back
  if (side && !nerine) { c.rect(back(2, 3), 11 + st.bob, 3, 7, "J"); c.rect(back(2, 1), 11 + st.bob, 1, 7, "j", -1); } // air tank
  if (side) {
    for (const o of [st.l, st.r]) { c.rect(7 + o * f, 17, 3, 4, "p"); c.rect(6 + o * f, 21, 4, 2, "x"); }
  } else {
    for (const [x, o] of [[5, st.l], [8, st.r]]) { const up = o < 0 ? -1 : 0; c.rect(x, 17, 3, 4 + up, "p"); c.rect(x, 21 + up, 3, 2, "x"); }
  }
  const ty = 11 + st.bob;
  c.ellipse(8, ty + 3.5, side ? 4.2 : 5.3, 4.2, BODY);
  if (nerine) { // oilskin flares below the belt
    const x = side ? 4 : 3, w = side ? 8 : 10;
    const p = c.rect(x, ty + 5, w, 3, "b"); c.rect(x, ty + 5, 2, 3, "c", p); c.rect(x + w - 1, ty + 5, 1, 3, "a", p); c.rect(x, ty + 4, w, 1, "a", p);
    if (dir === "down") { c.rect(8, ty + 1, 1, 7, "a", -1); c.set(7, ty + 2, "t", -1); c.set(7, ty + 6, "t", -1); }
    if (dir === "up") { c.rect(5, ty + 1, 6, 1, "a", -1); c.set(8, ty + 6, "a", -1); c.set(8, ty + 7, "a", -1); }
  } else if (dir === "down") { // harness crossing at a brass ring
    c.line(5, ty, 10, ty + 5, "j", -1); c.line(10, ty, 5, ty + 5, "j", -1); c.rect(7, ty + 2, 2, 2, "t", -1); c.rect(4, ty + 6, 8, 1, "J", -1);
  } else if (dir === "up") { const p = c.rect(6, ty, 4, 7, "J"); c.rect(6, ty, 1, 7, "j", p); c.rect(6, ty + 2, 4, 1, "y", p); c.rect(6, ty + 5, 4, 1, "y", p); }
  else c.rect(5, ty + 6, 6, 1, "J", -1);
  const arm = (x, dy) => { c.rect(x, ty + 1 + dy, 2, 4, nerine ? "c" : "s"); c.rect(x, ty + 4 + dy, 2, 1, nerine ? "a" : "j", -1); c.rect(x, ty + 5 + dy, 2, 2, "g"); };
  if (side) arm(7 + st.arm * f, 0);
  else { arm(2, st.arm > 0 ? 1 : 0); arm(12, st.arm < 0 ? 1 : 0); }
  if (dir !== "up") { // shears, or the slate
    const hx = side ? 7 + st.arm * f + (f < 0 ? -2 : 2) : 12, y = ty + 6 + (!side && st.arm < 0 ? 1 : 0);
    if (nerine) { c.rect(hx, y, 2, 1, "t"); c.set(hx, y + 1, "w", -1); c.set(hx + 1, y + 2, "w", -1); c.set(hx + 1, y + 1, "r", -1); }
    else { const p = c.rect(hx, y - 1, 3, 4, "q"); c.rect(hx, y, 2, 1, "t", p); c.rect(hx, y + 2, 2, 1, "r", p); }
  }
  const hy = 5 + st.bob;
  if (nerine) {
    c.ellipse(8, hy + 3, 4.6, 4.4, SKIN);
    if (dir === "up") { c.ellipse(8, hy + 2.4, 5.4, 5, HEAD); c.rect(3, hy + 4, 10, 3, "m"); c.rect(4, hy + 4, 2, 3, "n", -1); }
    else {
      c.ellipse(8, hy + 0.2, 5.3, 3, HEAD);
      if (side) { const p = c.rect(back(3, 5), hy + 1, 5, 6, "m"); c.rect(back(4, 1), hy + 2, 1, 4, "n", p); }
      else { c.rect(2, hy + 1, 2, 6, "m"); c.rect(12, hy + 1, 2, 6, "m"); c.rect(2, hy + 1, 1, 4, "n", -1); }
    }
    if (dir !== "up") { const x = side ? back(6, 3) : 10; c.rect(x, hy - 1, 3, 2, "q"); c.set(x + 1, hy - 1, "v", -1); }
  } else { // round helmet with a collar; the front opens on the face
    c.rect(4, hy + 7, 8, 1, "y");
    c.ellipse(8, hy + 2.6, 5.6, 5.2, HEAD);
    c.rect(7, hy - 4, 2, 2, "t");
    if (dir === "down") { c.ellipse(8, hy + 3.4, 4, 3.5, ["q", "q", "q", "q"]); c.ellipse(8, hy + 4, 3.2, 2.9, SKIN); }
    else if (side) { const x = dir === "left" ? 5.2 : 10.8; c.ellipse(x, hy + 3.4, 2.6, 3.4, ["q", "q", "q", "q"]); c.ellipse(x, hy + 4, 2.1, 2.7, SKIN); }
    else { c.disc(8, hy + 3, 1.6, 1.6, "l", -1); c.set(7, hy + 2, "t", -1); }
  }
  if (!nerine && dir !== "up") for (const x of dir === "down" ? [6, 9] : [dir === "left" ? 5 : 10]) c.set(x, hy + 3, "w", -1); // eye whites, so the eyes show inside the helmet
  if (dir === "down") { c.set(6, hy + 4, "i", -1); c.set(9, hy + 4, "i", -1); c.set(7, hy + 6, "u", -1); c.set(8, hy + 6, "u", -1); }
  else if (side) c.set(dir === "left" ? 5 : 10, hy + 4, "i", -1);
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

function portrait(who, mood) {
  const nerine = who === "splicer-nerine";
  const good = mood === "smile" || (nerine && mood === "talk");
  const c = new Canvas(48, 48);
  if (nerine) c.ellipse(24, 23, 17, 17, HEAD); // bob behind the face
  c.ellipse(24, 53, 22, 14, BODY);
  if (nerine) { c.rect(19, 38, 10, 5, "s"); c.line(17, 38, 22, 47, "a"); c.line(31, 38, 26, 47, "a"); c.rect(20, 33, 8, 6, "f"); }
  else {
    for (const [x0, x1] of [[10, 20], [38, 28]]) for (let o = 0; o < 3; o++) c.line(x0 + o, 41, x1 + o, 47, o ? "j" : "J", -1);
    c.ellipse(24, 21.5, 20, 20, HEAD); // helmet
    c.rect(20, 0, 8, 3, "n"); c.rect(20, 0, 8, 1, "o", -1);
    c.ellipse(24, 39.5, 17, 3, ["l", "m", "n", "o"]); // collar
    for (const x of [11, 17, 24, 31, 36]) c.set(x, 39, "l", -1);
    c.disc(24, 23.5, 16, 15.5, "l"); c.disc(24, 23.5, 15, 14.5, "q");
  }
  c.ellipse(24, 24, nerine ? 12.5 : 12, nerine ? 13.5 : 12.8, SKIN);
  if (nerine) {
    c.ellipse(24, 12, 14, 7, HEAD); c.ellipse(11, 23, 3.4, 11, HEAD); c.ellipse(37, 23, 3.4, 11, HEAD);
    for (let x = 13; x < 35; x++) c.rect(x, 15, 1, 2 + ((x * 5) % 7 > 3 ? 1 : 0), x < 22 ? "n" : "m", -1); // fringe
    c.ellipse(35, 11, 4.6, 4, ["q", "q", "v", "v"]); for (const d of [-2, 0, 2]) c.line(35, 14, 35 + d, 8, "q", -1); // scallop clip
  } else { // short curls under the rim
    c.ellipse(24, 13.5, 10, 3.6, ["i", "i", "x", "x"]);
    for (let x = 15; x < 34; x += 3) c.set(x, 12 + (x % 2), "e", -1);
  }
  const ey = 24;
  for (const ex of [18, 30]) {
    if (mood === "blink") c.line(ex - 3, ey + 1, ex + 3, ey + 1, "k");
    else {
      c.ellipse(ex, ey, 3.6, 3, ["w", "w", "w", "w"]);
      c.disc(ex + (mood === "think" ? 1 : 0), ey + 0.5, 1.9, 2.1, nerine ? "l" : "i");
      c.set(ex - 1, ey - 1, "w", -1);
    }
  }
  const lift = mood === "think" ? 1 : 0, bc = nerine ? "l" : "i";
  c.line(15, 19 - lift, 21, 19, bc); c.line(27, 19, 33, 19 - lift, bc);
  c.line(24, 26, 23, 29, "e");
  const my = 32;
  if (mood === "talk") { c.ellipse(24, my, 3.2, 2, ["u", "u", "u", "u"]); c.rect(22, my - 1, 4, 1, "w", -1); }
  else { c.line(21, my, 27, my, "u"); if (mood === "smile") { c.set(20, my - 1, "u", -1); c.set(28, my - 1, "u", -1); } }
  if (nerine) { // the page: a two-line fact, and a cut that either splits it or ends after it
    const p = c.rect(31, 30, 16, 17, "z"); c.rect(46, 30, 1, 17, "r", p);
    c.rect(33, 32, 11, 1, "r", p); c.rect(33, 34, 8, 1, "r", p);
    c.rect(33, 36, 12, 2, "y", p); c.rect(33, 36, 12, 1, "t", p);
    c.rect(33, 40, 8, 2, "y", p); c.rect(33, 40, 8, 1, "t", p);
    c.rect(33, 45, 10, 1, "r", p);
    const cy = good ? 43 : 38;
    for (let x = 31; x < 46; x += 3) c.rect(x, cy, 2, 1, good ? "G" : "R", p);
    c.ellipse(21, cy + 2, 3.6, 3, SKIN); // hand on the shears
    c.disc(25, cy - 1, 2, 2, "t"); c.disc(25, cy + 3, 2, 2, "t"); c.set(24, cy - 2, "y", -1); c.set(24, cy + 2, "y", -1);
    c.line(27, cy, 32, cy + 1, "w"); c.line(27, cy + 2, 32, cy, "r");
  } else { // the slate: five ranked results, cut-off after the third
    const p = c.rect(31, 29, 16, 18, "q"); c.rect(31, 29, 16, 1, "j", p); c.rect(31, 46, 16, 1, "J", p); c.rect(31, 29, 1, 18, "j", p); c.rect(46, 29, 1, 18, "J", p);
    const gold = good ? 0 : 3;
    for (let n = 0; n < 5; n++) { const y = 31 + n * 3 + (n > 2 ? 1 : 0), hit = n === gold; c.rect(33, y, 2, 2, hit ? "t" : "r", p); c.rect(36, y, 7 - n, 1, hit ? "t" : "J", p); if (hit) c.rect(44, y, 1, 2, good ? "G" : "R", p); }
    for (let x = 32; x < 46; x += 3) c.rect(x, 39, 2, 1, good ? "G" : "R", p);
    c.ellipse(31, 45, 3, 2.6, SKIN); // thumb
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
const generator = "scripts/art/reef-trainers.mjs";
const ow = { idle: 2, "stand-down": 2, "stand-up": 2, "stand-left": 2, "stand-right": 2, "walk-down": 8, "walk-up": 8, "walk-left": 8, "walk-right": 8 };
const defs = [
  ["splicer-nerine", "SPLICER NERINE", nerinePal, "SPLICER_NERINE", "Splicer Nerine, a Retrieval Reef trainer, overworld, 16×24: sea-green bob with a scallop clip, an amber oilskin over a navy wetsuit, brass shears. A scroll is never cut through a fact (chunk boundaries)."],
  ["sounder-tavi", "SOUNDER TAVI", taviPal, "SOUNDER_TAVI", "Sounder Tavi, a Retrieval Reef trainer, overworld, 16×24: brass diving helmet with an open visor, crimson diving suit, white harness, a slate. An answer ranked below the cut-off was not retrieved (recall at k)."],
];
for (const [id, name, palette, exportName, doc] of defs) {
  writeFileSync(out + `${id}.ts`, toModule({ id, name, doc, exportName, w: 16, h: 24, palette, fps: ow, anims: charAnims(id), generator }));
  writeFileSync(out + `${id}-portrait.ts`, toModule({ id: `${id}-portrait`, name, doc: doc.replace("overworld, 16×24", "dialogue portrait, 48×48"), exportName: `${exportName}_PORTRAIT`, w: 48, h: 48, palette, fps: { idle: 3, talk: 6, smile: 2, think: 2 }, anims: portraitAnims(id), generator }));
}
console.log("wrote retrieval reef trainers");
