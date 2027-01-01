/** Battle stage drawing (canvas 2D, nearest-neighbour). Pure function of a `StageFx` snapshot; browser only. */
import { frameToRGBA, type SpriteDef } from "@/game/sprites/pixel";

export const STAGE_W = 240;
export const STAGE_H = 128;

export interface StageFx {
  t: number; // seconds since mount
  /** Seconds since the last player attack / foe counter / foe faint (negative = never). */
  attackAt: number;
  hurtAt: number;
  foeHitAt: number;
  foeHp: number; // 0..1
  playerHp: number; // 0..1
  foeDown: boolean;
  playerDown: boolean;
  shake: number;
  floaters: { text: string; x: number; y: number; age: number; color: string }[];
}

const cache = new Map<string, HTMLCanvasElement>();
type Tint = "none" | "white" | "noise";

function sprite(def: SpriteDef, anim: string, i: number, tint: Tint): HTMLCanvasElement {
  const frames = def.anims[anim] ?? def.anims.idle;
  const idx = ((i % frames.length) + frames.length) % frames.length;
  const key = `${def.id}:${anim}:${idx}:${tint}`;
  let c = cache.get(key);
  if (!c) {
    c = document.createElement("canvas");
    c.width = def.w;
    c.height = def.h;
    const recolor =
      tint === "white" ? (): [number, number, number] => [255, 255, 255]
      : tint === "noise" ? ([r, g, b]: [number, number, number]): [number, number, number] => {
          const l = (r + g + b) / 3;
          return [Math.min(255, l * 0.9 + 70), l * 0.45, Math.min(255, l * 1.05 + 40)];
        }
      : undefined;
    c.getContext("2d")!.putImageData(new ImageData(frameToRGBA(def, frames[idx], recolor) as Uint8ClampedArray<ArrayBuffer>, def.w, def.h), 0, 0);
    cache.set(key, c);
  }
  return c;
}

const frameFor = (def: SpriteDef, anim: string, t: number) => Math.floor(t * (def.fps?.[anim] ?? 6));

export type StageTheme = "grid" | "vale" | "gorge" | "peaks" | "grove" | "market" | "nest" | "caverns" | "rapids" | "atoll" | "tundra" | "peaks-pretrain" | "terraces" | "interchange" | "plaza" | "reef";

