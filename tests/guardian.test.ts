import { describe, expect, it } from "vitest";
import { PYTHON_DECK } from "@/lib/cards/samples";
import { check } from "@/lib/cards/check";
import type { Card, Response } from "@/lib/cards/types";
import {
  GUARDIAN_ID, progressOf, resumeGuardian, guardianAdvanceFromCards, guardianAnswer, guardianFight, guardianLabResult, guardianNext, phaseProgress, startGuardian, summarizeGuardian,
  type GuardianState,
} from "@/lib/guardian/portGuardian";
import { labById } from "@/lib/labs/catalog";

const mcq = PYTHON_DECK.cards.filter((c): c is Extract<Card, { kind: "mcq" }> => c.kind === "mcq");
const right = (c: Card): Response => ({ kind: "mcq", choice: (c as Extract<Card, { kind: "mcq" }>).answer }) as Response;
const wrong = (c: Card): Response => ({ kind: "mcq", choice: ((c as Extract<Card, { kind: "mcq" }>).answer + 1) % (c as Extract<Card, { kind: "mcq" }>).choices.length }) as Response;

function playCards(s: GuardianState, pick: (c: Card) => Response): GuardianState {
  let g = s;
  for (let i = 0; i < 200 && g.phase === "cards" && g.cards.current; i++) {
    g = guardianAnswer(g, pick(g.cards.current));
    if (g.phase === "cards") g = guardianNext(g);
  }
  return g;
}

describe("Python Port guardian", () => {
  it("the deck used here has MCQ cards and the helpers answer them correctly", () => {
    expect(mcq.length).toBeGreaterThan(10);
    expect(check(mcq[0], right(mcq[0])).correct).toBe(true);
    expect(check(mcq[0], wrong(mcq[0])).correct).toBe(false);
  });

  it("every phase, in order, ends in a badge", () => {
    let g = startGuardian(mcq, "np-softmax-rows");
    expect(g.phase).toBe("cards");
    expect(phaseProgress(g)).toBe(0);
    g = playCards(g, right);
    expect(g.cards.phase).toBe("won");
    g = guardianAdvanceFromCards(g);
    expect(g.phase).toBe("lab");
    g = guardianLabResult(g, false);
    expect(g.phase).toBe("lab");
    expect(g.labAttempts).toBe(1);
    g = guardianLabResult(g, true);
    expect(g.phase).toBe("training");
    expect(phaseProgress(g)).toBe(2);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(g.phase).toBe("won");
    const sum = summarizeGuardian(g);
    expect(sum.cleared).toBe(true);
    expect(sum.badge).toBe("Indent Badge");
    expect(GUARDIAN_ID).toBe("guardian:python-port");
  });

  it("running out of hearts in the cards phase loses and cannot be advanced", () => {
    let g = playCards(startGuardian(mcq, "np-softmax-rows"), wrong);
    expect(g.phase).toBe("lost");
    expect(g.lostIn).toBe("cards");
    expect(guardianAdvanceFromCards(g)).toBe(g);
    expect(guardianLabResult(g, true)).toBe(g);
    expect(summarizeGuardian(g).badge).toBeNull();
    g = guardianNext(g);
    expect(g.phase).toBe("lost");
  });

  it("phases cannot be skipped", () => {
    const g = startGuardian(mcq, "np-softmax-rows");
    expect(guardianLabResult(g, true)).toBe(g);
    expect(guardianFight(g, { attack: 100, defence: 100, speed: 100 })).toBe(g);
    expect(guardianAdvanceFromCards(g)).toBe(g);
  });

  it("a weak companion loses the training fight but may retry with better stats", () => {
    let g = startGuardian(mcq, "np-softmax-rows");
    g = guardianAdvanceFromCards(playCards(g, right));
    g = guardianLabResult(g, true);
    g = guardianFight(g, { attack: 20, defence: 5, speed: 80 });
    expect(g.phase).toBe("training");
    expect(g.lostIn).toBe("training");
    expect(g.fight?.won).toBe(false);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(g.phase).toBe("won");
  });

  it("the lab phase uses a real Python Port lab package", () => {
    const lab = labById("np-softmax-rows");
    expect(lab?.phase).toBe("python-port");
  });
});

