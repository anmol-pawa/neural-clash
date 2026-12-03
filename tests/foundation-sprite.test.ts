import { describe, expect, it } from "vitest";
import { LOGITS, TEMPERATURE, rollout, sampleFrom } from "../scripts/art/neuron-pup-foundation.mjs";
import { sampleIndex, temperatureProbs } from "@/lib/solvers/decoding";
import { NEURON_PUP_FOUNDATION } from "@/game/sprites/creatures/neuron-pup-foundation";

type Step = { prev: number; probs: number[]; u: number; next: number };

describe("Foundation sprite: the belly is a real sampling rollout", () => {
  const steps = rollout(0, 4) as Step[];

  it("each frame's bars are softmax(logits / T) and the pick is the inverse-CDF sample", () => {
    for (const s of steps) {
      const ref = temperatureProbs(LOGITS[s.prev], TEMPERATURE);
      s.probs.forEach((p, k) => expect(p).toBeCloseTo(ref[k]!, 12));
      expect(s.next).toBe(sampleIndex(ref, s.u));
      expect(s.next).toBe(sampleFrom(s.probs, s.u));
    }
  });

  it("is autoregressive: each step conditions on the previous pick", () => {
    for (let t = 1; t < steps.length; t++) expect(steps[t]!.prev).toBe(steps[t - 1]!.next);
  });

  it("shows sampling, not greedy: at least one frame picks a token that is not the argmax", () => {
    const notArgmax = steps.filter((s) => s.next !== s.probs.indexOf(Math.max(...s.probs)));
    expect(notArgmax.length).toBeGreaterThan(0);
  });

  it("idle frames differ (the animation actually moves)", () => {
    const idle = NEURON_PUP_FOUNDATION.anims.idle!;
    expect(new Set(idle.map((f) => f.join("\n"))).size).toBe(idle.length);
  });
});