/** Vector Vale: a twilight meadow of crystals over a lattice floor, with slowly turning basis axes on the horizon. */
function valeBackdrop(g: CanvasRenderingContext2D, t: number) {
  const sky = g.createLinearGradient(0, 0, 0, 78);
  sky.addColorStop(0, "#1b1040");
  sky.addColorStop(0.55, "#4a2a7a");
  sky.addColorStop(1, "#b0507e");
  g.fillStyle = sky;
  g.fillRect(0, 0, STAGE_W, STAGE_H);
  // twinkling stars
  for (let i = 0; i < 26; i++) {
    g.globalAlpha = 0.3 + 0.5 * Math.abs(Math.sin(t * 1.5 + i * 1.7));
    g.fillStyle = i % 4 === 0 ? "#ffd9a0" : "#e8e0ff";
    g.fillRect((i * 47) % STAGE_W, 4 + ((i * 23) % 40), 1, 1);
  }
  g.globalAlpha = 1;
  // a big pale moon with a basis cross that slowly turns
  g.fillStyle = "#f3e6ff";
  g.beginPath();
  g.arc(50, 30, 15, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#d8c4f2";
  g.beginPath();
  g.arc(45, 26, 5, 0, Math.PI * 2);
  g.fill();
  const a = t * 0.35;
  g.lineWidth = 2;
  g.strokeStyle = "#f2b84b";
  g.beginPath();
  g.moveTo(50, 30);
  g.lineTo(50 + Math.cos(a) * 22, 30 + Math.sin(a) * 22);
  g.stroke();
  g.strokeStyle = "#ff7aa8";
  g.beginPath();
  g.moveTo(50, 30);
  g.lineTo(50 + Math.cos(a + 1.2) * 22, 30 + Math.sin(a + 1.2) * 22);
  g.stroke();
  g.lineWidth = 1;
  // distant crystal ridge
  for (let i = 0; i < 12; i++) {
    const bx = i * 22 - 6;
    const h = 12 + ((i * 11) % 7) * 4;
    g.fillStyle = "#2b1a56";
    g.beginPath();
    g.moveTo(bx, 78);
    g.lineTo(bx + 5, 78 - h);
    g.lineTo(bx + 11, 78 - h * 0.7);
    g.lineTo(bx + 18, 78);
    g.fill();
    g.fillStyle = "#6a4cc0";
    g.fillRect(bx + 5, 78 - h, 1, h - 4);
  }
  // meadow floor with lattice lines
  const floor = g.createLinearGradient(0, 78, 0, STAGE_H);
  floor.addColorStop(0, "#26406a");
  floor.addColorStop(1, "#0f1d3c");
  g.fillStyle = floor;
  g.fillRect(0, 78, STAGE_W, STAGE_H - 78);
  g.strokeStyle = "rgba(242,184,75,0.35)";
  for (let i = -6; i <= 14; i++) {
    g.beginPath();
    g.moveTo(STAGE_W / 2 + (i - 4) * 10, 78);
    g.lineTo(STAGE_W / 2 + (i - 4) * 34, STAGE_H);
    g.stroke();
  }
  g.strokeStyle = "rgba(255,122,168,0.35)";
  for (let k = 0; k < 5; k++) {
    const y = 78 + (k * k * 2.2 + 4 + ((t * 5) % 4));
    if (y < STAGE_H) g.fillRect(0, Math.floor(y), STAGE_W, 1);
  }
  // glow-bells swaying on the horizon
  for (let i = 0; i < 9; i++) {
    const x = 8 + i * 27;
    const sway = Math.round(Math.sin(t * 2 + i) * 1);
    g.fillStyle = "#3d7a5a";
    g.fillRect(x, 74, 1, 5);
    g.fillStyle = i % 2 ? "#7be0ff" : "#ffd36e";
    g.fillRect(x - 1 + sway, 72, 3, 3);
  }
}

/** Gradient Gorge: a dusk canyon with layered contour-etched cliffs, a meltwater stream and a ball rolling down a slope. */
function gorgeBackdrop(g: CanvasRenderingContext2D, t: number) {
  const sky = g.createLinearGradient(0, 0, 0, 70);
  sky.addColorStop(0, "#3a1e3a");
  sky.addColorStop(0.5, "#b0503a");
  sky.addColorStop(1, "#f4a85a");
  g.fillStyle = sky;
  g.fillRect(0, 0, STAGE_W, STAGE_H);
  // low sun with a halo
  g.fillStyle = "rgba(255,226,150,0.25)";
  g.beginPath();
  g.arc(172, 58, 24, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#ffe29a";
  g.beginPath();
  g.arc(172, 58, 12, 0, Math.PI * 2);
  g.fill();
  // three cliff layers, far to near; each has stepped, contour-like edges
  const layers: [string, string, number, number][] = [
    ["#6a3450", "#8a4a60", 44, 3],
    ["#7a3a30", "#a05a3c", 54, 5],
    ["#5a2a24", "#8a4a30", 64, 7],
  ];
  layers.forEach(([dark, light, base, amp], li) => {
    g.fillStyle = dark;
    g.fillRect(0, base, STAGE_W, 80 - base);
    for (let x = 0; x < STAGE_W; x += 4) {
      const h = Math.floor(amp * (0.5 + 0.5 * Math.sin(x * 0.045 + li * 2.1) * Math.cos(x * 0.021 + li)));
      g.fillRect(x, base - h, 4, h);
      g.fillStyle = light;
      g.fillRect(x, base - h, 4, 1);
      g.fillStyle = dark;
    }
  });
  // descent arrows etched into the far wall
  g.fillStyle = "rgba(124,240,160,0.55)";
  for (let i = 0; i < 4; i++) {
    const x = 20 + i * 54;
    g.fillRect(x, 46, 1, 6);
    g.fillRect(x - 2, 50, 5, 1);
    g.fillRect(x - 1, 51, 3, 1);
  }
  // canyon floor with contour rings
  const floor = g.createLinearGradient(0, 78, 0, STAGE_H);
  floor.addColorStop(0, "#9a5a34");
  floor.addColorStop(1, "#4a2418");
  g.fillStyle = floor;
  g.fillRect(0, 78, STAGE_W, STAGE_H - 78);
  g.strokeStyle = "rgba(255,200,120,0.28)";
  for (let k = 1; k <= 4; k++) {
    g.beginPath();
    g.ellipse(STAGE_W / 2, 118, k * 34, k * 8, 0, 0, Math.PI * 2);
    g.stroke();
  }
  // meltwater stream shimmering along the back of the floor
  g.fillStyle = "#1f7a86";
  g.fillRect(0, 76, STAGE_W, 5);
  for (let x = 0; x < STAGE_W; x += 8) {
    g.fillStyle = (Math.floor(t * 4) + x / 8) % 3 === 0 ? "#c8f6f0" : "#4cc0c0";
    g.fillRect(x + ((x / 8) % 2) * 3, 77 + (x / 8) % 2, 3, 1);
  }
  // a glowing ball rolling down a bowl-shaped slope on the horizon, looping
  const p = (t * 0.35) % 1;
  const bx = 118 + (p - 0.5) * 70;
  const by = 52 + Math.pow((p - 0.5) * 2, 2) * -8 + 10;
  g.fillStyle = "#ff7a3a";
  g.fillRect(Math.round(bx) - 2, Math.round(by) - 2, 4, 4);
  g.fillStyle = "#ffd9a0";
  g.fillRect(Math.round(bx) - 1, Math.round(by) - 2, 2, 1);
}

/** Probability Peaks: a cold dawn over snow ridges, a bell-curve mountain with sigma bands, drifting dice-pip snow. */
function peaksBackdrop(g: CanvasRenderingContext2D, t: number) {
  const sky = g.createLinearGradient(0, 0, 0, 72);
  sky.addColorStop(0, "#1c2a5a");
  sky.addColorStop(0.6, "#6a7ac0");
  sky.addColorStop(1, "#f0b8c8");
  g.fillStyle = sky;
  g.fillRect(0, 0, STAGE_W, STAGE_H);
  // faint stars
  g.fillStyle = "rgba(255,255,255,0.7)";
  for (const [x, y] of [[20, 8], [58, 16], [96, 6], [150, 12], [204, 9], [226, 20]]) g.fillRect(x, y + ((Math.floor(t * 2) + x) % 3 === 0 ? 1 : 0), 1, 1);
  // far jagged ridge
  g.fillStyle = "#8a9ad0";
  for (let x = 0; x < STAGE_W; x += 4) {
    const h = 10 + 8 * Math.abs(Math.sin(x * 0.05)) + 4 * Math.abs(Math.sin(x * 0.17));
    g.fillRect(x, 66 - h, 4, h);
  }
  // the bell-curve mountain: height follows exp(-z^2/2), banded at 1, 2 and 3 sigma
  const cx = 120;
  for (let x = 0; x < STAGE_W; x += 2) {
    const z = (x - cx) / 38;
    const h = Math.round(38 * Math.exp(-0.5 * z * z));
    const band = Math.abs(z) < 1 ? 0 : Math.abs(z) < 2 ? 1 : 2;
    g.fillStyle = ["#e8f0ff", "#b8c8ec", "#8a9cd0"][band];
    g.fillRect(x, 74 - h, 2, h);
    g.fillStyle = "#ffffff";
    g.fillRect(x, 74 - h, 2, 1);
  }
  // sigma band ticks and the mean line
  g.fillStyle = "rgba(60,80,140,0.55)";
  for (const k of [-2, -1, 1, 2]) g.fillRect(cx + k * 38, 62, 1, 12);
  g.fillStyle = "#ff5ad0";
  g.fillRect(cx, 34, 1, 40);
  g.fillRect(cx - 2, 33, 5, 1);
  // snowfield floor with a pale lattice of drifts
  const floor = g.createLinearGradient(0, 74, 0, STAGE_H);
  floor.addColorStop(0, "#dfe8fa");
  floor.addColorStop(1, "#8a9ac4");
  g.fillStyle = floor;
  g.fillRect(0, 74, STAGE_W, STAGE_H - 74);
  g.strokeStyle = "rgba(90,110,170,0.35)";
  for (let k = 1; k <= 4; k++) {
    g.beginPath();
    g.ellipse(STAGE_W / 2, 120, k * 34, k * 8, 0, 0, Math.PI * 2);
    g.stroke();
  }
  // glacial stream along the back of the floor
  g.fillStyle = "#3a8ac0";
  g.fillRect(0, 74, STAGE_W, 4);
  for (let x = 0; x < STAGE_W; x += 8) {
    g.fillStyle = (Math.floor(t * 4) + x / 8) % 3 === 0 ? "#e0f6ff" : "#7ac0e8";
    g.fillRect(x + ((x / 8) % 2) * 3, 75, 3, 1);
  }
  // drifting "snow" that are tiny dice pips
  g.fillStyle = "#ffffff";
  for (let i = 0; i < 18; i++) {
    const x = (i * 53 + t * (8 + (i % 4) * 3)) % STAGE_W;
    const y = (i * 37 + t * (10 + (i % 3) * 4)) % STAGE_H;
    g.fillRect(Math.floor(x), Math.floor(y), 1, 1);
    if (i % 5 === 0) g.fillRect(Math.floor(x) + 2, Math.floor(y) + 2, 1, 1);
  }
}

/** Classic Grove: a dappled-green glade; a decision-tree canopy forks overhead, scatter-plot clusters dot the moss, a dashed boundary line cuts the floor. */
function groveBackdrop(g: CanvasRenderingContext2D, t: number) {
  const sky = g.createLinearGradient(0, 0, 0, 72);
  sky.addColorStop(0, "#9ad8b8");
  sky.addColorStop(1, "#e6f4c0");
  g.fillStyle = sky;
  g.fillRect(0, 0, STAGE_W, STAGE_H);
  // distant tree line
  g.fillStyle = "#6aa86a";
  for (let x = 0; x < STAGE_W; x += 6) {
    const h = 14 + 8 * Math.abs(Math.sin(x * 0.07)) + 5 * Math.abs(Math.sin(x * 0.21));
    g.fillRect(x, 68 - h, 6, h);
  }
  // a big decision tree: trunk, root split, two children, four leaves
  const cx = 120;
  g.strokeStyle = "#5a3a1c";
  g.lineWidth = 3;
  const seg = (x1: number, y1: number, x2: number, y2: number) => {
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  };
  seg(cx, 74, cx, 44);
  seg(cx, 44, cx - 34, 28);
  seg(cx, 44, cx + 34, 28);
  g.lineWidth = 2;
  for (const dx of [-34, 34]) {
    seg(cx + dx, 28, cx + dx - 16, 14);
    seg(cx + dx, 28, cx + dx + 16, 14);
  }
  // nodes (the root blinks) and class-coloured leaf clusters
  const blink = Math.floor(t * 2) % 4 === 0;
  g.fillStyle = blink ? "#fff3a0" : "#ffe14a";
  g.fillRect(cx - 3, 41, 7, 7);
  g.fillRect(cx - 37, 25, 6, 6);
  g.fillRect(cx + 31, 25, 6, 6);
  const leaf = ["#22b8c8", "#e8409a", "#e8409a", "#22b8c8"];
  [-50, -18, 18, 50].forEach((dx, i) => {
    g.fillStyle = "#3e8a46";
    g.beginPath();
    g.ellipse(cx + dx, 12, 11, 8, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = leaf[i];
    for (const [ox, oy] of [[-4, -2], [3, 0], [-1, 3], [5, -4]]) g.fillRect(cx + dx + ox, 12 + oy, 2, 2);
  });
  // mossy floor
  const floor = g.createLinearGradient(0, 74, 0, STAGE_H);
  floor.addColorStop(0, "#9ad06a");
  floor.addColorStop(1, "#4a8a44");
  g.fillStyle = floor;
  g.fillRect(0, 74, STAGE_W, STAGE_H - 74);
  // scatter-plot clusters on the moss (cyan vs magenta), and a dashed decision boundary
  const pts: [number, number, number][] = [[24, 90, 0], [34, 96, 0], [18, 102, 0], [44, 108, 0], [30, 116, 0], [200, 92, 1], [214, 100, 1], [226, 90, 1], [206, 112, 1], [220, 118, 1], [190, 104, 1]];
  for (const [x, y, c] of pts) {
    g.fillStyle = c ? "#e8409a" : "#22b8c8";
    g.fillRect(x, y, 3, 3);
    g.fillStyle = "rgba(255,255,255,0.6)";
    g.fillRect(x, y, 1, 1);
  }
  g.fillStyle = "rgba(255,255,255,0.7)";
  for (let y = 76; y < STAGE_H; y += 6) g.fillRect(cx - 1 + Math.round((y - 76) * 0.04), y, 2, 3);
  // drifting leaves
  for (let i = 0; i < 12; i++) {
    const x = (i * 61 + t * (6 + (i % 4) * 2)) % STAGE_W;
    const y = (i * 41 + t * (9 + (i % 3) * 3)) % STAGE_H;
    g.fillStyle = i % 2 ? "#c8e870" : "#f0c050";
    g.fillRect(Math.floor(x), Math.floor(y), 2, 1);
  }
}

/** Metric Market: a sandstone bazaar at dusk; striped awnings, a canal, a giant ROC signboard whose operating point slides, a threshold dial and a confusion-matrix mosaic floor. */
function marketBackdrop(g: CanvasRenderingContext2D, t: number) {
  const sky = g.createLinearGradient(0, 0, 0, 72);
  sky.addColorStop(0, "#f2b27a");
  sky.addColorStop(1, "#fbe3b4");
  g.fillStyle = sky;
  g.fillRect(0, 0, STAGE_W, STAGE_H);
  // skyline of stalls with violet / cream striped awnings
  for (let i = 0; i < 6; i++) {
    const x = i * 42 - 6;
    g.fillStyle = "#c9a074";
    g.fillRect(x, 44 + (i % 2) * 4, 38, 30);
    for (let s = 0; s < 6; s++) {
      g.fillStyle = s % 2 ? "#f6eed4" : "#7a4cc0";
      g.fillRect(x + s * 6.5, 40 + (i % 2) * 4, 6.5, 9);
    }
    g.fillStyle = "#6a4a80";
    g.fillRect(x + 6, 56 + (i % 2) * 4, 8, 14);
  }
  // ROC signboard: axes, a bowed curve and a sliding operating point
  const bx = 92, by = 6;
  g.fillStyle = "#5a3a2c";
  g.fillRect(bx + 22, by + 44, 4, 24);
  g.fillStyle = "#fff6dc";
  g.fillRect(bx, by, 48, 44);
  g.strokeStyle = "#2a2240";
  g.lineWidth = 1;
  g.strokeRect(bx + 0.5, by + 0.5, 47, 43);
  g.beginPath();
  g.moveTo(bx + 6, by + 38);
  g.lineTo(bx + 6, by + 6);
  g.moveTo(bx + 6, by + 38);
  g.lineTo(bx + 42, by + 38);
  g.stroke();
  g.strokeStyle = "#cfc6a8";
  g.beginPath();
  g.moveTo(bx + 6, by + 38);
  g.lineTo(bx + 42, by + 6);
  g.stroke();
  g.strokeStyle = "#7a4cc0";
  g.lineWidth = 2;
  g.beginPath();
  const roc = (u: number) => Math.pow(u, 0.35);
  for (let k = 0; k <= 20; k++) {
    const u = k / 20;
    const px = bx + 6 + u * 36, py = by + 38 - roc(u) * 32;
    if (k === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.stroke();
  const u = 0.5 + 0.4 * Math.sin(t * 0.8);
  g.fillStyle = "#e8409a";
  g.fillRect(Math.round(bx + 6 + u * 36) - 2, Math.round(by + 38 - roc(u) * 32) - 2, 5, 5);
  // sandstone plaza with a confusion-matrix mosaic
  const floor = g.createLinearGradient(0, 74, 0, STAGE_H);
  floor.addColorStop(0, "#e6cc98");
  floor.addColorStop(1, "#b8955a");
  g.fillStyle = floor;
  g.fillRect(0, 74, STAGE_W, STAGE_H - 74);
  const mx = 104, my = 112;
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
    g.fillStyle = r === c ? "#22b8c8" : "#d6b070";
    if (r === 1 && c === 1) g.fillStyle = "#e8409a";
    g.fillRect(mx + c * 16, my + r * 8, 15, 7);
    g.fillStyle = "rgba(255,255,255,0.35)";
    g.fillRect(mx + c * 16, my + r * 8, 15, 1);
  }
  // canal strip with shimmer
  g.fillStyle = "#4aa8c0";
  g.fillRect(0, 76, STAGE_W, 5);
  g.fillStyle = "rgba(255,255,255,0.6)";
  for (let i = 0; i < 14; i++) g.fillRect(Math.floor((i * 19 + t * 14) % STAGE_W), 77 + (i % 3), 4, 1);
  // threshold dial: a half-circle gauge with a swinging needle
  g.fillStyle = "#f6eed4";
  g.beginPath();
  g.arc(36, 126, 16, Math.PI, 0);
  g.fill();
  g.strokeStyle = "#2a2240";
  g.lineWidth = 1;
  g.stroke();
  const a = Math.PI + (0.5 + 0.35 * Math.sin(t * 1.3)) * Math.PI;
  g.strokeStyle = "#e8409a";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(36, 126);
  g.lineTo(36 + Math.cos(a) * 13, 126 + Math.sin(a) * 13);
  g.stroke();
  // drifting price-tag confetti
  for (let i = 0; i < 12; i++) {
    const x = (i * 61 + t * (5 + (i % 4) * 2)) % STAGE_W;
    const y = (i * 41 + t * (8 + (i % 3) * 3)) % STAGE_H;
    g.fillStyle = i % 2 ? "#f6eed4" : "#b488f0";
    g.fillRect(Math.floor(x), Math.floor(y), 2, 1);
  }
}

/** Neuron Nest: a twilight thicket; moss floor threaded with synapse lines, a 2-3-1 network glowing in the canopy whose signal pulses travel left to right, glowing mushrooms and drifting fireflies. */
function nestBackdrop(g: CanvasRenderingContext2D, t: number) {
  const sky = g.createLinearGradient(0, 0, 0, 78);
  sky.addColorStop(0, "#150f3a");
  sky.addColorStop(1, "#3a2a72");
  g.fillStyle = sky;
  g.fillRect(0, 0, STAGE_W, STAGE_H);
  // dendrite canopy: dark violet blobs with hanging branches
  for (let i = 0; i < 8; i++) {
    const x = i * 34 - 8;
    g.fillStyle = i % 2 ? "#2a1a5a" : "#3a2478";
    g.beginPath();
    g.arc(x + 18, 22 + (i % 3) * 4, 22, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#4a3490";
    g.fillRect(x + 16, 40 + (i % 3) * 4, 2, 26 - (i % 2) * 8);
  }
  // a 2-3-1 network hanging in the canopy; pulses ride the edges
  const layers: [number, number[]][] = [[84, [24, 44]], [120, [16, 34, 52]], [156, [34]]];
  g.lineWidth = 1;
  for (let l = 0; l < 2; l++) {
    const [ax, ays] = layers[l], [bx, bys] = layers[l + 1];
    ays.forEach((ay, ai) => bys.forEach((by, bi) => {
      g.strokeStyle = "rgba(120,220,200,0.45)";
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.stroke();
      const u = (t * 0.6 + l * 0.5 + (ai * 3 + bi) * 0.13) % 1;
      g.fillStyle = "#fff6a0";
      g.fillRect(Math.round(ax + (bx - ax) * u) - 1, Math.round(ay + (by - ay) * u) - 1, 3, 3);
    }));
  }
  layers.forEach(([x, ys], l) => ys.forEach((y, i) => {
    const glow = 0.5 + 0.5 * Math.sin(t * 2 + l * 1.7 + i);
    g.fillStyle = "#1a3a4a";
    g.fillRect(x - 4, y - 4, 9, 9);
    g.fillStyle = glow > 0.5 ? "#6cf0d0" : "#2aa890";
    g.fillRect(x - 3, y - 3, 7, 7);
  }));
  // moss floor with synapse lines
  const floor = g.createLinearGradient(0, 74, 0, STAGE_H);
  floor.addColorStop(0, "#2e6a48");
  floor.addColorStop(1, "#16402c");
  g.fillStyle = floor;
  g.fillRect(0, 74, STAGE_W, STAGE_H - 74);
  g.strokeStyle = "rgba(120,240,200,0.35)";
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    g.moveTo(i * 44, 78);
    g.lineTo(i * 44 + 30, 100 + (i % 3) * 14);
    g.lineTo(i * 44 + 8, STAGE_H);
  }
  g.stroke();
  // glowing mushrooms
  for (const [mx, my] of [[14, 96], [210, 88], [226, 124], [40, 130]]) {
    g.fillStyle = "#e8d8a8";
    g.fillRect(mx + 2, my + 3, 2, 4);
    g.fillStyle = Math.sin(t * 2 + mx) > 0 ? "#ff8ad0" : "#c860a8";
    g.fillRect(mx - 1, my, 8, 4);
  }
  // fireflies
  for (let i = 0; i < 12; i++) {
    const x = (i * 61 + t * (4 + (i % 4)) + Math.sin(t + i) * 6 + STAGE_W) % STAGE_W;
    const y = 20 + ((i * 41 + t * (3 + (i % 3) * 2)) % (STAGE_H - 30));
    g.fillStyle = Math.sin(t * 3 + i) > 0 ? "#fff6a0" : "#a0f0c8";
    g.fillRect(Math.floor(x), Math.floor(y), 2, 2);
  }
}

/** Conv Caverns: a dark crystal cave. A pixel-gridded back wall is swept by a 3x3 scan window (same weights at every position) whose centre cell lights up; stalactites, glowing crystals and a stream floor with glints. */
function cavernsBackdrop(g: CanvasRenderingContext2D, t: number) {
  const wall = g.createLinearGradient(0, 0, 0, 80);
  wall.addColorStop(0, "#0c0a1e");
  wall.addColorStop(1, "#2a2450");
  g.fillStyle = wall;
  g.fillRect(0, 0, STAGE_W, STAGE_H);
  // 10x5 grid of 12px cells on the back wall; a 3x3 window sweeps across it
  const cell = 12, gx = 60, gy = 14, cols = 10, rows = 5;
  g.fillStyle = "#1c1840";
  g.fillRect(gx, gy, cols * cell, rows * cell);
  g.strokeStyle = "rgba(140,130,220,0.35)";
  g.lineWidth = 1;
  for (let c = 0; c <= cols; c++) { g.beginPath(); g.moveTo(gx + c * cell + 0.5, gy); g.lineTo(gx + c * cell + 0.5, gy + rows * cell); g.stroke(); }
  for (let r = 0; r <= rows; r++) { g.beginPath(); g.moveTo(gx, gy + r * cell + 0.5); g.lineTo(gx + cols * cell, gy + r * cell + 0.5); g.stroke(); }
  const pos = Math.floor(t * 2) % ((cols - 2) * (rows - 2));
  const wc = pos % (cols - 2), wr = Math.floor(pos / (cols - 2));
  g.fillStyle = "rgba(255,230,120,0.22)";
  g.fillRect(gx + wc * cell, gy + wr * cell, cell * 3, cell * 3);
  g.strokeStyle = "#ffe678";
  g.strokeRect(gx + wc * cell + 0.5, gy + wr * cell + 0.5, cell * 3 - 1, cell * 3 - 1);
  g.fillStyle = "#ff5ad0";
  g.fillRect(gx + (wc + 1) * cell + 3, gy + (wr + 1) * cell + 3, cell - 5, cell - 5);
  // stalactites
  for (let i = 0; i < 9; i++) {
    const x = i * 29 - 6, h = 12 + ((i * 7) % 4) * 6;
    g.fillStyle = i % 2 ? "#14102e" : "#1e1a42";
    g.beginPath();
    g.moveTo(x, 0); g.lineTo(x + 22, 0); g.lineTo(x + 11, h);
    g.fill();
  }
  // rock floor and stream
  const floor = g.createLinearGradient(0, 74, 0, STAGE_H);
  floor.addColorStop(0, "#3a3466");
  floor.addColorStop(1, "#1a1638");
  g.fillStyle = floor;
  g.fillRect(0, 74, STAGE_W, STAGE_H - 74);
  g.fillStyle = "#1c5a7a";
  g.fillRect(0, 138, STAGE_W, 10);
  for (let i = 0; i < 8; i++) {
    const x = (i * 37 + t * 14) % STAGE_W;
    g.fillStyle = "#8ae8ff";
    g.fillRect(Math.floor(x), 140 + (i % 3) * 3, 3, 1);
  }
  // crystals, pulsing
  for (const [cx, cy, col] of [[16, 96, "#5ef0e0"], [34, 106, "#b48aff"], [214, 90, "#b48aff"], [232, 104, "#5ef0e0"], [196, 122, "#5ef0e0"]] as const) {
    const pulse = 0.55 + 0.45 * Math.sin(t * 2.2 + cx);
    g.globalAlpha = 0.25 * pulse;
    g.fillStyle = col;
    g.fillRect(cx - 7, cy - 12, 16, 22);
    g.globalAlpha = 1;
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(cx, cy - 12); g.lineTo(cx + 5, cy); g.lineTo(cx + 2, cy + 8); g.lineTo(cx - 3, cy + 8); g.lineTo(cx - 5, cy);
    g.fill();
    g.fillStyle = "#ffffff";
    g.fillRect(cx - 1, cy - 6, 1, 6);
  }
}

/** Recurrent Rapids: dusk river under willows. Three lanterns on a rope hand a glowing state orb from one to the next, looping back (the recurrence); each hop leaves a fading trail. Rapids streak the lower half and a mill wheel turns on the far bank. */
function rapidsBackdrop(g: CanvasRenderingContext2D, t: number) {
  const sky = g.createLinearGradient(0, 0, 0, 80);
  sky.addColorStop(0, "#1a1440");
  sky.addColorStop(1, "#8a4a6a");
  g.fillStyle = sky;
  g.fillRect(0, 0, STAGE_W, STAGE_H);
  // far bank with willows
  g.fillStyle = "#1c3a3a";
  g.fillRect(0, 62, STAGE_W, 22);
  for (let i = 0; i < 7; i++) {
    const x = 12 + i * 36, h = 22 + ((i * 5) % 3) * 6;
    g.fillStyle = i % 2 ? "#164a3a" : "#206a4a";
    g.beginPath(); g.ellipse(x, 62 - h / 3, 14, h / 2, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#2a8a5a";
    for (let k = -2; k <= 2; k++) g.fillRect(x + k * 5, 62 - h / 3, 1, 10 + ((k * k + i) % 3) * 4);
  }
  // mill wheel (right bank)
  const wx = 214, wy = 56;
  g.fillStyle = "#4a2a1a"; g.fillRect(wx - 14, wy + 2, 28, 18);
  g.strokeStyle = "#c48a3a"; g.lineWidth = 2;
  g.beginPath(); g.arc(wx, wy, 12, 0, Math.PI * 2); g.stroke();
  for (let k = 0; k < 6; k++) { const a = t * 0.8 + (k * Math.PI) / 3; g.beginPath(); g.moveTo(wx, wy); g.lineTo(wx + Math.cos(a) * 12, wy + Math.sin(a) * 12); g.stroke(); }
  // three lanterns on a rope; the state orb hops 0 -> 1 -> 2 -> 0
  const L = [[60, 30], [128, 20], [196, 30]] as const;
  g.strokeStyle = "#c8a870"; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, 36); g.quadraticCurveTo(60, 22, L[0][0], L[0][1]); g.quadraticCurveTo(94, 28, L[1][0], L[1][1]); g.quadraticCurveTo(162, 28, L[2][0], L[2][1]); g.quadraticCurveTo(230, 22, STAGE_W, 36); g.stroke();
  const phase = (((t * 0.75) % 3) + 3) % 3, from = Math.floor(phase), k = phase - from;
  const ease = k * k * (3 - 2 * k);
  const a = L[from], b = L[(from + 1) % 3];
  const ox = a[0] + (b[0] - a[0]) * ease, oy = a[1] + (b[1] - a[1]) * ease - Math.sin(ease * Math.PI) * 10;
  for (let i = 0; i < 3; i++) {
    const [lx, ly] = L[i];
    const lit = i === (k < 0.5 ? from : (from + 1) % 3);
    g.fillStyle = "#3a2a1a"; g.fillRect(lx - 1, ly - 6, 2, 5);
    g.fillStyle = lit ? "#ffe08a" : "#a8742a";
    g.fillRect(lx - 4, ly - 1, 8, 9);
    g.fillStyle = "#3a2a1a"; g.fillRect(lx - 5, ly - 2, 10, 2); g.fillRect(lx - 5, ly + 8, 10, 2);
  }
  for (let i = 3; i >= 1; i--) {
    const kk = Math.max(0, ease - i * 0.12);
    g.globalAlpha = 0.45 - i * 0.12;
    g.fillStyle = "#ff8ae0";
    g.fillRect(Math.floor(a[0] + (b[0] - a[0]) * kk) - 1, Math.floor(a[1] + (b[1] - a[1]) * kk - Math.sin(kk * Math.PI) * 10) - 1, 3, 3);
  }
  g.globalAlpha = 1;
  g.fillStyle = "#ff8ae0"; g.fillRect(Math.floor(ox) - 2, Math.floor(oy) - 2, 5, 5);
  g.fillStyle = "#ffffff"; g.fillRect(Math.floor(ox) - 1, Math.floor(oy) - 1, 2, 2);
  // river with streaks
  const river = g.createLinearGradient(0, 84, 0, STAGE_H);
  river.addColorStop(0, "#2a6a9a");
  river.addColorStop(1, "#123a66");
  g.fillStyle = river;
  g.fillRect(0, 84, STAGE_W, STAGE_H - 84);
  for (let i = 0; i < 14; i++) {
    const y = 88 + ((i * 17) % 38), x = ((i * 53 + t * (20 + (i % 3) * 8)) % (STAGE_W + 20)) - 10;
    g.fillStyle = i % 2 ? "#8ac8f0" : "#d8f0ff";
    g.fillRect(Math.floor(x), y, 8 + (i % 3) * 4, 1);
  }
  // reeds along the near edge
  g.fillStyle = "#1c4a2a";
  for (let i = 0; i < 12; i++) { const x = i * 22 + 4; g.fillRect(x, 114 - (i % 3) * 3, 1, 14 + (i % 3) * 3); g.fillRect(x + 3, 118, 1, 10); }
}

/** Attention Atoll: a turquoise lagoon at noon. Five buoys float in a row; arcs leap from a query buoy to the others and their thickness shifts over time like a softmax row (weights sum to one). Palms and a sand ring frame the pool. */
function atollBackdrop(g: CanvasRenderingContext2D, t: number) {
  const sky = g.createLinearGradient(0, 0, 0, 70);
  sky.addColorStop(0, "#58b8e8");
  sky.addColorStop(1, "#d8f4f0");
  g.fillStyle = sky;
  g.fillRect(0, 0, STAGE_W, STAGE_H);
  // clouds
  g.fillStyle = "#ffffff";
  for (let i = 0; i < 3; i++) { const x = ((i * 90 + t * 3) % (STAGE_W + 60)) - 30; g.fillRect(Math.floor(x), 14 + i * 9, 26, 4); g.fillRect(Math.floor(x) + 5, 11 + i * 9, 14, 3); }
  // far reef line and palms
  g.fillStyle = "#e0c88a"; g.fillRect(0, 66, STAGE_W, 6);
  for (let i = 0; i < 5; i++) {
    const x = 20 + i * 52, h = 18 + (i % 2) * 6;
    g.fillStyle = "#7a4a22"; g.fillRect(x, 66 - h, 2, h);
    g.fillStyle = i % 2 ? "#2a9a4a" : "#1f7a3a";
    for (let k = -2; k <= 2; k++) g.fillRect(x + k * 4 - 1, 66 - h - 2 + Math.abs(k), 7, 2);
  }
  // lagoon
  const sea = g.createLinearGradient(0, 72, 0, STAGE_H);
  sea.addColorStop(0, "#38c8d0");
  sea.addColorStop(1, "#1a6a9a");
  g.fillStyle = sea;
  g.fillRect(0, 72, STAGE_W, STAGE_H - 72);
  for (let i = 0; i < 16; i++) {
    const y = 76 + ((i * 13) % 50), x = ((i * 47 + t * (10 + (i % 3) * 5)) % (STAGE_W + 20)) - 10;
    g.fillStyle = i % 2 ? "#a8f0f0" : "#e8ffff";
    g.fillRect(Math.floor(x), y, 6 + (i % 3) * 3, 1);
  }
  // five buoys; query buoy cycles, arcs carry softmax-like widths
  const B = [30, 79, 128, 177, 226];
  const q = Math.floor(t * 0.5) % 5;
  const phase = (t * 0.5) % 1;
  const raw = B.map((_, j) => Math.exp(-1.2 * (j - ((q + phase) % 5)) ** 2) + 0.05);
  const z = raw.reduce((a, b) => a + b, 0);
  B.forEach((bx, j) => {
    const w = raw[j] / z, th = Math.max(1, Math.round(w * 5));
    if (j !== q) {
      g.strokeStyle = "#fff2a0"; g.lineWidth = th;
      g.beginPath(); g.moveTo(B[q], 104); g.quadraticCurveTo((B[q] + bx) / 2, 74 - Math.abs(bx - B[q]) / 6, bx, 104); g.stroke();
    }
  });
  B.forEach((bx, j) => {
    const bob = Math.round(Math.sin(t * 2 + j) * 1.5);
    g.fillStyle = j === q ? "#ff8ae0" : "#ffffff"; g.fillRect(bx - 4, 100 + bob, 8, 8);
    g.fillStyle = "#c8326a"; g.fillRect(bx - 4, 104 + bob, 8, 2);
    g.fillStyle = "#3a2a1a"; g.fillRect(bx, 94 + bob, 1, 6);
  });
  g.lineWidth = 1;
}

/** Token Tundra: a snowfield at polar dusk under a drifting aurora. On an ice shelf on the far ridge, a row of six ice-block tokens performs BPE: every couple of seconds a glowing bracket picks an adjacent pair, the pair fuses into one wider block, and after three merges the row thaws back to single characters. Pines, a frozen inlet and falling snow frame the arena. */
function tundraBackdrop(g: CanvasRenderingContext2D, t: number) {
  const sky = g.createLinearGradient(0, 0, 0, 74);
  sky.addColorStop(0, "#0e1434");
  sky.addColorStop(1, "#4a4a8a");
  g.fillStyle = sky;
  g.fillRect(0, 0, STAGE_W, STAGE_H);
  // aurora ribbons
  for (let band = 0; band < 2; band++) {
    g.globalAlpha = 0.28 - band * 0.08;
    g.fillStyle = band ? "#b46ae0" : "#5cf0b8";
    for (let x = 0; x < STAGE_W; x += 2) {
      const y = 14 + band * 9 + Math.sin(x * 0.045 + t * 0.6 + band) * 6 + Math.sin(x * 0.11 - t * 0.9) * 2;
      g.fillRect(x, Math.floor(y), 2, 9 - band * 3);
    }
  }
  g.globalAlpha = 1;
  // stars
  for (let i = 0; i < 18; i++) { g.fillStyle = i % 4 ? "#c8d8ff" : "#ffffff"; g.globalAlpha = 0.4 + 0.4 * Math.sin(t * 1.7 + i * 2.3); g.fillRect((i * 61) % STAGE_W, 3 + ((i * 23) % 40), 1, 1); }
  g.globalAlpha = 1;
  // distant snowy ridges
  for (const [base, col, cap, amp, f] of [[60, "#5a6a9a", "#dce8f6", 16, 0.035], [70, "#7a8cb8", "#f6fbff", 10, 0.06]] as const) {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(0, 80);
    for (let x = 0; x <= STAGE_W; x += 4) g.lineTo(x, base - Math.abs(Math.sin(x * f + base)) * amp);
    g.lineTo(STAGE_W, 80); g.fill();
    g.fillStyle = cap;
    for (let x = 0; x <= STAGE_W; x += 4) { const y = base - Math.abs(Math.sin(x * f + base)) * amp; if (y < base - amp * 0.6) g.fillRect(x, Math.floor(y), 4, 2); }
  }
  // snowfield
  const snow = g.createLinearGradient(0, 74, 0, STAGE_H);
  snow.addColorStop(0, "#c8d8f0");
  snow.addColorStop(1, "#f2f7ff");
  g.fillStyle = snow;
  g.fillRect(0, 74, STAGE_W, STAGE_H - 74);
  g.fillStyle = "#a8bcdc";
  for (let i = 0; i < 10; i++) g.fillRect((i * 47) % STAGE_W, 80 + ((i * 19) % 40), 10 + (i % 3) * 6, 1);
  // pines at both edges
  for (const [x, h] of [[8, 34], [22, 26], [218, 30], [232, 38]] as const) {
    g.fillStyle = "#3a2618"; g.fillRect(x - 1, 78, 2, 6);
    for (let k = 0; k < 3; k++) {
      const w = 6 + k * 4, y = 78 - h + k * (h / 3);
      g.fillStyle = "#1e4a36"; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + h / 3 + 2); g.lineTo(x - w, y + h / 3 + 2); g.fill();
      g.fillStyle = "#f6fbff"; g.fillRect(x - w + 3, Math.floor(y + h / 3), w * 2 - 6, 1);
    }
  }
  // the token row: 6 characters, 3 merges per cycle (pairs chosen in a fixed order), then reset
  const cycle = 8, ct = ((t % cycle) + cycle) % cycle, step = Math.min(3, Math.floor(ct / 2)), k = ct / 2 - Math.floor(ct / 2);
  const plan = [[1, 2], [0, 1], [2, 3]]; // indices into the current row after earlier merges
  let row = [1, 1, 1, 1, 1, 1]; // widths in characters
  for (let s = 0; s < step; s++) { const [a] = plan[s]; row = [...row.slice(0, a), row[a] + row[a + 1], ...row.slice(a + 2)]; }
  const unit = 12, gap = 3, total = row.reduce((a, b) => a + b * unit, 0) + gap * (row.length - 1);
  let x = Math.round(84 - total / 2);
  // an ice shelf on the far ridge for the row to sit on (left of the opponent's platform)
  g.fillStyle = "#8ea4c8"; g.fillRect(28, 61, 112, 4);
  g.fillStyle = "#f6fbff"; g.fillRect(28, 60, 112, 2);
  const pending = step < 3 ? plan[step][0] : -1, glow = k > 0.45 && pending >= 0;
  row.forEach((w, i) => {
    const bw = w * unit, hot = glow && (i === pending || i === pending + 1), y = 49 + (hot ? -Math.round(Math.sin((k - 0.45) * Math.PI * 1.8) * 2) : 0);
    g.fillStyle = "#141a2c"; g.fillRect(x - 1, y - 1, bw + 2, 12);
    g.fillStyle = hot ? "#ffd24a" : w > 1 ? "#52b8aa" : "#b45ea2";
    g.fillRect(x, y, bw, 10);
    g.fillStyle = hot ? "#fff4a8" : w > 1 ? "#a6ece0" : "#e2a0d0";
    g.fillRect(x, y, bw, 2);
    g.fillStyle = "#ffffff";
    for (let c = 0; c < w; c++) g.fillRect(x + c * unit + 5, y + 4, 2, 3);
    if (hot && i === pending) { g.fillStyle = "#fff4a8"; const ww = bw + gap + row[i + 1] * unit; g.fillRect(x, y - 4, ww, 1); g.fillRect(x, y - 4, 1, 2); g.fillRect(x + ww - 1, y - 4, 1, 2); }
    x += bw + gap;
  });
  // frozen inlet in the foreground with drifting floes
  g.fillStyle = "#2c64a0"; g.fillRect(0, 118, STAGE_W, 10);
  g.fillStyle = "#a6dcf4"; g.fillRect(0, 117, STAGE_W, 1);
  for (let i = 0; i < 6; i++) { const fx = ((i * 53 + t * 6) % (STAGE_W + 20)) - 10; g.fillStyle = "#f6fbff"; g.fillRect(Math.floor(fx), 120 + (i % 3) * 2, 8 + (i % 2) * 4, 2); }
  // falling snow
  for (let i = 0; i < 26; i++) {
    const sx = ((i * 37 + Math.sin(t + i) * 6 + t * 4) % STAGE_W + STAGE_W) % STAGE_W, sy = (i * 29 + t * (10 + (i % 4) * 4)) % STAGE_H;
    g.fillStyle = "#ffffff"; g.globalAlpha = 0.6 + (i % 3) * 0.13;
    g.fillRect(Math.floor(sx), Math.floor(sy), i % 5 ? 1 : 2, i % 5 ? 1 : 2);
  }
  g.globalAlpha = 1;
}

/** Pretrain Peaks: granite summits at golden hour above an alpine meadow and a glacier stream. On a rock shelf on the far slope stand a router stone and four expert pylons. Every 1.5 s the router scores the next token (four logit bars), the two tallest bars light their pylons (top-2 routing) and a packet of light splits and travels to both; the other two pylons stay dark. Wind-blown mist and drifting clouds frame the arena. */
function peaksPretrainBackdrop(g: CanvasRenderingContext2D, t: number) {
  const sky = g.createLinearGradient(0, 0, 0, 76);
  sky.addColorStop(0, "#3a5a8c");
  sky.addColorStop(0.6, "#e8a878");
  sky.addColorStop(1, "#f6d8a8");
  g.fillStyle = sky;
  g.fillRect(0, 0, STAGE_W, STAGE_H);
  // low sun and drifting clouds
  g.fillStyle = "#fff4c8"; g.globalAlpha = 0.85; g.beginPath(); g.arc(196, 30, 9, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 83 + t * (3 + i)) % (STAGE_W + 60)) - 30, cy = 10 + i * 7;
    g.fillStyle = i % 2 ? "#f8e2d0" : "#ffffff"; g.globalAlpha = 0.7;
    g.fillRect(Math.floor(cx), cy, 26, 3); g.fillRect(Math.floor(cx) + 5, cy - 2, 14, 2);
  }
  g.globalAlpha = 1;
  // jagged granite summits, far then near, with snow caps on the high points
  for (const [base, col, cap, amp, f] of [[58, "#6a6080", "#f2eaf6", 34, 0.05], [70, "#4e4658", "#e2eaf6", 22, 0.09]] as const) {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(0, 82);
    for (let x = 0; x <= STAGE_W; x += 3) g.lineTo(x, base - (Math.abs(Math.sin(x * f + base)) ** 1.6) * amp);
    g.lineTo(STAGE_W, 82); g.fill();
    g.fillStyle = cap;
    for (let x = 0; x <= STAGE_W; x += 3) { const y = base - (Math.abs(Math.sin(x * f + base)) ** 1.6) * amp; if (y < base - amp * 0.55) g.fillRect(x, Math.floor(y), 3, 3); }
  }
  // alpine meadow
  const meadow = g.createLinearGradient(0, 76, 0, STAGE_H);
  meadow.addColorStop(0, "#5e9e58");
  meadow.addColorStop(1, "#2e5a3c");
  g.fillStyle = meadow;
  g.fillRect(0, 76, STAGE_W, STAGE_H - 76);
  for (let i = 0; i < 14; i++) { g.fillStyle = i % 3 ? "#9ccc74" : "#e070a0"; g.fillRect((i * 37) % STAGE_W, 82 + ((i * 17) % 34), i % 3 ? 3 : 1, 1); }
  // firs at both edges
  for (const [x, h] of [[10, 36], [24, 26], [222, 30], [236, 40]] as const) {
    g.fillStyle = "#46301e"; g.fillRect(x - 1, 80, 2, 6);
    for (let k = 0; k < 4; k++) {
      const w = 4 + k * 3, y = 80 - h + k * (h / 4);
      g.fillStyle = "#163a2a"; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + h / 4 + 2); g.lineTo(x - w, y + h / 4 + 2); g.fill();
      g.fillStyle = "#e2eaf6"; g.fillRect(x - w + 2, Math.floor(y + h / 4), w - 1, 1);
    }
  }
  // the router shelf: a granite ledge with a router stone and four expert pylons
  g.fillStyle = "#4e4658"; g.fillRect(26, 62, 116, 5);
  g.fillStyle = "#968ea0"; g.fillRect(26, 61, 116, 2);
  const period = 1.5, stepN = Math.floor(t / period), k = t / period - stepN;
  // deterministic router logits for this step (a tiny hash), and the top-2 by value
  const logits = [0, 1, 2, 3].map((e) => { const v = Math.sin((stepN + 1) * 12.9898 + e * 78.233) * 43758.5453; return v - Math.floor(v); });
  const order = [0, 1, 2, 3].sort((a, b) => logits[b] - logits[a]);
  const picks = [order[0], order[1]];
  const rx = 38, PY = [64, 88, 112, 136], cols = ["#c0507a", "#2a9a8a", "#c0507a", "#2a9a8a"], lit = ["#ffb6d0", "#aef2e0", "#ffb6d0", "#aef2e0"];
  // router stone with its logit bars
  g.fillStyle = "#1a1624"; g.fillRect(rx - 8, 39, 17, 23);
  g.fillStyle = "#6e6678"; g.fillRect(rx - 7, 40, 15, 22);
  g.fillStyle = "#ffd04a"; g.fillRect(rx - 2, 43, 4, 4);
  logits.forEach((v, e) => { const h = 2 + Math.round(v * 9); g.fillStyle = picks.includes(e) ? "#ffd04a" : "#33384c"; g.fillRect(rx - 6 + e * 4, 60 - h, 3, h); });
  PY.forEach((px, e) => {
    const on = picks.includes(e);
    g.fillStyle = "#1a1624"; g.fillRect(px - 5, 41, 11, 21);
    g.fillStyle = on ? cols[e] : "#3c3a58"; g.fillRect(px - 4, 42, 9, 20);
    g.fillStyle = on ? lit[e] : "#5c5a80"; g.fillRect(px - 4, 42, 9, 3);
    g.fillStyle = on ? "#fff4b0" : "#1a1624"; g.fillRect(px - 1, 49, 3, 6);
    if (on && k > 0.6) { g.globalAlpha = 0.5 * (1 - k); g.fillStyle = "#fff4b0"; g.fillRect(px - 7, 38, 15, 26); g.globalAlpha = 1; }
  });
  // the token packet splits at the router and travels to both chosen experts
  if (k < 0.6) {
    const u = k / 0.6;
    for (const e of picks) { const x = Math.round(rx + (PY[e] - rx) * u), y = Math.round(44 - Math.sin(u * Math.PI) * 8); g.fillStyle = "#fff4b0"; g.fillRect(x - 1, y - 1, 3, 3); g.fillStyle = "#ff8c2e"; g.fillRect(x, y, 1, 1); }
  }
  // glacier stream in the foreground
  g.fillStyle = "#2f78a6"; g.fillRect(0, 118, STAGE_W, 10);
  g.fillStyle = "#c4ecf8"; g.fillRect(0, 117, STAGE_W, 1);
  for (let i = 0; i < 7; i++) { const fx = ((i * 41 + t * 9) % (STAGE_W + 20)) - 10; g.fillStyle = i % 2 ? "#62b4d8" : "#ffffff"; g.fillRect(Math.floor(fx), 120 + (i % 3) * 2, 5 + (i % 3) * 3, 1); }
  // wind-blown mist
  for (let i = 0; i < 12; i++) {
    const mx = ((i * 53 + t * (14 + (i % 3) * 6)) % (STAGE_W + 40)) - 20, my = 70 + ((i * 23) % 44);
    g.fillStyle = "#ffffff"; g.globalAlpha = 0.18 + (i % 3) * 0.06;
    g.fillRect(Math.floor(mx), my, 12 + (i % 4) * 4, 1);
  }
  g.globalAlpha = 1;
}

