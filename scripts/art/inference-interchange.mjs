// Generates game/sprites/tiles/inference-interchange-tiles.ts
// Inference Interchange: a rail interchange at dusk where a trained model is served, not trained.
// Requests arrive like passengers and leave as streamed tokens. The platform paving carries a
// yellow tactile edge; a canal under the viaduct mirrors the neon; golden ginkgo trees line the
// plaza. The departure board shows the two phases of generation: the PREFILL row lights all at
// once (the whole prompt in one parallel pass), the DECODE row lights one cell per tick (one token
// per step). The left-luggage lockers are the KV cache: rows of keys (cyan) and values (magenta)
// kept so nothing is recomputed. The statue is a speculative-decoding gate: a small draft cart
// proposes three tokens, the verifier lamp accepts two and rejects one. The arena pad is a
// continuous-batching turntable: four lanes, and a lane that finishes is refilled the next tick
// instead of waiting for the whole batch. Original.
import { writeFileSync } from "node:fs";
import { Canvas, toModule } from "./raster.mjs";

const T = 16;
const rng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const tile = (fn) => { const c = new Canvas(T, T); fn(c); return c.rows(); };
const frames = (fn, n) => Array.from({ length: n }, (_, i) => tile((c) => fn(c, i)));
const fillAll = (c, ch) => c.rect(0, 0, T, T, ch);
const speckle = (c, seed, chars, n, region = [0, 0, T, T]) => {
  const r = rng(seed);
  for (let i = 0; i < n; i++) c.set(region[0] + Math.floor(r() * region[2]), region[1] + Math.floor(r() * region[3]), chars[Math.floor(r() * chars.length)], -1);
};
/** 1px dark frame around a rectangle (tiles are opaque, so outlines are drawn by hand). */
const box = (c, x, y, w, h, ch = "k") => { c.rect(x, y, w, 1, ch, -1); c.rect(x, y + h - 1, w, 1, ch, -1); c.rect(x, y, 1, h, ch, -1); c.rect(x + w - 1, y, 1, h, ch, -1); };

const PAL = {
  k: "#14121e",
  a: "#1e3a36", b: "#2a5246", c: "#3c6e54", d: "#5e9264", // dusk lawn (shadow -> lit)
  e: "#3a3c4e", f: "#585a70", h: "#7e8096", i: "#aeb0c4", // platform concrete and steel
  l: "#1a2448", m: "#28386a", n: "#40589a", o: "#8aa4e0", // canal at dusk
  p: "#3a2626", q: "#5a3630", r: "#844a3a", s: "#ac6a4c", // brick, timber, bark
  t: "#2a2e3a", u: "#404656", v: "#6c7890", // canopy steel
  w: "#d8d4e0", x: "#ffffff", // tile cream, highlight
  y: "#ffc23a", z: "#ff8a2a", 1: "#fff0a8", // sodium light, tactile strip, warm glow
  2: "#1a7a8e", 3: "#2ec4d8", 4: "#a8f4ff", // key cyan (K) / signal "go"
  5: "#7a1e5e", 6: "#c8389a", 7: "#ff7ad0", // value magenta (V) / neon
  8: "#8a6a10", 9: "#d4a820", g: "#ffe066", // ginkgo gold ramp
  j: "#d83a3a", // reject red
};

