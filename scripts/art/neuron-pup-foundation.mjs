// Generates game/sprites/creatures/neuron-pup-foundation{,-back}.ts
// Neuron-Pup, Foundation form: the final form, a tiny language model end to end.
// - Mantle: a scroll of corpus text draped over the shoulders (the Lore Corpus it learned from).
// - Ear tips: square ice-teal token tiles instead of round nodes (the tokenizer). On some frames
//   the two tiles on an ear tip fuse under a gold bracket: one BPE merge.
// - Belly: four probability bars over a four-token vocabulary and, under them, a row of generated
//   tokens. Each frame is one real autoregressive sampling step: the bars are
//   softmax(LOGITS[prev] / T), the chosen bar comes from inverse-CDF sampling with a seeded u,
//   and the chosen token is the next frame's context. Computed here, never typed.
// - Crest: the Transformer's three head gems now set in a gold circlet (heads kept, crowned).
// - Tail: four stacked block segments (one deeper than the Transformer) with the residual ribbon
//   and a star-shaped "sample" spark at the tip.
// - Back view: a dorsal stack of four blocks with the residual line, the scroll mantle across the
//   shoulders and the backs of the crown gems.
// The round head, ears and big tail stay, so it reads as the same pup fully grown. Original design.
import { writeFileSync } from "node:fs";
import { Canvas, toModule } from "./raster.mjs";

const W = 64;
const H = 64;

const palette = {
  k: "#160b26", // outline
  // dusk-violet fur ramp (dark -> light)
  a: "#22103a",
  b: "#45226e",
  c: "#6a3c9c",
  d: "#ad85da",
  // warm cream belly / scroll ramp
  e: "#b08a6a",
  f: "#d8b693",
  g: "#f2dcbc",
  h: "#fff4e2",
  // gold "sampling" ramp
  m: "#7a4c0e",
  n: "#c98d1c",
  o: "#ffd04d",
  p: "#fff5c4",
  // coral "sampled token" ramp
  u: "#8a2340",
  v: "#d9466a",
  y: "#ff8fa3",
  z: "#ffe2e8",
  // ice-teal "token" ramp (the Tundra's tokens)
  j: "#0f5f72",
  l: "#46c6d8",
  // face
  w: "#ffffff",
  i: "#140c2a", // pupil
  s: "#ffd98a", // iris tint (gold)
  r: "#ff7aa8", // cheek
  t: "#c24a78", // mouth inside
  x: "#ff4f6d", // KO marks
  q: "#fff1b0", // evolve aura
  "1": "#5a3f2c", // scroll text
};
const FUR = ["a", "b", "c", "d"];
const BELLY = ["e", "f", "g", "h"];
const GOLD = ["m", "n", "o", "p"];
const SKIP = new Set(["q", "p", "z", "o"]);

/**
 * A four-token bigram "language model": row = previous token, column = next-token logit.
 * Sampling uses temperature T and inverse-CDF with u from a seeded LCG.
 */
export const LOGITS = [
  [0.2, 1.6, 0.9, -0.5],
  [1.1, -0.3, 1.5, 0.4],
  [0.6, 0.8, -0.6, 1.7],
  [1.8, 0.1, 0.7, 0.3],
];
export const TEMPERATURE = 0.8;
export function softmax(row, T = 1) {
  const z = row.map((s) => s / T);
  const mx = Math.max(...z);
  const ex = z.map((s) => Math.exp(s - mx));
  const sum = ex.reduce((a, b) => a + b, 0);
  return ex.map((e) => e / sum);
}
/** Smallest index whose cumulative probability exceeds u (the Forge 15 rule). */
export function sampleFrom(probs, u) {
  let acc = 0;
  for (let k = 0; k < probs.length; k++) {
    acc += probs[k];
    if (u < acc) return k;
  }
  return probs.length - 1;
}
/** Park-Miller LCG in [0, 1), seeded: the frame sequence is reproducible. */
function lcg(seed) {
  let s = seed;
  return () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
}
/** Run `steps` sampling steps from token `start`; each step's distribution, u and choice. */
export function rollout(start, steps, seed = 20261203) {
  const rand = lcg(seed);
  const out = [];
  let prev = start;
  for (let t = 0; t < steps; t++) {
    const probs = softmax(LOGITS[prev], TEMPERATURE);
    const u = rand();
    const next = sampleFrom(probs, u);
    out.push({ prev, probs, u, next });
    prev = next;
  }
  return out;
}
const STEPS = rollout(0, 4);