/** Tuning Terraces: an autumn dawn over flooded rice terraces stepping down the hillside, each paddy mirroring the sky. On the far terrace stands a frost-grey stone tablet with a 4x4 grid (the frozen W) that never changes. A jade vine column (A) on its left and a jade vine row (B) above it pulse one rank at a time; every 1.6 s the lit A and B entries light their outer product on the tablet (the low-rank update B A), which then fades. Red maples frame the arena, leaves drift down and mist hangs over the water. */
function terracesBackdrop(g: CanvasRenderingContext2D, t: number) {
  const sky = g.createLinearGradient(0, 0, 0, 70);
  sky.addColorStop(0, "#4a4a7a");
  sky.addColorStop(0.55, "#e89a6a");
  sky.addColorStop(1, "#f8d8a0");
  g.fillStyle = sky;
  g.fillRect(0, 0, STAGE_W, STAGE_H);
  g.fillStyle = "#fff3b4"; g.globalAlpha = 0.9; g.beginPath(); g.arc(52, 40, 10, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
  // distant blue hills
  g.fillStyle = "#7a6a8a";
  g.beginPath(); g.moveTo(0, 62);
  for (let x = 0; x <= STAGE_W; x += 4) g.lineTo(x, 50 - Math.sin(x * 0.03) * 8 - Math.sin(x * 0.011 + 1) * 6);
  g.lineTo(STAGE_W, 62); g.fill();
  // terraces: bands of water edged by earth banks with turf lips, stepping down toward the viewer
  const bands = [[56, 8], [64, 10], [74, 12], [86, 14], [100, 28]] as const;
  bands.forEach(([y, h], i) => {
    const water = g.createLinearGradient(0, y, 0, y + h);
    water.addColorStop(0, "#d2eee6"); water.addColorStop(1, i % 2 ? "#3e8486" : "#7cbcb4");
    g.fillStyle = water; g.fillRect(0, y + 2, STAGE_W, h - 2);
    g.fillStyle = "#7e7a32"; g.fillRect(0, y, STAGE_W, 1);
    g.fillStyle = "#9a6034"; g.fillRect(0, y + 1, STAGE_W, 1);
    // rice shoots that sway
    g.fillStyle = i < 2 ? "#6a8a2a" : "#a8c43c";
    for (let x = (i * 7) % 9; x < STAGE_W; x += 9 - Math.min(i, 3)) {
      const sw = Math.sin(t * 2 + x * 0.2 + i) > 0.3 ? 1 : 0;
      g.fillRect(x + sw, y + 3 + (x % 3), 1, 2);
    }
  });
  // the frozen tablet on the far terrace with adapter vines A and B
  const X0 = 108, Y0 = 24, C = 6;
  g.fillStyle = "#1c1620"; g.fillRect(X0 - 2, Y0 - 2, 4 * C + 4, 4 * C + 4 + 10);
  g.fillStyle = "#6c788c"; g.fillRect(X0 - 1, Y0 - 1, 4 * C + 2, 4 * C + 2 + 10);
  g.fillStyle = "#cad4e2"; g.fillRect(X0 - 1, Y0 - 1, 4 * C + 2, 1);
  const period = 1.6, n = Math.floor(t / period), k = t / period - n;
  const bit = (s: number, e: number) => { const v = Math.sin((s + 1) * 12.9898 + e * 78.233) * 43758.5453; return v - Math.floor(v) > 0.45; };
  const A = [0, 1, 2, 3].map((e) => bit(n, e)), B = [0, 1, 2, 3].map((e) => bit(n + 97, e));
  const glow = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const on = A[i] && B[j];
    g.fillStyle = "#4a5466"; g.fillRect(X0 + j * C, Y0 + i * C, C - 1, C - 1);
    g.fillStyle = "#98a4b6"; g.fillRect(X0 + j * C, Y0 + i * C, C - 1, 1);
    if (on && k > 0.25) { g.globalAlpha = glow; g.fillStyle = "#3cc48c"; g.fillRect(X0 + j * C, Y0 + i * C, C - 1, C - 1); g.fillStyle = "#a6f4c8"; g.fillRect(X0 + j * C, Y0 + i * C, 2, 2); g.globalAlpha = 1; }
  }
  g.fillStyle = "#4a5466"; g.fillRect(X0 + 10, Y0 + 4 * C + 3, 4, 4); g.fillStyle = "#98a4b6"; g.fillRect(X0 + 11, Y0 + 4 * C + 4, 2, 1); // padlock: the base is frozen
  // vine A (column, left) and vine B (row, above)
  g.fillStyle = "#1e7a5a"; g.fillRect(X0 - 7, Y0 - 2, 3, 4 * C + 14); g.fillRect(X0 - 2, Y0 - 7, 4 * C + 4, 3);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = A[i] ? "#a6f4c8" : "#145a40"; g.fillRect(X0 - 8, Y0 + i * C + 1, 5, 3);
    g.fillStyle = B[i] ? "#a6f4c8" : "#145a40"; g.fillRect(X0 + i * C + 1, Y0 - 8, 3, 5);
  }
  if (k < 0.25) { // pulses travel from the lit vine nodes onto the tablet
    const u = k / 0.25;
    g.fillStyle = "#fff3b4";
    A.forEach((on, i) => { if (on) g.fillRect(Math.round(X0 - 6 + u * 6), Y0 + i * C + 2, 2, 1); });
    B.forEach((on, j) => { if (on) g.fillRect(X0 + j * C + 2, Math.round(Y0 - 6 + u * 6), 1, 2); });
  }
  // maples at both edges
  for (const [x, y, r] of [[14, 40, 16], [36, 52, 10], [224, 44, 17], [204, 58, 9]] as const) {
    g.fillStyle = "#4a2c1c"; g.fillRect(x - 1, y, 3, 104 - y);
    for (const [ox, oy, rr, col] of [[0, 0, r, "#8e1e22"], [-r / 3, -r / 4, r * 0.7, "#c8382e"], [-r / 2, -r / 2, r * 0.4, "#ee6a3a"]] as const) {
      g.fillStyle = col; g.beginPath(); g.arc(x + ox, y + oy - 4, rr, 0, Math.PI * 2); g.fill();
    }
  }
  // drifting maple leaves
  for (let i = 0; i < 9; i++) {
    const lx = ((i * 61 + t * 10) % (STAGE_W + 20)) - 10 + Math.sin(t * 1.7 + i) * 4, ly = ((i * 29 + t * (7 + (i % 3) * 3)) % 110) + 6;
    g.fillStyle = i % 2 ? "#ee6a3a" : "#c8382e"; g.fillRect(Math.floor(lx), Math.floor(ly), 2, 1); g.fillRect(Math.floor(lx), Math.floor(ly) + 1, 1, 1);
  }
  // mist over the paddies
  for (let i = 0; i < 10; i++) {
    const mx = ((i * 47 + t * (8 + (i % 3) * 4)) % (STAGE_W + 40)) - 20, my = 60 + ((i * 19) % 46);
    g.fillStyle = "#ffffff"; g.globalAlpha = 0.16 + (i % 3) * 0.05;
    g.fillRect(Math.floor(mx), my, 14 + (i % 4) * 4, 1);
  }
  g.globalAlpha = 1;
}