function lawn(c, seed, f = 0, pavers = false) { // short lawn under sodium light, tips catching the glow
  fillAll(c, "b");
  speckle(c, seed, ["a", "c", "a", "c", "a"], 28);
  const r = rng(seed + 7);
  for (let i = 0; i < 5; i++) {
    const x = 1 + Math.floor(r() * 13), y = 3 + Math.floor(r() * 11);
    c.set(x, y, "a", -1); c.set(x + (f ? 1 : 0), y - 1, "d", -1);
  }
  if (pavers) for (const [x, y, w] of [[2, 10, 4], [10, 3, 3]]) {
    c.rect(x, y, w, 2, "h", -1); c.rect(x, y, w, 1, "i", -1); c.rect(x, y + 2, w, 1, "e", -1); c.set(x - 1, y + 1, "e", -1);
  }
}
function planter(c, f) { // lavender beds strung with fairy lights that blink in turn; a fallen ginkgo fan
  lawn(c, 11, f);
  for (const [x, y] of [[3, 5], [11, 11]]) {
    c.rect(x - 2, y, 5, 3, "a", -1); c.rect(x - 1, y - 1, 3, 1, "c", -1);
    c.set(x - 1, y - 1, "6", -1); c.set(x + 1, y, "7", -1); c.set(x, y - 2, "6", -1);
  }
  const lights = [[1, 2], [5, 1], [9, 2], [13, 1], [2, 14], [7, 13], [14, 14]];
  lights.forEach(([x, y], i) => c.set(x, y, (i + f) % 2 ? "1" : "y", -1));
  c.set(10, 7, "9", -1); c.set(11, 7, "g", -1); c.set(10, 8, "8", -1);
}
function platform(c) { // platform paving: large square slabs, staggered joints, worn spots
  fillAll(c, "f");
  for (let y = 0; y < T; y += 4) { c.rect(0, y, T, 1, "e", -1); c.rect(0, y + 1, T, 1, "h", -1); }
  for (let row = 0; row < 4; row++) for (let x = (row % 2) * 4 + 3; x < T; x += 8) { c.rect(x, row * 4 + 1, 1, 3, "e", -1); c.set(x + 1, row * 4 + 1, "f", -1); }
  speckle(c, 17, ["h", "e"], 7);
  c.set(5, 10, "i", -1); c.set(12, 14, "i", -1);
}
function canal(c, f) { // dark canal; neon from the arcade smears into rippling bands
  fillAll(c, "m");
  for (let y = 0; y < T; y++) if (y % 5 === 2) c.rect(0, y, T, 1, "l", -1);
  c.rect(0, 0, T, 1, "n", -1);
  for (let k = 0; k < 3; k++) { // three neon reflections (sodium, cyan, magenta) as short wobbling dashes
    const ch = ["z", "2", "5"][k], x0 = (2 + k * 5 + f) % T, y = 4 + k * 4, w = 3 - ((f + k) % 2);
    for (let d = 0; d < w; d++) c.set((x0 + d) % T, y, ch, -1);
    c.set((x0 + 1) % T, y, ["y", "3", "6"][k], -1);
  }
  const rx = (f * 4) % T; c.set(rx, 13, "o", -1); c.set((rx + 1) % T, 13, "o", -1); c.set((rx + 9) % T, 7, "o", -1);
}
function quay(c, f) { // quay: platform edge, a brick wall with a bollard, then the canal
  canal(c, f);
  c.rect(0, 0, T, 3, "f", -1); c.rect(0, 0, T, 2, "z", -1); for (let x = 1; x < T; x += 3) c.set(x, 0, "y", -1); c.rect(0, 2, T, 1, "e", -1); // tactile edge
  c.rect(0, 3, T, 3, "r", -1); c.rect(0, 6, T, 1, "p", -1);
  for (let x = 0; x < T; x += 4) { c.set(x + (x % 8 ? 2 : 0), 4, "q", -1); c.rect(x, 3, 1, 1, "s", -1); }
  for (let x = 0; x < T; x++) c.set(x, 7, (x + f * 3) % 5 === 0 ? "o" : "n", -1);
  c.rect(11, 0, 3, 3, "t", -1); c.rect(11, 0, 3, 1, "v", -1); box(c, 10, 0, 5, 3); // bollard
}
function ginkgoTop(c, f) { // fan-leaved ginkgo crown in three clusters; a leaf drifts down
  lawn(c, 21, 0);
  const blobs = [[5, 6, 5, 5], [11, 5, 5, 5], [8, 10, 7, 5]];
  for (const [cx, cy, rx, ry] of blobs) c.disc(cx, cy, rx + 1, ry + 1, "k", -1);
  for (const [cx, cy, rx, ry] of blobs) c.ellipse(cx, cy, rx, ry, ["8", "8", "9", "g"], { part: -1, bias: -0.15 });
  const r = rng(23); // fan texture: little wedges, lit up-left, shadow down-right
  for (let n = 0; n < 36; n++) {
    const x = 1 + Math.floor(r() * 14), y = 1 + Math.floor(r() * 13);
    if (c.px[y][x] === "k" || c.px[y][x + 1] === "k" || c.px[y + 1]?.[x] === "k") continue;
    const lit = x + y < 14;
    c.set(x, y, lit ? "1" : "9", -1); c.set(x + 1, y, lit ? "g" : "8", -1); c.set(x, y + 1, lit ? "9" : "a", -1);
  }
  c.rect(1, 15, 14, 1, "a", -1);
  const ly = f ? 13 : 11, lx = f ? 14 : 13; c.set(lx, ly, "g", -1); c.set(lx + 1, ly, "9", -1);
}
function ginkgoTrunk(c) { // pale trunk in a steel tree grate
  lawn(c, 22, 0);
  c.ellipse(8, 0, 7, 2, ["8", "9", "g", "g"], { part: -1 });
  c.rect(7, 2, 3, 10, "q", -1); c.rect(7, 2, 1, 10, "s", -1); c.rect(9, 2, 1, 10, "p", -1);
  c.line(9, 5, 12, 2, "p", -1); c.line(7, 6, 4, 3, "q", -1);
  c.rect(3, 12, 11, 3, "e", -1); box(c, 3, 12, 11, 3, "t"); // grate
  for (let x = 5; x < 13; x += 2) c.set(x, 13, "h", -1);
  c.set(2, 14, "g", -1); c.set(14, 11, "9", -1);
  box(c, 6, 2, 5, 10);
}
function railing(c) { // steel platform railing with a lit handrail
  lawn(c, 31, 0);
  for (let x = 1; x < T; x += 5) { c.rect(x, 4, 2, 11, "u", -1); c.rect(x, 4, 1, 11, "v", -1); c.set(x, 15, "t", -1); c.set(x + 1, 15, "t", -1); }
  c.rect(0, 4, T, 2, "v", -1); c.rect(0, 4, T, 1, "i", -1); c.rect(0, 6, T, 1, "t", -1); // handrail
  c.rect(0, 10, T, 1, "u", -1); c.rect(0, 11, T, 1, "t", -1); // mid rail
  c.rect(0, 3, T, 1, "k", -1);
}
function departures(c, f) { // board: PREFILL lights the whole row at once, DECODE lights one more cell per tick
  lawn(c, 41, 0);
  c.rect(7, 12, 2, 4, "t", -1); c.rect(7, 12, 1, 4, "v", -1);
  c.rect(0, 1, 16, 11, "t", -1); c.rect(1, 2, 14, 9, "k", -1); box(c, 0, 1, 16, 11, "k"); c.rect(1, 1, 14, 1, "v", -1);
  // row labels: a short amber tick for prefill, a cyan one for decode
  c.rect(2, 3, 1, 2, "z", -1); c.rect(2, 7, 1, 2, "2", -1);
  for (let i = 0; i < 5; i++) c.rect(4 + i * 2, 3, 1, 2, f === 0 ? "e" : "y", -1); // prefill: all or nothing
  for (let i = 0; i < 5; i++) c.rect(4 + i * 2, 7, 1, 2, i < f ? "3" : "e", -1); // decode: one by one
  if (f > 0) { c.set(4 + (f - 1) * 2, 7, "4", -1); }
  c.rect(5, 15, 6, 1, "a", -1);
}
function signal(c, f) { // a rail signal on the platform: red while the slot is busy, green when it frees
  platform(c);
  c.rect(7, 8, 2, 8, "u", -1); c.rect(7, 8, 1, 8, "v", -1); c.rect(5, 14, 6, 2, "t", -1);
  c.rect(5, 2, 6, 7, "t", -1); box(c, 5, 2, 6, 7); c.rect(5, 1, 6, 1, "u", -1);
  c.rect(7, 3, 2, 2, f ? "e" : "j", -1); c.rect(7, 6, 2, 2, f ? "3" : "e", -1);
  c.set(7, f ? 6 : 3, f ? "4" : "7", -1);
  if (f) { c.set(4, 7, "4", -1); c.set(11, 6, "3", -1); } else { c.set(4, 3, "j", -1); c.set(11, 4, "j", -1); }
}
function canopy(c, part) { // corrugated steel station canopy with a glass skylight strip
  fillAll(c, "u");
  for (let x = 0; x < T; x += 3) { c.rect(x, 3, 1, 13, "t", -1); c.rect(x + 1, 3, 1, 13, "v", -1); }
  c.rect(0, 7, T, 2, "n", -1); c.rect(0, 7, T, 1, "o", -1); c.rect(0, 9, T, 1, "l", -1); // skylight
  c.rect(0, 0, T, 3, "e", -1); c.rect(0, 0, T, 1, "i", -1); c.rect(0, 2, T, 1, "k", -1);
  c.rect(0, 15, T, 1, "k", -1);
  if (part === "l") { c.rect(0, 0, 1, T, "k", -1); c.rect(1, 3, 1, 12, "t", -1); c.set(1, 0, "h", -1); }
  if (part === "r") { c.rect(15, 0, 1, T, "k", -1); c.rect(14, 3, 1, 12, "t", -1); c.set(14, 0, "h", -1); }
}
function tiledWall(c) { // cream station tiles above a brick dado
  fillAll(c, "w");
  for (let y = 3; y < 11; y += 3) c.rect(0, y, T, 1, "i", -1);
  for (let y = 0; y < 11; y += 3) for (let x = (y / 3) % 2 ? 2 : 0; x < T; x += 4) c.set(x, y + 1, "i", -1);
  c.rect(0, 11, T, 1, "3", -1); // cyan line band
  c.rect(0, 12, T, 4, "r", -1); c.rect(0, 12, T, 1, "s", -1);
  for (let x = 0; x < T; x += 4) c.set(x + 2, 14, "p", -1);
  c.rect(0, 15, T, 1, "p", -1);
}
function ticketWindow(c, f) { // ticket window glowing; the queue-number display ticks up
  tiledWall(c);
  c.rect(2, 1, 12, 10, "t", -1); c.rect(3, 2, 10, 6, f ? "1" : "y", -1);
  c.rect(3, 5, 10, 1, "z", -1); c.rect(7, 2, 1, 6, "t", -1); // counter and mullion
  c.rect(4, 8, 8, 2, "k", -1); // number display
  const digits = f ? [1, 0, 1] : [1, 1, 0];
  digits.forEach((d, i) => c.rect(5 + i * 2, 8, 1, 2, d ? "3" : "e", -1));
  box(c, 2, 1, 12, 10);
}
function slidingDoor(c, f) { // automatic glass doors with the K|V glyph: a cyan key column beside a magenta value column
  tiledWall(c);
  c.rect(2, 1, 12, 15, "t", -1); box(c, 2, 1, 12, 15);
  const gap = f ? 1 : 0; // the doors part a little
  c.rect(3, 2, 4 - gap, 13, "n", -1); c.rect(9 + gap, 2, 4 - gap, 13, "n", -1);
  c.rect(3, 2, 1, 13, "o", -1); c.rect(9 + gap, 2, 1, 13, "o", -1);
  c.rect(7 - gap, 2, 2 + gap * 2, 13, f ? "1" : "t", -1);
  for (let i = 0; i < 3; i++) { c.rect(4, 4 + i * 3, 2 - gap, 2, "3", -1); c.rect(10 + gap, 4 + i * 3, 2 - gap, 2, "6", -1); }
  c.set(4, 4, "4", -1); c.set(10 + gap, 4, "7", -1);
}
function specGate(c, f) { // speculative gate: a draft cart proposes three tokens; the verifier accepts two, rejects one
  platform(c);
  c.rect(0, 12, T, 1, "t", -1); c.rect(0, 13, T, 1, "h", -1); // a short rail
  for (let x = 1; x < T; x += 3) c.set(x, 14, "q", -1);
  // verifier arch on the right
  c.rect(12, 3, 3, 10, "u", -1); c.rect(12, 3, 1, 10, "v", -1); box(c, 11, 2, 5, 11);
  c.rect(12, 4, 3, 2, f ? "3" : "e", -1); c.rect(12, 7, 3, 2, f ? "j" : "e", -1);
  // the draft cart carries three token blocks; frame 1 has them checked
  const x0 = 1 + f;
  c.rect(x0, 9, 9, 3, "r", -1); c.rect(x0, 9, 9, 1, "s", -1); box(c, x0, 9, 9, 3);
  c.set(x0 + 1, 12, "k", -1); c.set(x0 + 7, 12, "k", -1); // wheels
  const tok = f ? ["3", "3", "j"] : ["w", "w", "w"];
  tok.forEach((ch, i) => { c.rect(x0 + 1 + i * 3, 6, 2, 3, ch, -1); box(c, x0 + i * 3, 5, 4, 5); c.set(x0 + 1 + i * 3, 6, f ? (ch === "j" ? "7" : "4") : "x", -1); });
}
function kvLockers(c) { // left-luggage lockers = the KV cache: key doors (cyan) above value doors (magenta), one row per token
  platform(c);
  c.rect(1, 3, 14, 12, "u", -1); box(c, 1, 3, 14, 12);
  for (let col = 0; col < 4; col++) for (let row = 0; row < 2; row++) {
    const x = 2 + col * 3, y = 4 + row * 5, filled = col < 3; // three tokens cached, one slot free
    c.rect(x, y, 3, 4, "t", -1); c.rect(x, y, 2, 3, filled ? (row ? "6" : "3") : "e", -1);
    if (filled) c.set(x, y, row ? "7" : "4", -1);
    c.set(x + 1, y + 2, filled ? "y" : "h", -1); // keyhole / tag
  }
  c.rect(1, 14, 14, 1, "t", -1);
}
function batchPad(c, f) { // arena pad: four lanes; a lane that finishes is refilled next tick (continuous batching)
  platform(c);
  c.rect(0, 1, 16, 14, "e", -1); box(c, 0, 1, 16, 14);
  // per lane: tokens generated so far, cycling with different lengths so lanes finish at different times
  const lens = [[3, 1, 4, 2], [4, 2, 1, 3], [1, 3, 2, 4]][f % 3];
  for (let lane = 0; lane < 4; lane++) {
    const y = 3 + lane * 3, fresh = lens[lane] === 1;
    c.rect(1, y, 2, 2, fresh ? "y" : "2", -1); c.set(1, y, fresh ? "1" : "3", -1); // lane head: amber = just admitted
    for (let k = 0; k < 4; k++) {
      const x = 4 + k * 3, on = k < lens[lane];
      c.rect(x, y, 2, 2, on ? "6" : "f", -1); c.set(x, y, on ? "7" : "h", -1);
    }
  }
}

