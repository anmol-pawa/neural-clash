// Generates game/sprites/characters/{sledder-merrow,glossarist-ilka}{,-portrait}.ts
// Two Token Tundra trainers (original designs). Overworld 16x24 with idle, stand and 4-frame walk cycles; portraits 48x48 with idle/talk/smile/think.
//  - Sledder Merrow: hauls token blocks by sled. Amber parka with a white fur-trimmed hood, red scarf, mittens, a plum/teal block pack.
//  - Glossarist Ilka: keeper of the merge ledger. Tall white fur hat, plum greatcoat with gold buttons, round spectacles, a ledger of merges.
import { writeFileSync } from "node:fs";
import { Canvas, toModule } from "./raster.mjs";

const base = { k: "#141a2c", w: "#ffffff", i: "#1a1236", q: "#e8e2d0", r: "#9aa0b8" };
const merrowPal = {
  ...base,
  a: "#7a3e10", b: "#b0661c", c: "#e0962c", d: "#ffc65c", // amber parka ramp
  e: "#6a3e28", f: "#94583a", g: "#c08058", h: "#e8ac84", // skin
  l: "#8ea4c8", m: "#b6c6de", n: "#dce8f6", o: "#f6fbff", // white fur trim
  p: "#2a3046", s: "#d8323c", t: "#8a1c2a", u: "#a8483a", v: "#4a2a1a", // trousers, scarf, mouth, hair
  x: "#2c1c14", y: "#b45ea2", z: "#52b8aa", // boots, plum block, teal block
};
const ilkaPal = {
  ...base,
  a: "#8ea4c8", b: "#b6c6de", c: "#dce8f6", d: "#f6fbff", // white fur hat
  e: "#4a2c1e", f: "#70442c", g: "#9c6440", h: "#c88c60", // skin
  l: "#3a1a3a", m: "#5e2a5a", n: "#8c4480", o: "#c072ae", // plum greatcoat
  p: "#1c2030", s: "#ffd24a", t: "#5a3a1c", u: "#9a3a3a", v: "#2a1a14", // trousers, gold, ledger brown, mouth, hair
  x: "#14141c", y: "#ece2c4", z: "#52b8aa", // shoes, ledger page, teal mark
};
const SKIP = new Set();
const STEPS = [
  { l: 0, r: 0, bob: 0, arm: 0 },
  { l: -2, r: 1, bob: -1, arm: 1 },
  { l: 0, r: 0, bob: 0, arm: 0 },
  { l: 1, r: -2, bob: -1, arm: -1 },
];