/** Inference Interchange: a rail interchange at dusk where a trained model is served. A departure board hangs from the canopy: on each cycle the PREFILL row lights all at once (one parallel pass over the prompt), then the DECODE row lights one cell per tick (one token per step). On the back wall a bank of left-luggage lockers is the KV cache: the prompt's columns fill together at prefill, then one cyan K door and one magenta V door are filed per decoded token, and nothing already filed is recomputed. A commuter train slides past now and then; neon from the board and lockers wobbles on the canal in front. */
function interchangeBackdrop(g: CanvasRenderingContext2D, t: number) {
  const sky = g.createLinearGradient(0, 0, 0, 64);
  sky.addColorStop(0, "#1a1a44");
  sky.addColorStop(0.6, "#5a3a72");
  sky.addColorStop(1, "#e07a5a");
  g.fillStyle = sky;
  g.fillRect(0, 0, STAGE_W, STAGE_H);
  // distant city with lit windows
  for (let i = 0; i < 12; i++) {
    const bx = i * 21 - 6, bh = 12 + ((i * 11) % 7) * 3;
    g.fillStyle = "#2a2242"; g.fillRect(bx, 60 - bh, 18, bh);
    g.fillStyle = "#ffb22e";
    for (let r = 3; r < bh - 2; r += 5) for (let c = 3; c < 16; c += 5) if (((i * 7 + r * 3 + c) % 5) < 2) g.fillRect(bx + c, 60 - bh + r, 2, 2);
  }
  // rail embankment and tracks
  g.fillStyle = "#3a3448"; g.fillRect(0, 60, STAGE_W, 12);
  g.fillStyle = "#6e7598"; g.fillRect(0, 64, STAGE_W, 1); g.fillRect(0, 69, STAGE_W, 1);
  g.fillStyle = "#2b2d40"; for (let x = 0; x < STAGE_W; x += 5) g.fillRect(x, 65, 2, 4);
  // a commuter train slides past every 9 s
  const tp = (t % 9) / 9, tx = -120 + tp * (STAGE_W + 240);
  if (tp < 0.75) {
    for (let car = 0; car < 3; car++) {
      const cx = Math.floor(tx + car * 42);
      g.fillStyle = "#a9b0cc"; g.fillRect(cx, 52, 40, 14);
      g.fillStyle = "#34bde2"; g.fillRect(cx, 61, 40, 2);
      g.fillStyle = "#1a2250"; for (let w = 3; w < 36; w += 7) g.fillRect(cx + w, 54, 5, 5);
      g.fillStyle = "#fff0a6"; for (let w = 3; w < 36; w += 7) g.fillRect(cx + w, 54, 5, 1);
    }
  }
  // canopy roof and pillars
  g.fillStyle = "#14121c"; g.fillRect(0, 0, STAGE_W, 9);
  g.fillStyle = "#45496a"; for (let x = 0; x < STAGE_W; x += 6) g.fillRect(x, 1, 5, 6);
  g.fillStyle = "#6e7598"; g.fillRect(0, 8, STAGE_W, 2);
  for (const px of [6, 230]) { g.fillStyle = "#2b2d40"; g.fillRect(px, 10, 4, 64); g.fillStyle = "#6e7598"; g.fillRect(px, 10, 1, 64); }
  // the departure board: PREFILL lights at once, DECODE one cell per tick
  const tick = 0.42, P = 4, D = 6, cycle = (D + 3) * tick;
  const step = Math.floor((t % cycle) / tick); // 0 = prefill, 1..D = decode steps, then a hold
  const decoded = Math.max(0, Math.min(D, step));
  const BX = 100, BY = 21;
  g.fillStyle = "#14121c"; g.fillRect(BX + 14, 9, 1, BY - 9); g.fillRect(BX + 50, 9, 1, BY - 9);
  g.fillStyle = "#14121c"; g.fillRect(BX - 2, BY, 68, 24);
  g.fillStyle = "#0a0910"; g.fillRect(BX, BY + 2, 64, 20);
  g.fillStyle = "#ffb22e"; g.fillRect(BX + 2, BY + 4, 10, 1); g.fillRect(BX + 2, BY + 13, 10, 1); // row labels
  for (let i = 0; i < P; i++) {
    g.fillStyle = step >= 0 ? (step === 0 ? "#fff0a6" : "#ffb22e") : "#3a2a10";
    g.fillRect(BX + 16 + i * 8, BY + 4, 6, 6);
  }
  for (let i = 0; i < D; i++) {
    const lit = i < decoded, fresh = i === decoded - 1 && step <= D;
    g.fillStyle = lit ? (fresh ? "#b4f2ff" : "#34bde2") : "#14304a";
    g.fillRect(BX + 16 + i * 8, BY + 13, 6, 6);
  }
  // left-luggage lockers on the back wall = the KV cache
  const LX = 16, LY = 28, CW = 6;
  const filled = P + decoded;
  g.fillStyle = "#14121c"; g.fillRect(LX - 2, LY - 2, (P + D) * CW + 3, 30);
  for (let c = 0; c < P + D; c++) {
    const on = c < filled, fresh = c === filled - 1 && step >= 1 && step <= D;
    const x = LX + c * CW;
    g.fillStyle = on ? (fresh ? "#b4f2ff" : "#34bde2") : "#2b2d40"; g.fillRect(x, LY, CW - 1, 12);
    g.fillStyle = on ? (fresh ? "#ffb6e2" : "#dc48a2") : "#2b2d40"; g.fillRect(x, LY + 14, CW - 1, 12);
    g.fillStyle = "#14121c"; g.fillRect(x + CW - 3, LY + 5, 1, 2); g.fillRect(x + CW - 3, LY + 19, 1, 2); // handles
  }
  if (step === 0) { g.globalAlpha = 0.35; g.fillStyle = "#fff0a6"; g.fillRect(LX - 2, LY - 2, P * CW + 1, 30); g.globalAlpha = 1; } // prefill burst
  // platform paving with a yellow tactile edge
  const floor = g.createLinearGradient(0, 72, 0, 110);
  floor.addColorStop(0, "#6e6a80"); floor.addColorStop(1, "#4a4660");
  g.fillStyle = floor; g.fillRect(0, 72, STAGE_W, 38);
  g.fillStyle = "#5a5670"; for (let y = 78; y < 108; y += 7) g.fillRect(0, y, STAGE_W, 1);
  for (let y = 72, r = 0; y < 108; y += 7, r++) for (let x = (r % 2) * 7; x < STAGE_W; x += 14) g.fillRect(x, y, 1, 7);
  g.fillStyle = "#ffcc3a"; g.fillRect(0, 106, STAGE_W, 3);
  g.fillStyle = "#c8962a"; for (let x = 1; x < STAGE_W; x += 3) g.fillRect(x, 107, 1, 1);
  // lamp posts with sodium globes
  for (const lx of [90, 222]) {
    g.fillStyle = "#14121c"; g.fillRect(lx, 74, 2, 30);
    g.fillStyle = "#ffb22e"; g.globalAlpha = 0.25 + 0.1 * Math.sin(t * 3 + lx); g.beginPath(); g.arc(lx + 1, 72, 7, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
    g.fillStyle = "#fff0a6"; g.fillRect(lx - 1, 70, 4, 4);
  }
  // canal with wobbling neon reflections
  g.fillStyle = "#0e1428"; g.fillRect(0, 109, STAGE_W, STAGE_H - 109);
  const cols = ["#ffb22e", "#34bde2", "#dc48a2"];
  for (let i = 0; i < 14; i++) {
    const rx = (i * 37) % STAGE_W, ry = 112 + ((i * 7) % 14);
    const wob = Math.round(Math.sin(t * 2.4 + i * 1.3) * 2);
    g.fillStyle = cols[i % 3]; g.globalAlpha = 0.55;
    g.fillRect(rx + wob, ry, 6 + (i % 3) * 2, 1);
    g.globalAlpha = 1;
  }
}

/** Pixel rows of a left curly brace; the right one is its mirror image. */
const BRACE = ["..##", ".##.", ".#..", ".#..", "##..", ".#..", ".#..", ".##.", "..##"];

/** Prompt Plaza: a printers' square at mid-morning. The board over the print shop is a strict template: a value slides into the empty slot between two curly braces, and only then does the line lamp turn green. Below the eaves, proofs hang on a drying line and show the validate-repair-retry loop: a fresh reply has one invalid field (red), only that field is reset, and the reply is stamped valid (green). Jacarandas shed petals over limestone paving, the clock tower ticks, and an ink-teal canal runs behind a railing of curly braces. */
function plazaBackdrop(g: CanvasRenderingContext2D, t: number) {
  const px = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
  const brace = (x: number, y: number, c: string, flip = false) => BRACE.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === "#") px(x + (flip ? 3 - i : i), y + j, 1, 1, c); }));
  const sky = g.createLinearGradient(0, 0, 0, 66);
  sky.addColorStop(0, "#5aa8d8");
  sky.addColorStop(1, "#f6ead0");
  g.fillStyle = sky;
  g.fillRect(0, 0, STAGE_W, STAGE_H);
  for (let i = 0; i < 4; i++) { // slow clouds
    const x = ((i * 71 + t * 2.5) % (STAGE_W + 50)) - 40, y = 20 + ((i * 13) % 20);
    px(x, y + 3, 32, 4, "#ffffff"); px(x + 6, y, 16, 4, "#ffffff"); px(x + 2, y + 7, 28, 1, "#cfe0ea");
  }
  // far rooftops
  for (let i = 0; i < 13; i++) {
    const x = i * 20 - 8, h = 10 + ((i * 7) % 5) * 3;
    px(x, 68 - h, 19, h, "#d8c4b0"); px(x + 16, 68 - h, 3, h, "#b8a08e");
    for (let r = 0; r < 4; r++) px(x + 4 - r * 2, 64 - h + r, 11 + r * 4, 1, r === 0 ? "#dc7448" : "#b84e32");
    px(x + 5, 73 - h, 2, 3, "#56566e"); px(x + 11, 73 - h, 2, 3, "#56566e");
  }
  // clock tower
  px(207, 26, 18, 48, "#e2d0b2"); px(221, 26, 4, 48, "#cdb698"); px(207, 45, 18, 1, "#a08a74");
  for (let r = 0; r < 8; r++) px(215.5 - r * 1.4, 18 + r, 2 + Math.round(r * 2.8), 1, r % 3 ? "#b84e32" : "#dc7448");
  g.fillStyle = "#56566e"; g.beginPath(); g.arc(216, 35, 6.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#fff6e4"; g.beginPath(); g.arc(216, 35, 5, 0, Math.PI * 2); g.fill();
  const tick = (Math.floor(t) * Math.PI) / 30;
  for (let r = 0; r < 5; r++) px(216 + Math.sin(tick) * r, 35 - Math.cos(tick) * r, 1, 1, "#241a2e");
  for (let r = 0; r < 3; r++) px(216 + r, 35, 1, 1, "#241a2e");

  // the print shop: stucco front, terracotta roof, door and lit window
  px(14, 36, 128, 40, "#f2e6d2"); px(136, 36, 6, 40, "#d8c4b0"); px(14, 72, 128, 4, "#c0aa92");
  for (let r = 0; r < 11; r++) px(18 - r, 25 + r, 120 + r * 2, 1, r === 0 ? "#f4a070" : r % 3 === 0 ? "#8c3526" : r % 3 === 1 ? "#dc7448" : "#b84e32");
  for (let x = 12; x < 144; x += 6) for (let r = 2; r < 11; r += 3) px(x + (r % 2) * 3, 25 + r, 1, 2, "#8c3526");
  px(8, 36, 140, 2, "#74443a");

  // the strict template board over the eaves: { slot }
  const period = 5, k = (t % period) / period, set = k > 0.4 && k < 0.9;
  const BX = 101, BY = 22;
  px(BX - 1, BY - 1, 44, 17, "#241a2e"); px(BX, BY, 42, 15, "#34324a"); px(BX, BY, 42, 1, "#c88a1c"); px(BX, BY + 14, 42, 1, "#c88a1c");
  brace(BX + 3, BY + 3, "#ffd050"); brace(BX + 29, BY + 3, "#ffd050", true);
  for (let x = 0; x < 18; x += 3) px(BX + 9 + x, BY + 11, 2, 1, "#8e90a6");
  if (k > 0.2 && k < 0.9) { // the value drops into the slot
    const y = k < 0.4 ? BY + 4 - Math.round((1 - (k - 0.2) / 0.2) * 12) : BY + 4;
    px(BX + 9, y, 18, 7, "#17707e"); px(BX + 9, y, 18, 1, "#9ae4d4"); px(BX + 11, y + 3, 14, 1, "#ffffff");
  }
  px(BX + 36, BY + 6, 4, 4, set ? "#7ae08c" : "#d8344a"); px(BX + 36, BY + 6, 2, 1, "#ffffff");

  // proofs drying on a line: each reply has three fields, and at most one is invalid until it is repaired
  px(18, 42, 118, 1, "#56566e");
  for (let i = 0; i < 7; i++) {
    const p = ((t * 0.16 + i * 0.37) % 1 + 1) % 1, bad = p < 0.45 ? i % 3 : -1, fixing = p >= 0.45 && p < 0.6 ? i % 3 : -1, ok = p >= 0.6;
    const x = 20 + i * 17, y = 43 + (Math.sin(t * 1.6 + i) > 0.4 ? 1 : 0);
    px(x + 1, y + 1, 13, 18, "#c0aa92"); px(x, y, 13, 18, "#ffffff"); px(x + 6, y - 2, 1, 3, "#c88a1c");
    for (let f = 0; f < 3; f++) {
      const col = f === bad ? "#d8344a" : f === fixing ? "#ffd050" : "#2a9a58";
      px(x + 2, y + 3 + f * 4, 2, 2, col); px(x + 5, y + 3 + f * 4, 6, 1, f === bad ? "#d8344a" : "#8e90a6");
    }
    if (ok) { px(x + 7, y + 14, 1, 1, "#2a9a58"); px(x + 8, y + 15, 1, 1, "#2a9a58"); px(x + 9, y + 14, 1, 1, "#2a9a58"); px(x + 10, y + 13, 1, 1, "#2a9a58"); }
  }

  // limestone paving
  const floor = g.createLinearGradient(0, 76, 0, 112);
  floor.addColorStop(0, "#cdb698"); floor.addColorStop(1, "#ead8b8");
  g.fillStyle = floor; g.fillRect(0, 76, STAGE_W, 40);
  for (let y = 76, r = 0, h = 4; y < 112; y += h, h += 1.5, r++) {
    px(0, y, STAGE_W, 1, "#b49c80");
    for (let x = (r % 2) * 11; x < STAGE_W; x += 22) px(x, y, 1, Math.ceil(h), "#b49c80");
  }
  // jacarandas at both edges, crowns swaying a pixel
  for (const [x, y, r] of [[4, 50, 15], [236, 52, 17], [190, 62, 9]] as const) {
    const sw = Math.round(Math.sin(t * 1.1 + x) * 0.8);
    px(x - 1, y, 3, 84 - y, "#4a2c2a"); px(x - 1, y, 1, 84 - y, "#9c6248");
    for (const [ox, oy, rr, c] of [[0, 0, r, "#4c3478"], [-2, -2, r - 2, "#7450a8"], [-r / 3, -r / 3, r * 0.55, "#9c78d0"]] as const) { g.fillStyle = c; g.beginPath(); g.arc(x + ox + sw, y + oy, rr, 0, Math.PI * 2); g.fill(); }
    for (let i = 0; i < r; i++) px(x + sw + Math.cos(i * 2.4) * r * 0.75, y + Math.sin(i * 2.4) * r * 0.75, 2, 1, i % 3 ? "#cdb0f0" : "#4c3478");
  }
  // canal in front, with a brace railing
  px(0, 114, STAGE_W, STAGE_H - 114, "#17707e"); px(0, 120, STAGE_W, STAGE_H - 120, "#0e4a5c");
  for (let i = 0; i < 16; i++) px(((i * 37 + t * 5) % (STAGE_W + 12)) - 12, 117 + ((i * 5) % 11), 5 + (i % 3) * 3, 1, i % 3 ? "#2f9c9e" : "#9ae4d4");
  px(0, 112, STAGE_W, 2, "#a08a74");
  px(0, 103, STAGE_W, 1, "#34324a"); px(0, 111, STAGE_W, 1, "#34324a");
  for (let x = 4; x < STAGE_W; x += 20) { brace(x, 103, "#34324a"); brace(x + 7, 103, "#34324a", true); px(x + 14, 101, 2, 11, "#34324a"); px(x + 14, 100, 2, 1, "#ffd050"); }
  // falling petals
  for (let i = 0; i < 14; i++) {
    const x = ((i * 59 + t * (6 + (i % 3) * 3)) % (STAGE_W + 10)) - 5 + Math.sin(t * 1.5 + i) * 3, y = (i * 31 + t * (8 + (i % 4) * 2)) % 112;
    px(x, y, 2, 1, i % 2 ? "#cdb0f0" : "#9c78d0");
  }
}