const tiles = {
  grass: frames((c, f) => lawn(c, 1, f), 2),
  "grass-alt": frames((c, f) => lawn(c, 2, f, true), 2),
  flowers: frames(planter, 2),
  path: [tile(platform)],
  water: frames(canal, 4),
  shore: frames(quay, 4),
  "tree-top": frames(ginkgoTop, 2),
  "tree-trunk": [tile(ginkgoTrunk)],
  fence: [tile(railing)],
  sign: frames(departures, 6),
  lamp: frames(signal, 2),
  "roof-left": [tile((c) => canopy(c, "l"))],
  roof: [tile((c) => canopy(c, "c"))],
  "roof-right": [tile((c) => canopy(c, "r"))],
  wall: [tile(tiledWall)],
  window: frames(ticketWindow, 2),
  door: frames(slidingDoor, 2),
  statue: frames(specGate, 2),
  bench: [tile(kvLockers)],
  pad: frames(batchPad, 3),
};
const anims = { idle: tiles.grass, ...tiles };
const fps = Object.fromEntries(Object.keys(anims).map((k) => [k, k === "idle" ? 2 : anims[k].length >= 4 ? 4 : anims[k].length === 3 ? 3 : 2]));
writeFileSync("game/sprites/tiles/inference-interchange-tiles.ts", toModule({
  id: "inference-interchange-tiles", name: "INFERENCE INTERCHANGE TILES", exportName: "INFERENCE_INTERCHANGE_TILES", w: T, h: T, palette: PAL, fps, anims,
  doc: "Inference Interchange tileset, 16×16 opaque tiles (a rail interchange at dusk where a trained model is served: platform paving with a tactile edge, a neon-lit canal, golden ginkgo trees, steel railings and canopies, a departure board whose PREFILL row lights all at once while the DECODE row lights one cell per tick, left-luggage lockers that are the KV cache (key doors above value doors), a rail signal, a speculative-decoding gate where the verifier accepts two drafted tokens and rejects one, and a four-lane continuous-batching arena pad that refills a finished lane at once). `idle` is an alias of `grass`.",
  generator: "scripts/art/inference-interchange.mjs",
}));
console.log("wrote inference interchange tiles");