function figure(who, dir, step) {
  const ilka = who === "glossarist-ilka";
  const c = new Canvas(16, 24);
  const st = STEPS[step];
  const skin = ["e", "f", "g", "h"];
  const body = ilka ? ["l", "m", "n", "o"] : ["a", "b", "c", "d"];
  const fur = ilka ? ["a", "b", "c", "d"] : ["l", "m", "n", "o"];
  const side = dir === "left" || dir === "right";
  const legTop = ilka ? 18 : 17;
  // block pack behind the body when seen from the back or side
  if (!ilka && side) {
    const bx = side ? (dir === "left" ? 9 : 3) : 4;
    c.rect(bx, 9 + st.bob, 4, 4, "y"); c.rect(bx + (side ? 0 : 4), 9 + st.bob + (side ? 4 : 0), 4, 3, "z");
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
  const tlen = ilka ? 9 : 7;
  c.ellipse(8, ty + tlen / 2, side ? 4.2 : 5.4, tlen / 2 + 0.6, body);
  if (ilka) c.rect(side ? 5 : 4, ty + tlen - 2, side ? 6 : 8, 2, body[1]); // coat skirt
  else c.rect(side ? 4 : 3, ty + tlen - 1, side ? 8 : 10, 1, fur[2]); // fur hem
  if (dir === "down") {
    if (ilka) { c.line(8, ty + 1, 8, ty + tlen - 1, body[0]); c.set(7, ty + 3, "s", c.nextPart()); c.set(7, ty + 6, "s", c.nextPart()); }
    else { c.rect(7, ty + 1, 2, 6, body[0]); c.rect(7, ty + 2, 1, 1, "s"); }
  }
  if (!ilka && dir === "up") { // block pack strapped on the back
    c.rect(4, ty - 1, 4, 5, "y"); c.rect(4, ty - 1, 4, 1, "o"); c.rect(8, ty + 1, 4, 4, "z"); c.rect(8, ty + 1, 4, 1, "o");
  }
  const armY = ty + 1;
  const mitt = ilka ? skin[2] : "t";
  if (side) {
    const f = dir === "left" ? -1 : 1;
    c.rect(7 + st.arm * f, armY, 2, 5, body[1]);
    c.rect(7 + st.arm * f, armY + 4, 2, 2, mitt);
    if (ilka) c.rect(7 + st.arm * f + (dir === "left" ? -2 : 1), armY + 3, 3, 4, "t"); // ledger
  } else {
    c.rect(2, armY + (st.arm > 0 ? 1 : 0), 2, 5, body[1]);
    c.rect(2, armY + 4 + (st.arm > 0 ? 1 : 0), 2, 2, mitt);
    c.rect(12, armY + (st.arm < 0 ? 1 : 0), 2, 5, body[1]);
    c.rect(12, armY + 4 + (st.arm < 0 ? 1 : 0), 2, 2, mitt);
    if (ilka && dir === "down") { c.rect(11, armY + 2, 4, 5, "t"); c.rect(12, armY + 3, 2, 3, "y"); c.set(12, armY + 4, "z", c.nextPart()); } // ledger
  }
  const hy = 5 + st.bob;
  if (ilka) {
    c.ellipse(8, hy + 3, 4.6, 4.4, skin);
    // tall fur hat with a gold clasp
    c.ellipse(8, hy - 0.5, 5.2, 3.6, fur);
    c.rect(3, hy + 1, 10, 2, fur[1]);
    if (dir !== "up") c.set(8, hy + 1, "s", c.nextPart());
    if (dir === "up") c.ellipse(8, hy + 3.4, 4.6, 3.6, ["v", "v", "v", "v"]);
  } else {
    // parka hood: amber shell, white fur ring around the face, red scarf below
    c.ellipse(8, hy + 2.6, 5.8, 5.2, body);
    if (dir !== "up") { c.ellipse(8, hy + 3.2, 4.6, 4.2, fur); c.ellipse(8, hy + 3.6, 3.4, 3.2, skin); c.rect(6, hy + 1, 4, 1, "v"); }
    c.rect(4, hy + 7, 8, 2, "s");
    c.rect(dir === "left" ? 4 : 9, hy + 8, 2, 3, "t");
  }
  if (dir === "down") {
    if (ilka) {
      c.rect(4, hy + 3, 3, 2, "w"); c.rect(9, hy + 3, 3, 2, "w"); c.rect(7, hy + 3, 2, 1, "s"); // spectacles
      c.set(5, hy + 4, "i", c.nextPart()); c.set(10, hy + 4, "i", c.nextPart());
      c.set(7, hy + 6, "u", c.nextPart()); c.set(8, hy + 6, "u", c.nextPart());
    } else {
      c.set(6, hy + 3, "i", c.nextPart()); c.set(9, hy + 3, "i", c.nextPart());
      c.set(7, hy + 5, "u", c.nextPart()); c.set(8, hy + 5, "u", c.nextPart());
      c.set(5, hy + 4, "s", c.nextPart()); c.set(10, hy + 4, "s", c.nextPart()); // rosy cheeks
    }
  } else if (side) {
    const ex = dir === "left" ? 5 : 10;
    if (ilka) { c.rect(ex, hy + 3, 2, 2, "w"); c.set(dir === "left" ? ex : ex + 1, hy + 4, "i", c.nextPart()); }
    else c.set(dir === "left" ? ex : ex + 1, hy + 3, "i", c.nextPart());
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
  const ilka = who === "glossarist-ilka";
  const c = new Canvas(48, 48);
  const skin = ["e", "f", "g", "h"];
  const body = ilka ? ["l", "m", "n", "o"] : ["a", "b", "c", "d"];
  const fur = ilka ? ["a", "b", "c", "d"] : ["l", "m", "n", "o"];
  if (!ilka) { c.rect(34, 30, 8, 8, "y"); c.rect(36, 37, 9, 7, "z"); } // block pack over the shoulder
  c.ellipse(24, 52, 22, 13, body);
  if (ilka) {
    c.line(24, 38, 24, 48, "l");
    for (const y of [41, 45]) c.rect(22, y, 2, 2, "s"); // gold buttons
    c.rect(32, 32, 14, 16, "t"); // ledger
    c.rect(34, 34, 10, 12, "y");
    for (const [y, col] of [[36, "z"], [39, "u"], [42, "z"]]) c.rect(35, y, 7, 1, col);
    c.rect(35, 36, 3, 1, "s");
  } else {
    c.ellipse(24, 40, 15, 5, ["s", "s", "s", "s"]); // red scarf
    c.rect(28, 40, 5, 8, "t");
  }
  c.rect(20, 33, 8, 5, skin[1]);
  if (!ilka) c.ellipse(24, 22, 19, 19, body); // parka hood shell
  if (!ilka) c.ellipse(24, 23, 16, 16.5, fur); // fur ring
  c.ellipse(24, 23, 13, 14.5, skin);
  if (ilka) {
    c.ellipse(11, 25, 2.4, 3.4, skin);
    c.ellipse(37, 25, 2.4, 3.4, skin);
    c.ellipse(24, 8, 15, 9, fur); // tall fur hat
    c.rect(9, 11, 30, 5, fur[1]);
    c.rect(22, 11, 4, 3, "s"); // gold clasp
    c.rect(11, 16, 26, 2, "v"); // dark hair under the hat
  } else {
    c.rect(15, 11, 18, 3, "v"); // fringe peeking from the hood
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
    if (ilka) { // round spectacles
      for (let a = 0; a < 24; a++) c.set(ex + Math.cos((a / 24) * 2 * Math.PI) * 5, ey + Math.sin((a / 24) * 2 * Math.PI) * 4.5, "s", -1);
    }
  }
  if (ilka) c.rect(23, 23, 2, 1, "s");
  else { c.disc(14, 29, 2, 1.4, "s", -1); c.disc(34, 29, 2, 1.4, "s", -1); } // wind-red cheeks
  const bl = mood === "think" ? [-1, 1] : [0, 0];
  const brow = ilka ? "v" : "v";
  c.line(14, 18 + bl[0], 21, 18 - bl[1], brow);
  c.line(27, 18 - bl[1], 34, 18 + bl[0], brow);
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
  ["sledder-merrow", "SLEDDER MERROW", merrowPal, "SLEDDER_MERROW", "Sledder Merrow, a Token Tundra trainer, overworld, 16×24: amber parka with a white fur-trimmed hood, red scarf, mittens, a pack of plum and teal token blocks."],
  ["glossarist-ilka", "GLOSSARIST ILKA", ilkaPal, "GLOSSARIST_ILKA", "Glossarist Ilka, a Token Tundra trainer, overworld, 16×24: tall white fur hat with a gold clasp, plum greatcoat, round spectacles, a ledger of merges."],
];
for (const [id, name, pal, ex, doc] of defs) {
  writeFileSync(out + `${id}.ts`, toModule({ id, name, doc, exportName: ex, w: 16, h: 24, palette: pal, fps: ow, anims: charAnims(id), generator: "scripts/art/tundra-trainers.mjs" }));
  writeFileSync(
    out + `${id}-portrait.ts`,
    toModule({ id: `${id}-portrait`, name, doc: doc.replace("overworld, 16×24", "dialogue portrait, 48×48"), exportName: `${ex}_PORTRAIT`, w: 48, h: 48, palette: pal, fps: { idle: 3, talk: 6, smile: 2, think: 2 }, anims: portraitAnims(id), generator: "scripts/art/tundra-trainers.mjs" }),
  );
}
console.log("wrote tundra trainers");
