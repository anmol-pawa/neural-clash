import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import deck from "../content/decks/python-port.json";
import numpyDeck from "../content/decks/numpy.json";
import linalgDeck from "../content/decks/linalg.json";
import calculusDeck from "../content/decks/calculus.json";
import probabilityDeck from "../content/decks/probability.json";
import classicDeck from "../content/decks/classic.json";
import metricsDeck from "../content/decks/metrics.json";
import nnDeck from "../content/decks/nn.json";
import cnnDeck from "../content/decks/cnn.json";
import seqDeck from "../content/decks/seq.json";
import attentionDeck from "../content/decks/attention.json";
import tokensDeck from "../content/decks/tokens.json";
import pretrainDeck from "../content/decks/pretrain.json";
import tuningDeck from "../content/decks/tuning.json";
import servingDeck from "../content/decks/serving.json";
import promptingDeck from "../content/decks/prompting.json";
import retrievalDeck from "../content/decks/retrieval.json";
import { LESSONS, PYTHON_LESSONS, NUMPY_LESSONS, LINALG_LESSONS, CALCULUS_LESSONS, PROBABILITY_LESSONS, CLASSIC_LESSONS, METRICS_LESSONS, NN_LESSONS, CNN_LESSONS, SEQ_LESSONS, ATTENTION_LESSONS, TOKENS_LESSONS, PRETRAIN_LESSONS, TUNING_LESSONS, SERVING_LESSONS, PROMPTING_LESSONS, RETRIEVAL_LESSONS, lessonById, lessonForTopic } from "../lib/lessons/lessons";

const python = process.env.PYTHON ?? "python3";

describe("Python Port lessons", () => {
  it("covers every topic used by the Python deck, once", () => {
    for (const [cards, lessons] of [[deck.cards, PYTHON_LESSONS], [numpyDeck.cards, NUMPY_LESSONS], [linalgDeck.cards, LINALG_LESSONS], [calculusDeck.cards, CALCULUS_LESSONS], [probabilityDeck.cards, PROBABILITY_LESSONS], [classicDeck.cards, CLASSIC_LESSONS], [metricsDeck.cards, METRICS_LESSONS], [nnDeck.cards, NN_LESSONS], [cnnDeck.cards, CNN_LESSONS], [seqDeck.cards, SEQ_LESSONS], [attentionDeck.cards, ATTENTION_LESSONS], [tokensDeck.cards, TOKENS_LESSONS], [pretrainDeck.cards, PRETRAIN_LESSONS], [tuningDeck.cards, TUNING_LESSONS], [servingDeck.cards, SERVING_LESSONS], [promptingDeck.cards, PROMPTING_LESSONS], [retrievalDeck.cards, RETRIEVAL_LESSONS]] as const) {
      const topics = new Set(cards.map((c) => c.topic));
      for (const t of topics) expect(lessonForTopic(t), `no lesson for ${t}`).toBeDefined();
      const claimed = lessons.flatMap((l) => l.topics);
      expect(new Set(claimed).size).toBe(claimed.length);
      for (const t of claimed) expect(topics.has(t), `lesson claims unused topic ${t}`).toBe(true);
    }
    const all = LESSONS.flatMap((l) => l.topics);
    expect(new Set(all).size).toBe(all.length);
  });

  it("has unique ids and complete content", () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    for (const l of LESSONS) {
      expect(lessonById(l.id)).toBe(l);
      expect(l.intro.length).toBeGreaterThan(40);
      expect(l.sections.length).toBeGreaterThanOrEqual(1);
      expect(l.takeaways.length).toBeGreaterThanOrEqual(3);
      expect(l.trap.length).toBeGreaterThan(20);
    }
  });

  it("shows the real stdout of every code example (re-run natively)", () => {
    for (const l of LESSONS) for (const s of l.sections) {
      if (!s.code) { expect(s.output).toBeUndefined(); continue; }
      const pre = NUMPY_LESSONS.includes(l) || LINALG_LESSONS.includes(l) || CALCULUS_LESSONS.includes(l) || PROBABILITY_LESSONS.includes(l) || CLASSIC_LESSONS.includes(l) || METRICS_LESSONS.includes(l) || NN_LESSONS.includes(l) || CNN_LESSONS.includes(l) || SEQ_LESSONS.includes(l) || ATTENTION_LESSONS.includes(l) || TOKENS_LESSONS.includes(l) || PRETRAIN_LESSONS.includes(l) || TUNING_LESSONS.includes(l) || SERVING_LESSONS.includes(l) || PROMPTING_LESSONS.includes(l) || RETRIEVAL_LESSONS.includes(l) ? "import numpy as np\n" : "";
      const out = execFileSync(python, ["-I", "-c", pre + s.code.join("\n")], { encoding: "utf8" }).trim();
      expect(s.output, `${l.id}: ${s.heading}`).toBe(out);
    }
  }, 60_000);

  it("generator --check passes", () => {
    execFileSync("node", ["scripts/gen-python-lessons.mjs", "--check"], { stdio: "pipe" });
    execFileSync("node", ["scripts/gen-numpy.mjs", "--check"], { stdio: "pipe" });
    execFileSync("node", ["scripts/gen-linalg.mjs", "--check"], { stdio: "pipe" });
    execFileSync("node", ["scripts/gen-calculus.mjs", "--check"], { stdio: "pipe" });
    execFileSync("node", ["scripts/gen-probability.mjs", "--check"], { stdio: "pipe" });
    execFileSync("node", ["scripts/gen-classic.mjs", "--check"], { stdio: "pipe" });
    execFileSync("node", ["scripts/gen-metrics.mjs", "--check"], { stdio: "pipe" });
    execFileSync("node", ["scripts/gen-nn.mjs", "--check"], { stdio: "pipe" });
    execFileSync("node", ["scripts/gen-attention.mjs", "--check"], { stdio: "pipe" });
    execFileSync("node", ["scripts/gen-tokens.mjs", "--check"], { stdio: "pipe" });
    execFileSync("node", ["scripts/gen-pretrain.mjs", "--check"], { stdio: "pipe" });
    execFileSync("node", ["scripts/gen-tuning.mjs", "--check"], { stdio: "pipe" });
    execFileSync("node", ["scripts/gen-serving.mjs", "--check"], { stdio: "pipe" });
    execFileSync("node", ["scripts/gen-prompting.mjs", "--check"], { stdio: "pipe" });
    execFileSync("node", ["scripts/gen-retrieval.mjs", "--check"], { stdio: "pipe" });
  }, 180_000); // runs ~15 generators natively; ~50 s alone, slower when the whole suite shares the CPU
});