import { spriteById } from "@/game/sprites/roster";
describe("Warden Indent sprite", () => {
  it("is a registered 96×96 boss sprite with the full animation set", () => {
    const s = spriteById("warden-indent");
    expect(s).toBeDefined();
    expect(s!.w).toBe(96);
    expect(s!.h).toBe(96);
    for (const a of ["idle", "attack", "hurt", "faint"]) expect(s!.anims[a].length).toBeGreaterThanOrEqual(3);
  });

  it("resumes a run from saved progress without skipping the training fight", () => {
    expect(resumeGuardian(mcq, "x", null).phase).toBe("cards");
    expect(resumeGuardian(mcq, "x", { cards: false, lab: false }).phase).toBe("cards");
    const inLab = resumeGuardian(mcq, "x", { cards: true, lab: false });
    expect(inLab.phase).toBe("lab");
    expect(guardianLabResult(inLab, true).phase).toBe("training");
    const inTraining = resumeGuardian(mcq, "x", { cards: true, lab: true });
    expect(inTraining.phase).toBe("training");
    expect(inTraining.fight).toBeNull();
    expect(progressOf(inTraining)).toEqual({ cards: true, lab: true });
    expect(progressOf(inLab)).toEqual({ cards: true, lab: false });
    expect(progressOf(startGuardian(mcq, "x"))).toEqual({ cards: false, lab: false });
  });
});

/** Test-only oracle: the response that `check` accepts for any card kind. */
function correctResponse(c: Card): Response {
  switch (c.kind) {
    case "mcq": return { kind: "mcq", choice: c.answer };
    case "curve": return { kind: "curve", choice: c.answer };
    case "multi": return { kind: "multi", choices: c.answers };
    case "derive": return { kind: "derive", values: c.answers };
    case "shape": return { kind: "shape", shape: c.answer };
    case "metric": return { kind: "metric", value: c.answer };
    case "bug": return { kind: "bug", line: c.line };
  }
}

describe("guardian definitions", () => {
  it("each guardian points at real content: deck cards, a Lab, a sprite and a unique id/route", async () => {
    const { GUARDIANS, VALE_GUARDIAN } = await import("@/lib/guardian/defs");
    const { spriteById } = await import("@/game/sprites/roster");
    const { LINALG_DECK } = await import("@/lib/cards/samples");
    expect(new Set(GUARDIANS.map((g) => g.id)).size).toBe(GUARDIANS.length);
    expect(new Set(GUARDIANS.map((g) => g.slug)).size).toBe(GUARDIANS.length);
    for (const g of GUARDIANS) {
      expect(labById(g.labId), g.id).toBeTruthy();
      expect(spriteById(g.spriteId), g.id).toBeTruthy();
    }
    expect(LINALG_DECK.cards.length).toBeGreaterThanOrEqual(30);
    expect(VALE_GUARDIAN.labId).toBe("pca-svd");
  });

  it("Warden Basis runs on the linalg deck and awards the Basis Badge", async () => {
    const { VALE_GUARDIAN } = await import("@/lib/guardian/defs");
    const { LINALG_DECK } = await import("@/lib/cards/samples");
    let g = startGuardian(LINALG_DECK.cards, VALE_GUARDIAN.labId);
    for (let i = 0; i < 100 && g.phase === "cards" && g.cards.current; i++) {
      g = guardianAnswer(g, correctResponse(g.cards.current));
      if (g.phase === "cards") g = guardianNext(g);
    }
    expect(g.cards.phase).toBe("won");
    g = guardianLabResult(guardianAdvanceFromCards(g), true);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(summarizeGuardian(g, VALE_GUARDIAN.badge).badge).toBe("Basis Badge");
  });
});

describe("Warden Chain", () => {
  it("runs on the calculus deck with the forge-value Lab and awards the Chain Badge", async () => {
    const { GORGE_GUARDIAN } = await import("@/lib/guardian/defs");
    const { CALCULUS_DECK } = await import("@/lib/cards/samples");
    expect(CALCULUS_DECK.cards.length).toBeGreaterThanOrEqual(30);
    expect(labById(GORGE_GUARDIAN.labId)).toBeTruthy();
    let g = startGuardian(CALCULUS_DECK.cards, GORGE_GUARDIAN.labId);
    for (let i = 0; i < 100 && g.phase === "cards" && g.cards.current; i++) {
      g = guardianAnswer(g, correctResponse(g.cards.current));
      if (g.phase === "cards") g = guardianNext(g);
    }
    expect(g.cards.phase).toBe("won");
    g = guardianLabResult(guardianAdvanceFromCards(g), true);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(summarizeGuardian(g, GORGE_GUARDIAN.badge).badge).toBe("Chain Badge");
  });
});