/** First-stage and reranker scores of the six pages on the reef's shelf; page 4 holds the evidence. Illustrative values: the two orders are sorted from them. */
const REEF_PAGES = [[9, 4], [8, 7], [7, 2], [6, 5], [5, 9], [3, 1]] as const;
const REEF_GOLD = 4, REEF_TOP_K = 3;
const reefRanks = (stage: 0 | 1) => {
  const order = REEF_PAGES.map((_, i) => i).sort((a, b) => REEF_PAGES[b][stage] - REEF_PAGES[a][stage]);
  return REEF_PAGES.map((_, i) => order.indexOf(i));
};
const REEF_RANKS = [reefRanks(0), reefRanks(1)] as const;

/** Retrieval Reef: the reading hall of a sunken library, open to an indigo drop-off. On the hall's long shelf, six pages stand in first-stage order (teal score bars) and the gold evidence page is below the top-3 cut-off, whose lamp is red. A second scorer rereads each page (magenta bars), the pages swim to their new ranks, and the evidence comes inside the cut-off: the lamp turns green. Lamp jellies pulse, a shoal crosses the blue, and seagrass sways on the sand in front. */
function reefBackdrop(g: CanvasRenderingContext2D, t: number) {
  const px = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
  const sea = g.createLinearGradient(0, 0, 0, 84);
  sea.addColorStop(0, "#3c9cb4"); sea.addColorStop(0.5, "#2e5c9c"); sea.addColorStop(1, "#1e3074");
  g.fillStyle = sea; g.fillRect(0, 0, STAGE_W, STAGE_H);
  // light shafts from the surface
  for (let i = 0; i < 5; i++) {
    const x = 20 + i * 52 + Math.sin(t * 0.3 + i) * 5;
    g.fillStyle = "#c8f4ec"; g.globalAlpha = 0.07 + 0.04 * Math.sin(t * 0.8 + i * 2);
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 12, 0); g.lineTo(x - 16, 84); g.lineTo(x - 42, 84); g.fill();
  }
  g.globalAlpha = 1;
  // far reef: sunken stacks with lit windows, and fan corals
  for (let i = 0; i < 9; i++) {
    const x = 126 + i * 14, h = 14 + ((i * 11) % 7) * 3;
    px(x, 80 - h, 11, h, "#24407e"); px(x, 80 - h, 11, 1, "#3c64a4"); px(x + 9, 80 - h, 2, h, "#1c3068");
    for (let y = 84 - h; y < 76; y += 5) px(x + 2, y, 6, 1, (i + y) % 3 ? "#1c3068" : "#78b4e4");
  }
  // shoal crossing the blue
  for (let i = 0; i < 11; i++) {
    const x = ((i * 9 + (i % 3) * 5 + t * 9) % (STAGE_W + 60)) - 30, y = 15 + ((i * 7) % 17) + Math.sin(t * 2 + i) * 1.5;
    px(x, y, 4, 2, "#a8dcec"); px(x + 1, y, 2, 1, "#ffffff"); px(x - 2, y + (Math.floor(t * 6 + i) % 2), 2, 1, "#78b4e4");
  }

  // the reading hall: shell-stone back wall, columns, and a scallop roof
  px(6, 26, 114, 54, "#5c5478"); px(6, 26, 114, 1, "#8c84a0");
  for (let y = 30, r = 0; y < 80; y += 7, r++) { px(6, y, 114, 1, "#4c4468"); for (let x = 6 + (r % 2) * 8; x < 120; x += 16) px(x, y, 1, 7, "#4c4468"); }
  for (let s = 0; s < 8; s++) { // scallops, ribbed
    const cx = 9 + s * 15.4;
    for (const [r, c] of [[9.5, "#a03c34"], [8, "#dc6440"], [5, "#f89868"]] as const) { g.fillStyle = c; g.beginPath(); g.arc(cx, 25, r, Math.PI, 0); g.fill(); }
    for (const d of [-5, 0, 5]) for (let r = 0; r < 7; r++) px(cx + (d * r) / 7, 24 - r, 1, 1, "#a03c34");
  }
  px(1, 25, 124, 3, "#bcb4c4"); px(1, 25, 124, 1, "#e8e0e4"); px(1, 28, 124, 1, "#34305c");
  for (const x of [4, 115]) { px(x, 29, 8, 51, "#bcb4c4"); px(x, 29, 2, 51, "#e8e0e4"); px(x + 6, 29, 2, 51, "#8c84a0"); px(x - 1, 29, 10, 3, "#e8e0e4"); px(x - 1, 77, 10, 3, "#8c84a0"); }

  // the shelf: six pages, reranked every cycle
  const cycle = 8, p = (t % cycle) / cycle;
  const ease = (v: number) => { const c = Math.max(0, Math.min(1, v)); return c * c * (3 - 2 * c); };
  const scored = p < 0.94 ? (p - 0.25) / 0.25 : 0; // second score, one page at a time
  const moved = p < 0.94 ? ease((p - 0.52) / 0.14) : 1 - ease((p - 0.94) / 0.06);
  const SX = 15, PW = 16, SY = 64;
  const goldRank = REEF_RANKS[0][REEF_GOLD] + (REEF_RANKS[1][REEF_GOLD] - REEF_RANKS[0][REEF_GOLD]) * moved;
  const found = goldRank < REEF_TOP_K - 0.5;
  px(13, 34, 101, 31, "#28204c");
  px(13, 34, REEF_TOP_K * PW + 1, 31, "#34407c");
  px(12, SY, 103, 3, "#a88050"); px(12, SY, 103, 1, "#d8ac70"); px(12, SY + 3, 103, 1, "#4a3428");
  for (const x of [20, 62, 104]) px(x, SY + 4, 3, 4, "#7c5838");
  REEF_PAGES.forEach(([first, second], i) => {
    const from = REEF_RANKS[0][i], to = REEF_RANKS[1][i], gold = i === REEF_GOLD;
    const x = SX + (from + (to - from) * moved) * PW, y = 47 - Math.sin(moved * Math.PI) * (to < from ? 4 : to > from ? -1 : 0);
    px(x, y, 13, 17, "#8c84a0"); px(x, y, 12, 16, "#ecead0"); px(x, y, 12, 1, "#ffffff");
    for (let l = 0; l < 4; l++) px(x + 2, y + 3 + l * 3, l === 3 ? 5 : 8, 1, "#a8a0b0");
    if (gold) { px(x + 1, y + 5, 10, 3, "#c08820"); px(x + 1, y + 5, 10, 2, "#ffd860"); }
    // score bars above the page: first stage, then the reranker's
    const reread = scored * REEF_PAGES.length > from + 0.5;
    px(x + 1, y - 2 - first, 4, first, "#3c9890"); px(x + 1, y - 2 - first, 4, 1, "#a0f4d8");
    if (reread) { px(x + 7, y - 2 - second, 4, second, "#bc4474"); px(x + 7, y - 2 - second, 4, 1, "#f898b0"); }
    else if (scored * REEF_PAGES.length > from - 0.5 && scored > 0) px(x - 1, y - 1, 14, 1, "#ffd860"); // being reread
  });
  // the cut-off after rank 3, with its lamp
  const cut = SX + REEF_TOP_K * PW - 2, lamp = found ? "#30d078" : "#e03048";
  for (let y = 35; y < 68; y += 4) px(cut, y, 1, 3, lamp);
  px(cut - 2, 30, 5, 4, "#101a38"); px(cut - 1, 31, 3, 2, lamp); px(cut - 1, 31, 1, 1, "#ffffff");

  // sand floor with ripples
  const floor = g.createLinearGradient(0, 80, 0, STAGE_H);
  floor.addColorStop(0, "#7c9ca0"); floor.addColorStop(0.5, "#b4bcaa"); floor.addColorStop(1, "#dcd8b8");
  g.fillStyle = floor; g.fillRect(0, 80, STAGE_W, STAGE_H - 80);
  px(0, 80, STAGE_W, 1, "#a8c4bc");
  for (let i = 0; i < 46; i++) { const y = 83 + ((i * 17) % 43), w = 6 + Math.floor((y - 80) / 4); px((i * 61) % STAGE_W, y, w, 1, i % 2 ? "#ecead0" : "#8ca4a0"); }
  // drifting caustics
  g.globalAlpha = 0.28;
  for (let i = 0; i < 16; i++) { const y = 84 + ((i * 11) % 40); px(((i * 47) % STAGE_W) + Math.sin(t * 0.9 + i) * 5, y, 9 + (i % 3) * 3, 1, "#ffffff"); }
  g.globalAlpha = 1;
  // fan corals either side of the foe's ground
  for (const [x, y, r] of [[132, 88, 15], [234, 90, 19]] as const) {
    const sw = Math.sin(t * 0.9 + x) * 1.5;
    px(x - 1, y - 3, 3, 5, "#4c2444");
    for (let b = -4; b <= 4; b++) for (let s = 2; s < r; s++) {
      const a = b * 0.27, bx = x + Math.sin(a) * s + (sw * s) / r, by = y - Math.cos(a) * s;
      px(bx, by, s < r * 0.5 ? 2 : 1, 1, s > r - 4 ? "#f898b0" : s % 4 === 0 ? "#80305c" : "#bc4474");
      if (s % 4 === 0 && b < 4) px(bx + 1, by, Math.max(1, Math.round(s * 0.24)), 1, "#80305c");
    }
  }
  // lamp jellies
  for (const [x, y0, s] of [[134, 30, 0], [229, 44, 2]] as const) {
    const y = y0 + Math.sin(t * 0.9 + s) * 4, open = Math.sin(t * 2.4 + s) > 0 ? 1 : 0;
    g.fillStyle = "#ffe8a0"; g.globalAlpha = 0.16; g.beginPath(); g.arc(x, y, 13, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
    px(x - 3, y - 4, 7, 1, "#ffd0a0"); px(x - 4 - open, y - 3, 9 + open * 2, 3, "#f89868"); px(x - 3, y - 3, 3, 1, "#ffffff"); px(x - 1, y - 1, 3, 2, "#ffd860");
    for (let l = 0; l < 4; l++) for (let k = 0; k < 6; k++) px(x - 4 + l * 2.6 + Math.sin(t * 3 + k * 0.8 + l) * 0.9, y + 1 + k, 1, 1, k % 3 ? "#ffd0a0" : "#dc6440");
  }
  // bubbles
  for (let i = 0; i < 12; i++) {
    const y = 112 - ((i * 23 + t * (9 + (i % 4) * 3)) % 116), x = 122 + ((i * 31) % 116) + Math.sin(t * 2 + i) * 2;
    px(x, y, 2, 2, "#78b4e4"); px(x, y, 1, 1, "#ffffff");
  }
  // seagrass in front
  for (let i = 0; i < 44; i++) {
    const x = i * 5.6 + ((i * 7) % 4), h = 5 + ((i * 5) % 8);
    for (let s = 0; s < h; s++) px(x + Math.sin(t * 1.3 + i * 0.5) * (s / h) * 2.5, STAGE_H - 1 - s, s < h / 2 ? 2 : 1, 1, s > h - 3 ? "#74c8a4" : i % 2 ? "#2a7880" : "#1c5a6c");
  }
}