/** Pose parameters; every animation frame is one of these. */
const base = {
  bx: 0, by: 0,
  hx: 0, hy: 0,
  squash: 0,
  tail: 0,
  eye: "open", // open | blink | hurt | dead | focus
  mouth: 0,
  ear: 0,
  glow: 0, // frame phase: the sampling step, the lit head, the merge
  scale: 1,
  aura: 0,
  orb: 0,
  paw: 0,
};

/** A square token tile on an ear tip; `merged` joins the pair under a gold bracket. */
function earTokens(c, nx, ny, sgn, merged) {
  const x0 = Math.round(nx - (sgn < 0 ? 4 : 1));
  const y0 = Math.round(ny - 2);
  if (merged) {
    c.rect(x0, y0, 6, 3, "l", c.nextPart());
    c.rect(x0, y0 + 2, 6, 1, "j", c.nextPart());
    c.line(x0, y0 - 1, x0 + 5, y0 - 1, "o", c.nextPart());
    c.set(x0, y0, "o");
    c.set(x0 + 5, y0, "o");
  } else {
    for (const dx of [0, 3]) {
      c.rect(x0 + dx, y0, 3, 3, "l", c.nextPart());
      c.set(x0 + dx + 2, y0 + 2, "j");
      c.set(x0 + dx, y0, "w");
    }
  }
}