describe("Warden Bell", () => {
  it("runs on the probability deck with the prob-mle Lab and awards the Bell Badge", async () => {
    const { PEAKS_GUARDIAN } = await import("@/lib/guardian/defs");
    const { PROBABILITY_DECK } = await import("@/lib/cards/samples");
    expect(PROBABILITY_DECK.cards.length).toBeGreaterThanOrEqual(30);
    expect(labById(PEAKS_GUARDIAN.labId)).toBeTruthy();
    let g = startGuardian(PROBABILITY_DECK.cards, PEAKS_GUARDIAN.labId);
    for (let i = 0; i < 100 && g.phase === "cards" && g.cards.current; i++) {
      g = guardianAnswer(g, correctResponse(g.cards.current));
      if (g.phase === "cards") g = guardianNext(g);
    }
    expect(g.cards.phase).toBe("won");
    g = guardianLabResult(guardianAdvanceFromCards(g), true);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(summarizeGuardian(g, PEAKS_GUARDIAN.badge).badge).toBe("Bell Badge");
  });
});

describe("Warden Split sprite", () => {
  it("is a registered 96×96 boss sprite with distinct animation frames", () => {
    const s = spriteById("warden-split");
    expect(s).toBeDefined();
    expect(s!.w).toBe(96);
    expect(s!.h).toBe(96);
    for (const a of ["idle", "attack", "hurt", "faint"]) expect(s!.anims[a].length).toBeGreaterThanOrEqual(3);
    expect(new Set(s!.anims.idle.map((f) => f.join("\n"))).size).toBe(s!.anims.idle.length);
  });
});

describe("Metric Market boss sprites", () => {
  for (const id of ["leakage", "imbalance-swarm", "drift", "heedray", "mergodon", "routhorn", "graftox", "cachelon", "mandibrace", "rankraken"]) {
    it(`${id} is a registered 96×96 sprite with distinct animation frames`, () => {
      const s = spriteById(id);
      expect(s).toBeDefined();
      expect(s!.w).toBe(96);
      expect(s!.h).toBe(96);
      for (const a of ["idle", "attack", "hurt", "faint"]) expect(s!.anims[a].length).toBeGreaterThanOrEqual(3);
      for (const a of Object.values(s!.anims)) expect(new Set(a.map((f) => f.join("\n"))).size).toBe(a.length);
    });
  }
});

describe("Warden Split", () => {
  it("runs on the classic deck with the classic-cluster Lab and awards the Split Badge", async () => {
    const { GROVE_GUARDIAN } = await import("@/lib/guardian/defs");
    const { CLASSIC_DECK } = await import("@/lib/cards/samples");
    expect(CLASSIC_DECK.cards.length).toBeGreaterThanOrEqual(30);
    expect(labById(GROVE_GUARDIAN.labId)).toBeTruthy();
    let g = startGuardian(CLASSIC_DECK.cards, GROVE_GUARDIAN.labId);
    for (let i = 0; i < 100 && g.phase === "cards" && g.cards.current; i++) {
      g = guardianAnswer(g, correctResponse(g.cards.current));
      if (g.phase === "cards") g = guardianNext(g);
    }
    expect(g.cards.phase).toBe("won");
    g = guardianLabResult(guardianAdvanceFromCards(g), true);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(summarizeGuardian(g, GROVE_GUARDIAN.badge).badge).toBe("Split Badge");
  });
});