function backdrop(g: CanvasRenderingContext2D, t: number, theme: StageTheme = "grid") {
  if (theme === "vale") return valeBackdrop(g, t);
  if (theme === "gorge") return gorgeBackdrop(g, t);
  if (theme === "peaks") return peaksBackdrop(g, t);
  if (theme === "grove") return groveBackdrop(g, t);
  if (theme === "market") return marketBackdrop(g, t);
  if (theme === "nest") return nestBackdrop(g, t);
  if (theme === "caverns") return cavernsBackdrop(g, t);
  if (theme === "rapids") return rapidsBackdrop(g, t);
  if (theme === "atoll") return atollBackdrop(g, t);
  if (theme === "tundra") return tundraBackdrop(g, t);
  if (theme === "peaks-pretrain") return peaksPretrainBackdrop(g, t);
  if (theme === "terraces") return terracesBackdrop(g, t);
  if (theme === "interchange") return interchangeBackdrop(g, t);
  if (theme === "plaza") return plazaBackdrop(g, t);
  if (theme === "reef") return reefBackdrop(g, t);
  const sky = g.createLinearGradient(0, 0, 0, 78);
  sky.addColorStop(0, "#0d1033");
  sky.addColorStop(1, "#2a2a6e");
  g.fillStyle = sky;
  g.fillRect(0, 0, STAGE_W, STAGE_H);
  // a drifting field of tiny "activation" dots
  for (let i = 0; i < 28; i++) {
    const x = (i * 53 + t * (4 + (i % 5))) % STAGE_W;
    const y = 6 + ((i * 29) % 62);
    g.fillStyle = i % 3 === 0 ? "#5eead4" : "#8b8fe8";
    g.globalAlpha = 0.35 + 0.35 * Math.sin(t * 2 + i);
    g.fillRect(Math.floor(x), y, 1, 1);
  }
  g.globalAlpha = 1;
  // distant layered-network skyline
  for (let i = 0; i < 9; i++) {
    const bx = i * 28 - 4;
    const bh = 14 + ((i * 7) % 5) * 5;
    g.fillStyle = "#1a1c52";
    g.fillRect(bx, 78 - bh, 20, bh);
    g.fillStyle = "#2c2f7a";
    for (let r = 0; r < bh - 4; r += 6) g.fillRect(bx + 3, 78 - bh + 3 + r, 3, 2);
  }
  // floor: perspective grid
  const floor = g.createLinearGradient(0, 78, 0, STAGE_H);
  floor.addColorStop(0, "#14304a");
  floor.addColorStop(1, "#0b1a2c");
  g.fillStyle = floor;
  g.fillRect(0, 78, STAGE_W, STAGE_H - 78);
  g.strokeStyle = "rgba(94,234,212,0.28)";
  g.lineWidth = 1;
  for (let i = -6; i <= 14; i++) {
    g.beginPath();
    g.moveTo(STAGE_W / 2 + (i - 4) * 10, 78);
    g.lineTo(STAGE_W / 2 + (i - 4) * 34, STAGE_H);
    g.stroke();
  }
  for (let k = 0; k < 5; k++) {
    const y = 78 + (k * k * 2.2 + 4 + ((t * 6) % 4));
    if (y < STAGE_H) g.fillRect(0, Math.floor(y), STAGE_W, 1);
  }
}