function drawFront(p) {
  const c = new Canvas(W, H);
  const cx = 32 + p.bx;
  const S = p.scale;
  const sq = 1 - p.squash * 0.1;
  const by = 40 + p.by;
  const ground = 57;

  if (p.aura) {
    for (let k = 0; k < p.aura; k++) {
      const rr = 18 + k * 7;
      for (let a = 0; a < 360; a += 4) {
        const t = (a * Math.PI) / 180;
        const x = 32 + Math.cos(t) * (rr + 6);
        const y = 33 + Math.sin(t) * rr;
        if (k % 2 === 0 || a % 8 === 0) c.set(x, y, "q", c.nextPart());
      }
    }
  }

  // tail: four block segments, residual ribbon, star spark at the tip
  const swing = p.tail * 3;
  const tx0 = cx + 12 * S;
  const ty0 = by + 6;
  const seg = [
    [tx0 + 4, ty0 - 2],
    [tx0 + 7 + swing * 0.25, ty0 - 7],
    [tx0 + 8 + swing * 0.5, ty0 - 12],
    [tx0 + 6 + swing * 0.75, ty0 - 17],
  ];
  const tailPart = c.nextPart();
  c.ellipse(tx0, ty0, 3.4, 3.4, FUR, { part: tailPart });
  seg.forEach(([x, y]) => c.ellipse(x, y, 3.6, 2.8, FUR, { part: tailPart }));
  seg.forEach(([x, y], i) => c.line(x - 2, y + 1, x + 2, y + 1, i === p.glow % 4 ? "c" : "a", c.nextPart()));
  const tip = [seg[3][0] - 3, seg[3][1] - 4];
  for (let k = 0; k <= 28; k++) {
    const t = k / 28;
    const x = tx0 + 2 + (seg[2][0] + 4 - tx0) * Math.sin(t * Math.PI) + (tip[0] - tx0 - 2) * t;
    const y = ty0 - 1 + (tip[1] - ty0 + 1) * t;
    c.set(x, y, "o");
    c.set(x + 1, y, "n");
  }
  // four-point star spark (the sampled token leaving the model)
  const sp = 2 + (p.glow % 2);
  c.ellipse(tip[0], tip[1], 2.6, 2.6, GOLD, { bias: 0.2, part: c.nextPart() });
  for (let k = 1; k <= sp; k++) {
    c.set(tip[0] + 2 + k, tip[1], "o");
    c.set(tip[0] - 2 - k, tip[1], "o");
    c.set(tip[0], tip[1] - 2 - k, "o");
    c.set(tip[0], tip[1] + 2 + k, "o");
  }
  c.set(tip[0], tip[1], "p");

  // haunches and hind feet
  c.ellipse(cx - 16 * S, ground - 7, 6.5, 6, FUR, { part: c.nextPart() });
  c.ellipse(cx + 16 * S, ground - 7, 6.5, 6, FUR, { part: c.nextPart() });
  c.ellipse(cx - 14 * S, ground - 1.5, 6, 3.2, FUR, { bias: 0.1, part: c.nextPart() });
  c.ellipse(cx + 14 * S, ground - 1.5, 6, 3.2, FUR, { bias: 0.1, part: c.nextPart() });

  // body and belly
  c.ellipse(cx, by + 3, 15.5 * S, 15 * sq * S, FUR, { part: c.nextPart() });
  const bp = c.ellipse(cx, by + 6, 10.5 * S, 11 * sq * S, BELLY, { part: c.nextPart() });

  // belly: one sampling step. Top row = the tokens generated so far (the newest, just sampled,
  // in coral); below it the next-token probability bars, the sampled bar in coral.
  const step = STEPS[p.glow % STEPS.length];
  const shown = (p.glow % STEPS.length) + 1;
  const tky = by - 2;
  for (let k = 0; k < 4; k++) {
    const x = Math.round(cx - 7 + k * 4);
    if (k < shown) {
      const newest = k === shown - 1;
      c.rect(x, tky, 3, 3, newest ? "v" : "l", bp);
      c.set(x, tky, newest ? "z" : "w", bp);
      c.set(x + 2, tky + 2, newest ? "u" : "j", bp);
      c.line(x, tky + 3, x + 2, tky + 3, "e", bp);
    } else {
      c.rect(x, tky + 1, 3, 1, "f", bp);
    }
  }
  const barBase = by + 5;
  for (let k = 0; k < 4; k++) {
    const hgt = Math.max(1, Math.round(step.probs[k] * 7));
    const chosen = k === step.next;
    const x = Math.round(cx - 6 + k * 3);
    for (let yy = 0; yy < hgt; yy++) {
      c.set(x, barBase - yy, chosen ? "v" : "n", bp);
      c.set(x + 1, barBase - yy, chosen ? "y" : "o", bp);
    }
    c.set(x, barBase + 1, "e", bp);
    c.set(x + 1, barBase + 1, "e", bp);
  }
  // the u marker: where the seeded uniform draw landed on a 0-1 scale beside the bars
  for (let yy = 0; yy <= 5; yy++) c.set(cx - 8, barBase - yy, "e", bp);
  c.set(cx - 8, barBase - Math.round(step.u * 5), "v", bp);
  c.set(cx - 9, barBase - Math.round(step.u * 5), "v", bp);

  // corpus scroll mantle: a cream band over the shoulders with lines of tiny text
  const mantleY = by - 7;
  const mp = c.nextPart();
  c.ellipse(cx, mantleY, 15 * S, 4, BELLY, { part: mp, bias: 0.1 });
  c.decal((keep) => {
    for (let x = Math.floor(cx - 12); x <= cx + 12; x++) {
      if ((x * 7 + 3) % 5 === 0) continue; // word gaps
      if (keep(x, mantleY + 1)) c.set(x, mantleY + 1, "1", mp);
      if ((x * 3) % 7 !== 0 && keep(x, mantleY - 1)) c.set(x, mantleY - 1, "1", mp);
    }
  }, mp);
  // rolled ends of the scroll
  c.ellipse(cx - 15 * S, mantleY + 1, 2.4, 3.4, ["e", "e", "f", "g"], { part: c.nextPart() });
  c.ellipse(cx + 15 * S, mantleY + 1, 2.4, 3.4, ["e", "e", "f", "g"], { part: c.nextPart() });

  // front legs + paws
  const lift = p.paw;
  c.ellipse(cx - 8 * S, ground - 4 - lift * 4, 4.6, 6.5, FUR, { part: c.nextPart() });
  c.ellipse(cx + 8 * S, ground - 4, 4.6, 6.5, FUR, { part: c.nextPart() });
  c.ellipse(cx - 8 * S, ground - 1.2 - lift * 5, 5.2, 3, BELLY, { part: c.nextPart() });
  c.ellipse(cx + 8 * S, ground - 1.2, 5.2, 3, BELLY, { part: c.nextPart() });
  for (const sx of [-8 * S, 8 * S]) {
    const yy = ground - 1 - (sx < 0 ? lift * 5 : 0);
    c.set(cx + sx - 1, yy, "e", c.nextPart());
    c.set(cx + sx + 2, yy, "e", c.nextPart());
  }

  // head
  const hx = cx + p.hx;
  const hy = by - 18 + p.hy + p.squash * 1.2;
  const e = p.ear;
  for (const sgn of [-1, 1]) {
    const ex = hx + sgn * 13.5 * S;
    const ey = hy - 4 - e;
    c.ellipse(ex, ey, 4.8, 10, FUR, { angle: sgn * 0.38, part: c.nextPart() });
    c.ellipse(ex - sgn * 0.5, ey + 1.5, 2.4, 6, ["e", "f", "g"], { angle: sgn * 0.38, part: c.nextPart() });
    // the merge alternates ears: left on even frames, right on odd
    earTokens(c, ex + sgn * 3, ey - 9, sgn, (p.glow % 2 === 0) === sgn < 0);
  }
  c.ellipse(hx, hy, 15 * S, 13 * S, FUR, { part: c.nextPart() });
  c.ellipse(hx, hy + 6, 8 * S, 5.5 * S, BELLY, { part: c.nextPart() });

  // crown: a gold circlet with the three head gems; the lit gem cycles
  for (let x = -7; x <= 7; x++) {
    const yy = hy - 8 + Math.round((x * x) / 18);
    c.set(hx + x, yy, Math.abs(x) % 3 === 0 ? "o" : "n", c.nextPart());
  }
  const lit = p.glow % 3;
  [[-5, -10], [0, -13], [5, -10]].forEach(([dx, dy], i) => {
    const gx = hx + dx;
    const gy = hy + dy;
    c.ellipse(gx, gy, 2.4, 2.8, i === lit ? ["u", "v", "y", "z"] : ["m", "m", "n", "n"], { bias: i === lit ? 0.2 : 0, part: c.nextPart() });
    c.set(gx - 1, gy - 1, i === lit ? "z" : "o", c.nextPart());
  });

  // eyes
  const ey = hy - 1;
  for (const sgn of [-1, 1]) {
    const ex = hx + sgn * 7 * S;
    const l = sgn < 0;
    if (p.eye === "open" || p.eye === "focus") {
      c.disc(ex, ey, 4.4, 5.4, "k");
      c.disc(ex, ey, 3.6, 4.6, "w");
      c.disc(ex + (p.eye === "focus" ? -sgn * 0.5 : 0), ey + 0.5, 2.5, 3.4, "i");
      c.disc(ex + (p.eye === "focus" ? -sgn * 0.5 : 0), ey + 2, 1.7, 1.5, "s");
      c.disc(ex - 1, ey - 1.5, 1, 1, "w");
      if (p.eye === "focus") c.line(ex - 4, ey - 6 + (l ? 1 : 0), ex + 4, ey - 6 + (l ? 0 : 1), "k");
    } else if (p.eye === "blink") {
      c.line(ex - 3, ey + 1, ex + 3, ey + 1, "k");
      c.line(ex - 3, ey + 2, ex + 3, ey + 2, "a");
    } else if (p.eye === "hurt") {
      c.line(ex - 3 * sgn, ey - 3, ex + 2 * sgn, ey, "k");
      c.line(ex - 3 * sgn, ey + 3, ex + 2 * sgn, ey, "k");
      c.line(ex - 3 * sgn, ey - 4, ex + 1 * sgn, ey - 1, "k");
    } else if (p.eye === "dead") {
      c.line(ex - 3, ey - 3, ex + 3, ey + 3, "x");
      c.line(ex - 3, ey + 3, ex + 3, ey - 3, "x");
    }
    if (p.eye !== "dead") c.disc(ex + sgn * 2.5, ey + 6, 2.2, 1.4, "r");
  }
  // nose + mouth
  c.ellipse(hx, hy + 4.5, 2.6, 1.8, ["k", "k", "a"], { part: c.nextPart() });
  c.set(hx - 1, hy + 3.5, "w", c.nextPart());
  if (p.mouth === 1) {
    c.line(hx - 4, hy + 8, hx - 2, hy + 9, "k");
    c.line(hx - 1, hy + 9, hx + 1, hy + 9, "k");
    c.line(hx + 2, hy + 9, hx + 4, hy + 8, "k");
    c.set(hx, hy + 7, "k");
  } else if (p.mouth === 2) {
    c.ellipse(hx, hy + 9.5, 4.2, 3.4, ["k", "k", "t"], { bias: 0.3, part: c.nextPart() });
    c.disc(hx, hy + 11, 2.4, 1.3, "r");
    c.set(hx - 3, hy + 7, "w");
    c.set(hx + 3, hy + 7, "w");
  } else {
    c.line(hx - 3, hy + 8, hx - 1, hy + 9, "k");
    c.line(hx, hy + 9, hx + 3, hy + 8, "k");
    c.set(hx, hy + 7, "k");
  }
  if (p.eye === "dead") c.disc(hx + 3, hy + 11, 2.2, 1.6, "r");

  // attack: a stream of generated tokens pours from a gold orb, one more token per frame
  if (p.orb) {
    const ox = hx - 10;
    const oy = hy + 18;
    const r = Math.min(4, p.orb);
    c.ellipse(ox, oy, r, r, GOLD, { bias: 0.3, part: c.nextPart() });
    c.disc(ox - r * 0.3, oy - r * 0.3, Math.max(1, r * 0.3), Math.max(1, r * 0.3), "p");
    const n = Math.max(0, p.orb - 1);
    for (let k = 0; k < n; k++) {
      const x = ox - r - 4 - k * 4;
      const y = oy - 3 - k * 2;
      c.rect(Math.round(x), Math.round(y), 3, 3, k === n - 1 ? "v" : "l", c.nextPart());
      c.set(Math.round(x), Math.round(y), k === n - 1 ? "z" : "w");
    }
  }

  c.outline("k", "a", SKIP);
  return c.rows();
}