describe("Metric Market bosses", () => {
  for (const key of ["LEAKAGE_BOSS", "SWARM_BOSS"] as const) {
    it(`${key} runs on the metrics deck with its Lab and awards its badge`, async () => {
      const defs = await import("@/lib/guardian/defs");
      const { METRICS_DECK } = await import("@/lib/cards/samples");
      const def = defs[key];
      expect(spriteById(def.spriteId)).toBeTruthy();
      expect(labById(def.labId)).toBeTruthy();
      expect(def.theme).toBe("market");
      let g = startGuardian(METRICS_DECK.cards, def.labId);
      for (let i = 0; i < 100 && g.phase === "cards" && g.cards.current; i++) {
        g = guardianAnswer(g, correctResponse(g.cards.current));
        if (g.phase === "cards") g = guardianNext(g);
      }
      expect(g.cards.phase).toBe("won");
      g = guardianLabResult(guardianAdvanceFromCards(g), true);
      g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
      expect(summarizeGuardian(g, def.badge).badge).toBe(def.badge);
    });
  }
  it("Dimwarden runs on the neural-network deck with the MLP Lab and awards its badge", async () => {
    const { NEST_GUARDIAN } = await import("@/lib/guardian/defs");
    const { NN_DECK } = await import("@/lib/cards/samples");
    expect(spriteById(NEST_GUARDIAN.spriteId)).toBeTruthy();
    expect(labById(NEST_GUARDIAN.labId)).toBeTruthy();
    expect(NEST_GUARDIAN.theme).toBe("nest");
    let g = startGuardian(NN_DECK.cards, NEST_GUARDIAN.labId);
    for (let i = 0; i < 100 && g.phase === "cards" && g.cards.current; i++) {
      g = guardianAnswer(g, correctResponse(g.cards.current));
      if (g.phase === "cards") g = guardianNext(g);
    }
    expect(g.cards.phase).toBe("won");
    g = guardianLabResult(guardianAdvanceFromCards(g), true);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(summarizeGuardian(g, NEST_GUARDIAN.badge).badge).toBe(NEST_GUARDIAN.badge);
  });
  it("Scanwarden runs on the CNN deck with the conv Lab and awards its badge", async () => {
    const { CAVERNS_GUARDIAN } = await import("@/lib/guardian/defs");
    const { CNN_DECK } = await import("@/lib/cards/samples");
    expect(spriteById(CAVERNS_GUARDIAN.spriteId)).toBeTruthy();
    expect(labById(CAVERNS_GUARDIAN.labId)).toBeTruthy();
    expect(CAVERNS_GUARDIAN.theme).toBe("caverns");
    let g = startGuardian(CNN_DECK.cards, CAVERNS_GUARDIAN.labId);
    for (let i = 0; i < 100 && g.phase === "cards" && g.cards.current; i++) {
      g = guardianAnswer(g, correctResponse(g.cards.current));
      if (g.phase === "cards") g = guardianNext(g);
    }
    expect(g.cards.phase).toBe("won");
    g = guardianLabResult(guardianAdvanceFromCards(g), true);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(summarizeGuardian(g, CAVERNS_GUARDIAN.badge).badge).toBe(CAVERNS_GUARDIAN.badge);
  });
  it("Loopwyrm runs on the sequence deck with the RNN Lab and awards its badge", async () => {
    const { RAPIDS_GUARDIAN } = await import("@/lib/guardian/defs");
    const { SEQ_DECK } = await import("@/lib/cards/samples");
    expect(spriteById(RAPIDS_GUARDIAN.spriteId)).toBeTruthy();
    expect(labById(RAPIDS_GUARDIAN.labId)).toBeTruthy();
    expect(RAPIDS_GUARDIAN.theme).toBe("rapids");
    let g = startGuardian(SEQ_DECK.cards, RAPIDS_GUARDIAN.labId);
    for (let i = 0; i < 100 && g.phase === "cards" && g.cards.current; i++) {
      g = guardianAnswer(g, correctResponse(g.cards.current));
      if (g.phase === "cards") g = guardianNext(g);
    }
    expect(g.cards.phase).toBe("won");
    g = guardianLabResult(guardianAdvanceFromCards(g), true);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(summarizeGuardian(g, RAPIDS_GUARDIAN.badge).badge).toBe(RAPIDS_GUARDIAN.badge);
  });
  it("Drift runs on the drift deck with the RNN Lab and awards its badge", async () => {
    const { DRIFT_BOSS, RAPIDS_GUARDIAN } = await import("@/lib/guardian/defs");
    const { DRIFT_DECK } = await import("@/lib/cards/samples");
    expect(spriteById(DRIFT_BOSS.spriteId)).toBeTruthy();
    expect(labById(DRIFT_BOSS.labId)).toBeTruthy();
    expect(DRIFT_BOSS.theme).toBe("rapids");
    expect(DRIFT_BOSS.badge).not.toBe(RAPIDS_GUARDIAN.badge);
    let g = startGuardian(DRIFT_DECK.cards, DRIFT_BOSS.labId);
    for (let i = 0; i < 100 && g.phase === "cards" && g.cards.current; i++) {
      g = guardianAnswer(g, correctResponse(g.cards.current));
      if (g.phase === "cards") g = guardianNext(g);
    }
    expect(g.cards.phase).toBe("won");
    g = guardianLabResult(guardianAdvanceFromCards(g), true);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(summarizeGuardian(g, DRIFT_BOSS.badge).badge).toBe(DRIFT_BOSS.badge);
  });
  it("Heedray runs on the attention deck with the attention Lab and awards its badge", async () => {
    const { ATOLL_GUARDIAN, DRIFT_BOSS } = await import("@/lib/guardian/defs");
    const { ATTENTION_DECK } = await import("@/lib/cards/samples");
    expect(spriteById(ATOLL_GUARDIAN.spriteId)).toBeTruthy();
    expect(labById(ATOLL_GUARDIAN.labId)).toBeTruthy();
    expect(ATOLL_GUARDIAN.theme).toBe("atoll");
    expect(ATOLL_GUARDIAN.badge).not.toBe(DRIFT_BOSS.badge);
    let g = startGuardian(ATTENTION_DECK.cards, ATOLL_GUARDIAN.labId);
    for (let i = 0; i < 100 && g.phase === "cards" && g.cards.current; i++) {
      g = guardianAnswer(g, correctResponse(g.cards.current));
      if (g.phase === "cards") g = guardianNext(g);
    }
    expect(g.cards.phase).toBe("won");
    g = guardianLabResult(guardianAdvanceFromCards(g), true);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(summarizeGuardian(g, ATOLL_GUARDIAN.badge).badge).toBe(ATOLL_GUARDIAN.badge);
  });
  it("Mergodon runs on the tokens deck with the BPE Lab and awards its badge", async () => {
    const { TUNDRA_GUARDIAN, GUARDIANS } = await import("@/lib/guardian/defs");
    const { TOKENS_DECK } = await import("@/lib/cards/samples");
    const s = spriteById(TUNDRA_GUARDIAN.spriteId);
    expect(s?.w).toBe(96);
    expect(labById(TUNDRA_GUARDIAN.labId)).toBeTruthy();
    expect(TUNDRA_GUARDIAN.theme).toBe("tundra");
    expect(GUARDIANS.filter((d) => d.badge === TUNDRA_GUARDIAN.badge)).toHaveLength(1);
    let g = startGuardian(TOKENS_DECK.cards, TUNDRA_GUARDIAN.labId);
    for (let i = 0; i < 100 && g.phase === "cards" && g.cards.current; i++) {
      g = guardianAnswer(g, correctResponse(g.cards.current));
      if (g.phase === "cards") g = guardianNext(g);
    }
    expect(g.cards.phase).toBe("won");
    g = guardianLabResult(guardianAdvanceFromCards(g), true);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(summarizeGuardian(g, TUNDRA_GUARDIAN.badge).badge).toBe(TUNDRA_GUARDIAN.badge);
  });
  it("Routhorn runs on the pretrain deck with the MoE Lab and awards its badge", async () => {
    const { PRETRAIN_GUARDIAN, GUARDIANS, guardianHref } = await import("@/lib/guardian/defs");
    const { PRETRAIN_DECK } = await import("@/lib/cards/samples");
    const s = spriteById(PRETRAIN_GUARDIAN.spriteId);
    expect(s?.w).toBe(96);
    expect(labById(PRETRAIN_GUARDIAN.labId)).toBeTruthy();
    expect(PRETRAIN_GUARDIAN.theme).toBe("peaks-pretrain");
    expect(guardianHref(PRETRAIN_GUARDIAN)).toBe("/guardian/pretrain");
    expect(GUARDIANS.filter((d) => d.badge === PRETRAIN_GUARDIAN.badge)).toHaveLength(1);
    expect(GUARDIANS.filter((d) => d.slug === PRETRAIN_GUARDIAN.slug)).toHaveLength(1);
    let g = startGuardian(PRETRAIN_DECK.cards, PRETRAIN_GUARDIAN.labId);
    for (let i = 0; i < 100 && g.phase === "cards" && g.cards.current; i++) {
      g = guardianAnswer(g, correctResponse(g.cards.current));
      if (g.phase === "cards") g = guardianNext(g);
    }
    expect(g.cards.phase).toBe("won");
    g = guardianLabResult(guardianAdvanceFromCards(g), true);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(summarizeGuardian(g, PRETRAIN_GUARDIAN.badge).badge).toBe(PRETRAIN_GUARDIAN.badge);
  });
  it("Graftox runs on the tuning deck with the LoRA Lab and awards its badge", async () => {
    const { TERRACES_GUARDIAN, GUARDIANS, guardianHref } = await import("@/lib/guardian/defs");
    const { TUNING_DECK } = await import("@/lib/cards/samples");
    const s = spriteById(TERRACES_GUARDIAN.spriteId);
    expect(s?.w).toBe(96);
    expect(labById(TERRACES_GUARDIAN.labId)).toBeTruthy();
    expect(TERRACES_GUARDIAN.theme).toBe("terraces");
    expect(guardianHref(TERRACES_GUARDIAN)).toBe("/guardian/terraces");
    expect(GUARDIANS.filter((d) => d.badge === TERRACES_GUARDIAN.badge)).toHaveLength(1);
    expect(GUARDIANS.filter((d) => d.slug === TERRACES_GUARDIAN.slug)).toHaveLength(1);
    let g = startGuardian(TUNING_DECK.cards, TERRACES_GUARDIAN.labId);
    for (let i = 0; i < 100 && g.phase === "cards" && g.cards.current; i++) {
      g = guardianAnswer(g, correctResponse(g.cards.current));
      if (g.phase === "cards") g = guardianNext(g);
    }
    expect(g.cards.phase).toBe("won");
    g = guardianLabResult(guardianAdvanceFromCards(g), true);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(summarizeGuardian(g, TERRACES_GUARDIAN.badge).badge).toBe(TERRACES_GUARDIAN.badge);
  });
  it("Cachelon runs on the serving deck with the KV-cache Lab and awards its badge", async () => {
    const { INTERCHANGE_GUARDIAN, GUARDIANS, guardianHref } = await import("@/lib/guardian/defs");
    const { SERVING_DECK } = await import("@/lib/cards/samples");
    const { SKILLS } = await import("@/lib/readiness/readiness");
    expect(spriteById(INTERCHANGE_GUARDIAN.spriteId)?.w).toBe(96);
    expect(labById(INTERCHANGE_GUARDIAN.labId)).toBeTruthy();
    expect(INTERCHANGE_GUARDIAN.theme).toBe("interchange");
    expect(guardianHref(INTERCHANGE_GUARDIAN)).toBe("/guardian/interchange");
    expect(GUARDIANS.filter((d) => d.badge === INTERCHANGE_GUARDIAN.badge)).toHaveLength(1);
    expect(GUARDIANS.filter((d) => d.slug === INTERCHANGE_GUARDIAN.slug)).toHaveLength(1);
    const skill = SKILLS.find((k) => k.id === "inference-serving");
    expect(skill?.evidence).toContainEqual({ kind: "guardian", id: INTERCHANGE_GUARDIAN.id });
    expect(skill?.evidence).toContainEqual({ kind: "lab", id: INTERCHANGE_GUARDIAN.labId });
    let g = startGuardian(SERVING_DECK.cards, INTERCHANGE_GUARDIAN.labId);
    for (let i = 0; i < 100 && g.phase === "cards" && g.cards.current; i++) {
      g = guardianAnswer(g, correctResponse(g.cards.current));
      if (g.phase === "cards") g = guardianNext(g);
    }
    expect(g.cards.phase).toBe("won");
    g = guardianLabResult(guardianAdvanceFromCards(g), true);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(summarizeGuardian(g, INTERCHANGE_GUARDIAN.badge).badge).toBe(INTERCHANGE_GUARDIAN.badge);
  });
  it("Mandibrace runs on the prompting deck with the structured-output Lab and awards its badge", async () => {
    const { PLAZA_GUARDIAN, GUARDIANS, guardianHref } = await import("@/lib/guardian/defs");
    const { PROMPTING_DECK } = await import("@/lib/cards/samples");
    const { SKILLS } = await import("@/lib/readiness/readiness");
    expect(spriteById(PLAZA_GUARDIAN.spriteId)?.w).toBe(96);
    expect(labById(PLAZA_GUARDIAN.labId)).toBeTruthy();
    expect(PLAZA_GUARDIAN.theme).toBe("plaza");
    expect(guardianHref(PLAZA_GUARDIAN)).toBe("/guardian/plaza");
    expect(GUARDIANS.filter((d) => d.badge === PLAZA_GUARDIAN.badge)).toHaveLength(1);
    expect(GUARDIANS.filter((d) => d.slug === PLAZA_GUARDIAN.slug)).toHaveLength(1);
    const skill = SKILLS.find((k) => k.id === "prompt-engineering");
    expect(skill?.evidence).toContainEqual({ kind: "guardian", id: PLAZA_GUARDIAN.id });
    expect(skill?.evidence).toContainEqual({ kind: "lab", id: PLAZA_GUARDIAN.labId });
    let g = startGuardian(PROMPTING_DECK.cards, PLAZA_GUARDIAN.labId);
    for (let i = 0; i < 100 && g.phase === "cards" && g.cards.current; i++) {
      g = guardianAnswer(g, correctResponse(g.cards.current));
      if (g.phase === "cards") g = guardianNext(g);
    }
    expect(g.cards.phase).toBe("won");
    g = guardianLabResult(guardianAdvanceFromCards(g), true);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(summarizeGuardian(g, PLAZA_GUARDIAN.badge).badge).toBe(PLAZA_GUARDIAN.badge);
  });
  it("Rankraken runs on the retrieval deck with the hybrid-search Lab and awards its badge", async () => {
    const { REEF_GUARDIAN, GUARDIANS, guardianHref } = await import("@/lib/guardian/defs");
    const { RETRIEVAL_DECK } = await import("@/lib/cards/samples");
    const { SKILLS } = await import("@/lib/readiness/readiness");
    expect(spriteById(REEF_GUARDIAN.spriteId)?.w).toBe(96);
    expect(labById(REEF_GUARDIAN.labId)).toBeTruthy();
    expect(REEF_GUARDIAN.theme).toBe("reef");
    expect(guardianHref(REEF_GUARDIAN)).toBe("/guardian/reef");
    expect(GUARDIANS.filter((d) => d.badge === REEF_GUARDIAN.badge)).toHaveLength(1);
    expect(GUARDIANS.filter((d) => d.slug === REEF_GUARDIAN.slug)).toHaveLength(1);
    const skill = SKILLS.find((k) => k.id === "rag-retrieval");
    expect(skill?.evidence).toContainEqual({ kind: "guardian", id: REEF_GUARDIAN.id });
    expect(skill?.evidence).toContainEqual({ kind: "lab", id: REEF_GUARDIAN.labId });
    let g = startGuardian(RETRIEVAL_DECK.cards, REEF_GUARDIAN.labId);
    for (let i = 0; i < 100 && g.phase === "cards" && g.cards.current; i++) {
      g = guardianAnswer(g, correctResponse(g.cards.current));
      if (g.phase === "cards") g = guardianNext(g);
    }
    expect(g.cards.phase).toBe("won");
    g = guardianLabResult(guardianAdvanceFromCards(g), true);
    g = guardianFight(g, { attack: 95, defence: 90, speed: 80 });
    expect(summarizeGuardian(g, REEF_GUARDIAN.badge).badge).toBe(REEF_GUARDIAN.badge);
  });
  it("every guardian fights with its own region's deck", async () => {
    const { GUARDIANS } = await import("@/lib/guardian/defs");
    const { deckFor } = await import("@/lib/guardian/decks");
    for (const d of GUARDIANS) expect(deckFor(d).id, d.id).toBe(d.deckId);
    expect(Object.fromEntries(GUARDIANS.map((d) => [d.id.replace("guardian:", ""), d.deckId]))).toEqual({
      "python-port": "python-port",
      "vector-vale": "linalg",
      "gradient-gorge": "calculus",
      "probability-peaks": "probability",
      "classic-grove": "classic",
      "leakage": "metrics",
      "imbalance-swarm": "metrics",
      "neuron-nest": "nn",
      "conv-caverns": "cnn",
      "recurrent-rapids": "seq",
      "drift": "drift",
      "attention-atoll": "attention",
      "token-tundra": "tokens",
      "pretrain-peaks": "pretrain",
      "tuning-terraces": "tuning",
      "inference-interchange": "serving",
      "prompt-plaza": "prompting",
      "retrieval-reef": "retrieval",
    });
  });
  it("guardian ids are unique", async () => {
    const { GUARDIANS } = await import("@/lib/guardian/defs");
    expect(new Set(GUARDIANS.map((d) => d.id)).size).toBe(GUARDIANS.length);
    expect(new Set(GUARDIANS.map((d) => d.slug)).size).toBe(GUARDIANS.length);
  });
});