function platform(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) {
  g.fillStyle = "#0a1220";
  g.beginPath();
  g.ellipse(cx, cy + 3, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#26466b";
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#5eead4";
  g.stroke();
}

function bar(g: CanvasRenderingContext2D, x: number, y: number, w: number, frac: number, label: string) {
  g.fillStyle = "rgba(8,10,28,0.85)";
  g.fillRect(x, y, w, 15);
  g.strokeStyle = "#8b8fe8";
  g.strokeRect(x + 0.5, y + 0.5, w - 1, 14);
  g.fillStyle = "#e7e9f6";
  g.font = "7px monospace";
  g.fillText(label, x + 3, y + 7);
  g.fillStyle = "#0b1a2c";
  g.fillRect(x + 3, y + 9, w - 6, 3);
  g.fillStyle = frac > 0.5 ? "#4ade80" : frac > 0.25 ? "#facc15" : "#f87171";
  g.fillRect(x + 3, y + 9, Math.round((w - 6) * Math.max(0, Math.min(1, frac))), 3);
}

/** Layout overrides for foes bigger than the 64px Noise minion (96px guardians). */
export interface StageOpts {
  theme?: StageTheme;
  foeLabel?: string;
  foeAt?: { x: number; y: number };
  foePlatform?: { cx: number; cy: number };
  foeBarAt?: { x: number; y: number };
}

export function drawBattle(g: CanvasRenderingContext2D, foe: SpriteDef, hero: SpriteDef, fx: StageFx, opts: StageOpts = {}) {
  const foeAt = opts.foeAt ?? { x: 144, y: 40 };
  const fp = opts.foePlatform ?? { cx: 176, cy: 92 };
  g.imageSmoothingEnabled = false;
  g.save();
  if (fx.shake > 0) g.translate(Math.round((Math.random() - 0.5) * 4 * fx.shake), Math.round((Math.random() - 0.5) * 3 * fx.shake));
  backdrop(g, fx.t, opts.theme);
  platform(g, fp.cx, fp.cy, 40, 7);
  platform(g, 62, 122, 46, 8);

  // foe (Noise minion): idle bob, hurt flash + recoil, faint sink
  const foeHurt = fx.foeHitAt >= 0 && fx.foeHitAt < 0.35;
  const foeAnim = fx.foeDown ? "faint" : foeHurt ? "hurt" : "idle";
  const faintT = fx.foeDown ? Math.min(1, Math.max(0, fx.foeHitAt) / 0.9) : 0;
  const fi = fx.foeDown ? Math.min(3, Math.floor(faintT * 4)) : frameFor(foe, foeAnim, fx.t);
  const bob = fx.foeDown ? 0 : Math.round(Math.sin(fx.t * 3) * 1.5);
  const recoil = foeHurt ? Math.round(6 * (1 - fx.foeHitAt / 0.35)) : 0;
  g.globalAlpha = 1 - faintT * 0.9;
  g.drawImage(sprite(foe, foeAnim, fi, foeHurt && Math.floor(fx.foeHitAt * 24) % 2 === 0 ? "white" : "none"), foeAt.x + recoil, foeAt.y + bob + Math.round(faintT * 14));
  g.globalAlpha = 1;

  // hero (back sprite): lunge on attack, flash when countered
  const atk = fx.attackAt >= 0 && fx.attackAt < 0.4;
  const hurt = fx.hurtAt >= 0 && fx.hurtAt < 0.35;
  const heroAnim = fx.playerDown ? "faint" : hurt ? "hurt" : atk ? "attack" : "idle";
  const hf = fx.playerDown ? 2 : frameFor(hero, heroAnim, heroAnim === "attack" ? fx.attackAt : heroAnim === "hurt" ? fx.hurtAt : fx.t);
  const lunge = atk ? Math.round(Math.sin((fx.attackAt / 0.4) * Math.PI) * 26) : 0;
  const hbob = Math.round(Math.sin(fx.t * 3 + 1) * 1.5);
  g.drawImage(sprite(hero, heroAnim, hf, hurt && Math.floor(fx.hurtAt * 24) % 2 === 0 ? "white" : "none"), 30 + lunge, 66 + hbob);
  if (atk && fx.attackAt > 0.12) {
    // signal bolt travelling to the foe
    const p = Math.min(1, (fx.attackAt - 0.12) / 0.2);
    g.fillStyle = "#fde047";
    g.fillRect(Math.round(80 + p * 84), Math.round(90 - p * 30), 5, 3);
    g.fillStyle = "#fff";
    g.fillRect(Math.round(81 + p * 84), Math.round(91 - p * 30), 2, 1);
  }

  bar(g, opts.foeBarAt?.x ?? 148, opts.foeBarAt?.y ?? 5, 90, fx.foeHp, opts.foeLabel ?? "NOISE MINION");
  bar(g, 6, 5, 90, fx.playerHp, "NEURON-PUP");

  g.font = "bold 10px monospace";
  for (const f of fx.floaters) {
    g.globalAlpha = Math.max(0, 1 - f.age / 1.0);
    g.fillStyle = "#000";
    g.fillText(f.text, f.x + 1, f.y - f.age * 22 + 1);
    g.fillStyle = f.color;
    g.fillText(f.text, f.x, f.y - f.age * 22);
  }
  g.globalAlpha = 1;
  g.restore();
}