function drawBack(p) {
  const c = new Canvas(W, H);
  const cx = 32 + p.bx;
  const by = 43 + p.by;
  const ground = 58;
  const S = p.scale;
  const sq = 1 - p.squash * 0.1;

  c.ellipse(cx - 15 * S, ground - 6, 7, 6.5, FUR, { part: c.nextPart() });
  c.ellipse(cx + 15 * S, ground - 6, 7, 6.5, FUR, { part: c.nextPart() });
  c.ellipse(cx - 13 * S, ground - 1.5, 6, 3.2, FUR, { bias: 0.1, part: c.nextPart() });
  c.ellipse(cx + 13 * S, ground - 1.5, 6, 3.2, FUR, { bias: 0.1, part: c.nextPart() });
  c.ellipse(cx, by, 16.5 * S, 15 * sq * S, FUR, { part: c.nextPart() });

  // dorsal stack: four blocks with the residual line; the active block lights in turn
  const active = p.glow % 4;
  for (let i = 0; i < 4; i++) {
    const yy = by - 2 + i * 4;
    const col = i === active ? ["u", "v", "y", "z"] : ["j", "j", "l", "l"];
    c.ellipse(cx - 1, yy, 4.2, 2, col, { bias: 0.1, part: c.nextPart() });
    c.set(cx - 3, yy - 1, i === active ? "z" : "w", c.nextPart());
  }
  for (let yy = by - 5; yy <= by + 13; yy++) c.set(cx + 5, yy, "o");
  for (let i = 0; i < 4; i++) {
    const yy = by - 2 + i * 4;
    c.set(cx + 4, yy, "n");
    c.set(cx + 6, yy, "n");
  }

  // tail: segmented, ribbon on the outer edge, star spark at the tip
  const swing = p.tail * 4;
  const tp = c.nextPart();
  const pts = [
    [cx + 6, by + 10],
    [cx + 12, by + 7],
    [cx + 17 + swing * 0.3, by + 1],
    [cx + 19 + swing * 0.7, by - 5],
    [cx + 18 + swing, by - 11],
  ];
  pts.forEach(([x, y], i) => c.ellipse(x, y, 3.8 - i * 0.35, 3.8 - i * 0.35, FUR, { part: tp }));
  for (let k = 0; k < 4; k++) c.line(pts[k][0] + 3, pts[k][1] - 1, pts[k + 1][0] + 3, pts[k + 1][1] - 1, "o");
  const st = [pts[4][0] + 1, pts[4][1] - 4];
  c.ellipse(st[0], st[1], 2.6, 2.6, GOLD, { bias: 0.2, part: c.nextPart() });
  for (let k = 1; k <= 2 + (p.glow % 2); k++) {
    c.set(st[0] + 2 + k, st[1], "o");
    c.set(st[0] - 2 - k, st[1], "o");
    c.set(st[0], st[1] - 2 - k, "o");
  }

  // head (back)
  const hx = cx + p.hx;
  const hy = by - 20 + p.hy;
  for (const sgn of [-1, 1]) {
    const ex = hx + sgn * 13.5 * S;
    const ey = hy - 4 - p.ear;
    c.ellipse(ex, ey, 4.8, 10, FUR, { angle: sgn * 0.38, part: c.nextPart() });
    c.ellipse(ex + sgn * 0.5, ey + 1, 2.2, 5.5, ["a", "b", "c"], { angle: sgn * 0.38, part: c.nextPart() });
    earTokens(c, ex + sgn * 3, ey - 9, sgn, (p.glow % 2 === 0) === sgn < 0);
  }
  c.ellipse(hx, hy, 15 * S, 13 * S, FUR, { part: c.nextPart() });
  const lit = p.glow % 3;
  [[-5, -11], [0, -13], [5, -11]].forEach(([dx, dy], i) => {
    c.ellipse(hx + dx, hy + dy, 2.2, 2.2, i === lit ? ["u", "v", "y", "z"] : ["m", "m", "n", "n"], { part: c.nextPart() });
  });
  for (let x = -7; x <= 7; x++) c.set(hx + x, hy - 9 + Math.round((x * x) / 18), Math.abs(x) % 3 === 0 ? "o" : "n", c.nextPart());
  c.line(hx, hy - 6, hx, hy + 5, "b");

  // the scroll mantle across the shoulders (drawn over the neck)
  const my = hy + 12;
  const mp = c.nextPart();
  c.ellipse(cx, my, 16 * S, 4, BELLY, { part: mp, bias: 0.1 });
  c.decal((keep) => {
    for (let x = Math.floor(cx - 13); x <= cx + 13; x++) {
      if ((x * 7 + 3) % 5 === 0) continue;
      if (keep(x, my)) c.set(x, my, "1", mp);
    }
  }, mp);
  c.ellipse(cx - 16 * S, my + 1, 2.4, 3.4, ["e", "e", "f", "g"], { part: c.nextPart() });
  c.ellipse(cx + 16 * S, my + 1, 2.4, 3.4, ["e", "e", "f", "g"], { part: c.nextPart() });

  if (p.eye === "dead") {
    c.line(hx - 4, hy - 1, hx + 4, hy + 5, "x");
    c.line(hx - 4, hy + 5, hx + 4, hy - 1, "x");
  }
  if (p.orb) {
    const ox = hx;
    const oy = hy - 22;
    c.ellipse(ox, oy, p.orb, p.orb, GOLD, { bias: 0.3, part: c.nextPart() });
    for (let k = 0; k < 3; k++) c.rect(Math.round(ox - 7 + k * 5), Math.round(oy - p.orb - 5 - (k % 2) * 2), 3, 3, k === 2 ? "v" : "l", c.nextPart());
  }
  c.outline("k", "a", SKIP);
  return c.rows();
}

