import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { rng } from "../lib/cards/rng";
import { beamSearch, generate, nextTokenProbs, sampleIndex, type NextLogits } from "../lib/solvers/decoding";

const python = findPython() as string;
const LAB = join(process.cwd(), "content/labs/forge-sampling");

/** Runs Python with the Lab reference loaded; `script` reads JSON from stdin and prints JSON. */
function runReference(script: string, input: unknown): unknown {
  const prelude = `import json, sys\nimport numpy as np\nexec(open(${JSON.stringify(join(LAB, "reference/solution.py"))}).read())\n`;
  const r = spawnSync(python, ["-I", "-c", prelude + script], { input: JSON.stringify(input), encoding: "utf8", timeout: 120_000 });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

const normal = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

type Case = { logits: number[]; previous: number[]; temperature: number; topK: number | null; topP: number | null; penalty: number; u: number };

describe("forge-sampling Lab agrees with the TS solver (lib/solvers/decoding.ts)", () => {
  it("next-token distributions and inverse-CDF draws match on 200 seeded settings", () => {
    const r = rng(1515);
    const cases: Case[] = Array.from({ length: 200 }, (_, i) => ({
      logits: Array.from({ length: 9 }, () => 2.5 * normal(r)),
      previous: Array.from({ length: Math.floor(r() * 5) }, () => Math.floor(r() * 9)),
      temperature: [0, 0.4, 1, 1.7][i % 4],
      topK: [null, 1, 4][i % 3],
      topP: [null, 0.6, 0.92][Math.floor(i / 3) % 3],
      penalty: [1, 1.3, 2][Math.floor(i / 2) % 3],
      u: r(),
    }));
    const got = runReference(
      `out = []\nfor c in json.load(sys.stdin):\n    p = next_token_probs(np.array(c["logits"]), c["previous"], c["temperature"], c["topK"], c["topP"], c["penalty"])\n    out.append({"probs": p.tolist(), "id": sample_from(p, c["u"])})\nprint(json.dumps(out))`,
      cases,
    ) as { probs: number[]; id: number }[];
    cases.forEach((c, i) => {
      const want = nextTokenProbs(c.logits, c.previous, { temperature: c.temperature, topK: c.topK ?? undefined, topP: c.topP ?? undefined, repetitionPenalty: c.penalty });
      got[i].probs.forEach((p, j) => expect(p).toBeCloseTo(want[j], 12));
      expect(got[i].id).toBe(sampleIndex(want, c.u));
    });
  }, 120_000);

  it("seeded generation and beam search match on random bigram models", () => {
    const r = rng(77);
    const models = Array.from({ length: 6 }, () => ({
      start: Array.from({ length: 5 }, () => 1.5 * normal(r)),
      table: Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => 1.5 * normal(r))),
      us: Array.from({ length: 10 }, () => r()),
    }));
    const got = runReference(
      `out = []\nfor m in json.load(sys.stdin):\n    model = lambda prefix, m=m: np.array(m["start"] if not prefix else m["table"][prefix[-1]])\n    gen = generate(model, [1], 10, m["us"], eos=4, temperature=0.8, top_k=4, top_p=0.9, penalty=1.5)\n    beams = beam_search(model, [1], 3, 4, eos=4, length_penalty=0.7)\n    out.append({"gen": gen, "beams": [[t, s] for t, s in beams]})\nprint(json.dumps(out))`,
      models,
    ) as { gen: number[]; beams: [number[], number][] }[];
    models.forEach((m, i) => {
      const model: NextLogits = (prefix) => (prefix.length === 0 ? m.start : m.table[prefix[prefix.length - 1]]);
      let k = 0;
      const gen = generate(model, [1], { maxNewTokens: 10, eos: 4, temperature: 0.8, topK: 4, topP: 0.9, repetitionPenalty: 1.5, random: () => m.us[k++] });
      expect(got[i].gen).toEqual(gen);
      const beams = beamSearch(model, [1], { beamWidth: 3, maxNewTokens: 4, eos: 4, lengthPenalty: 0.7 });
      expect(got[i].beams.map((b) => b[0])).toEqual(beams.map((b) => b.tokens));
      got[i].beams.forEach((b, j) => expect(b[1]).toBeCloseTo(beams[j].logProb, 10));
    });
  }, 120_000);
});
