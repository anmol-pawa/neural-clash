import { PYTHON_DECK, LINALG_DECK, CALCULUS_DECK, PROBABILITY_DECK, CLASSIC_DECK, METRICS_DECK, NN_DECK, CNN_DECK, SEQ_DECK, DRIFT_DECK, ATTENTION_DECK, TOKENS_DECK, PRETRAIN_DECK, TUNING_DECK, SERVING_DECK, PROMPTING_DECK, RETRIEVAL_DECK } from "@/lib/cards/samples";
import type { GuardianDeckId, GuardianDef } from "./defs";

/** Every deck a guardian can use. The Record type makes a missing entry a compile error, not a silent fallback. */
const DECKS: Record<GuardianDeckId, typeof PYTHON_DECK> = {
  "python-port": PYTHON_DECK,
  linalg: LINALG_DECK,
  calculus: CALCULUS_DECK,
  probability: PROBABILITY_DECK,
  classic: CLASSIC_DECK,
  metrics: METRICS_DECK,
  nn: NN_DECK,
  cnn: CNN_DECK,
  seq: SEQ_DECK,
  drift: DRIFT_DECK,
  attention: ATTENTION_DECK,
  tokens: TOKENS_DECK,
  pretrain: PRETRAIN_DECK,
  tuning: TUNING_DECK,
  serving: SERVING_DECK,
  prompting: PROMPTING_DECK,
  retrieval: RETRIEVAL_DECK,
};

export const deckFor = (def: GuardianDef) => DECKS[def.deckId];