const P = (o) => ({ ...base, ...o });

function front() {
  return {
    idle: [
      P({ tail: -0.5, mouth: 1, glow: 0 }),
      P({ hy: 1, tail: 0, mouth: 1, glow: 1 }),
      P({ by: 1, hy: 1, tail: 0.5, mouth: 1, glow: 2, ear: -1 }),
      P({ tail: 0, eye: "blink", mouth: 1, glow: 3 }),
    ].map(drawFront),
    attack: [
      P({ by: 2, hy: 1, squash: 1.5, eye: "focus", glow: 0, ear: -1, tail: 0.4 }),
      P({ by: 2, hy: 2, squash: 2, eye: "focus", mouth: 2, glow: 1, orb: 2, ear: -2 }),
      P({ scale: 1.03, eye: "focus", mouth: 2, glow: 2, orb: 3, ear: 2, paw: 1 }),
      P({ by: -1, hy: -1, scale: 1.05, eye: "focus", mouth: 2, glow: 3, orb: 5, ear: 3, paw: 1, tail: -0.7 }),
      P({ eye: "open", mouth: 1, glow: 0 }),
    ].map(drawFront),
    hurt: [
      P({ bx: -2, by: 1, squash: 1, eye: "hurt", mouth: 2, ear: -2, tail: 0.8 }),
      P({ bx: 2, squash: 0.5, eye: "hurt", mouth: 2, ear: -2, tail: -0.6 }),
      P({ by: 1, squash: 1, eye: "hurt", ear: -1 }),
    ].map(drawFront),
    faint: [
      P({ by: 2, squash: 2, eye: "hurt", mouth: 2, ear: -2 }),
      P({ by: 5, squash: 3.5, eye: "dead", mouth: 2, ear: -3, hy: 2 }),
      P({ by: 7, squash: 5, eye: "dead", mouth: 2, ear: -3, hy: 3 }),
      P({ by: 8, squash: 6, eye: "dead", mouth: 2, ear: -4, hy: 4 }),
    ].map(drawFront),
    evolve: [
      P({ aura: 1, glow: 0, eye: "focus" }),
      P({ aura: 2, glow: 1, eye: "focus", mouth: 1, ear: 2 }),
      P({ aura: 3, glow: 2, eye: "focus", mouth: 1, ear: 3, scale: 1.03 }),
      P({ aura: 2, glow: 3, mouth: 1, ear: 1 }),
    ].map(drawFront),
  };
}

function back() {
  return {
    idle: [P({ tail: -0.5 }), P({ hy: 1, glow: 1 }), P({ by: 1, hy: 1, tail: 0.5, glow: 2, ear: -1 }), P({ glow: 3 })].map(drawBack),
    attack: [
      P({ by: 2, squash: 2, ear: -2 }),
      P({ by: -2, scale: 1.04, ear: 2, glow: 2, orb: 3, tail: 0.8 }),
      P({ glow: 1 }),
    ].map(drawBack),
    hurt: [P({ bx: 2, squash: 1, ear: -2, tail: 0.8 }), P({ bx: -2, squash: 0.5, ear: -2 })].map(drawBack),
    faint: [P({ by: 3, squash: 2.5, ear: -2 }), P({ by: 6, squash: 4.5, ear: -3, eye: "dead" }), P({ by: 8, squash: 6, ear: -4, eye: "dead" })].map(drawBack),
  };
}

if (process.argv[1] && process.argv[1].endsWith("neuron-pup-foundation.mjs")) {
  const out = "game/sprites/creatures/";
  writeFileSync(
    out + "neuron-pup-foundation.ts",
    toModule({
      id: "neuron-pup-foundation",
      name: "NEURON-PUP",
      doc: "Neuron-Pup, Foundation form (final). Front view, 64×64. Dusk-violet fur; a corpus scroll mantle; ice-teal token tiles on the ear tips that fuse in a BPE merge; a belly showing one real sampling step per frame (next-token probability bars at temperature 0.8, the sampled bar in coral, the generated tokens below); the three head gems set in a gold circlet; a four-block tail with the residual ribbon and a sample spark.",
      exportName: "NEURON_PUP_FOUNDATION",
      w: W,
      h: H,
      palette,
      fps: { idle: 4, attack: 7, hurt: 8, faint: 5, evolve: 5 },
      anims: front(),
      generator: "scripts/art/neuron-pup-foundation.mjs",
    }),
  );
  writeFileSync(
    out + "neuron-pup-foundation-back.ts",
    toModule({
      id: "neuron-pup-foundation-back",
      name: "NEURON-PUP",
      doc: "Neuron-Pup, Foundation form. Back view (player's side in battle), 64×64. A dorsal stack of four blocks with the residual line, the corpus scroll across the shoulders and a crowned head.",
      exportName: "NEURON_PUP_FOUNDATION_BACK",
      w: W,
      h: H,
      palette,
      fps: { idle: 4, attack: 7, hurt: 8, faint: 5 },
      anims: back(),
      generator: "scripts/art/neuron-pup-foundation.mjs",
    }),
  );
  console.log("wrote neuron-pup foundation sprites");
}
