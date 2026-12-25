import { relevantUnits, type GoldenQuestion } from "@/lib/datasets/golden";
import { factMetrics, factsPerChunk, fitBudget, indexedText, wordCount, type Chunk, type FactMetrics } from "@/lib/solvers/retrieval";

/**
 * Scores a retrieval pipeline on the golden set. A pipeline is a list of chunks and a function that ranks them for a question
 * text; it never sees the labels. For scoring only. Pure logic, no DOM.
 */
export type Cutoff =
  /** The first k chunks. Unfair between chunk sizes: longer chunks bring more text. */
  | { k: number }
  /** As many whole chunks, in order, as fit in this many words (context included). */
  | { words: number };

export type QuestionScore = FactMetrics & { id: string; type: GoldenQuestion["type"]; /** Chunks shown. */ shown: number };

export function scoreGolden(
  chunks: readonly Chunk[], rank: (question: string) => readonly number[], questions: readonly GoldenQuestion[], cutoff: Cutoff,
): QuestionScore[] {
  const sizes = chunks.map((c) => wordCount(indexedText(c)));
  return questions.map((q) => {
    const units = relevantUnits(q);
    const ranked = rank(q.question);
    const stated = factsPerChunk(chunks, units);
    const shown = "k" in cutoff ? Math.min(cutoff.k, ranked.length) : fitBudget(ranked, sizes, cutoff.words);
    const m = factMetrics(ranked, stated, units.length, Math.max(shown, 1));
    // The best chunk alone is over the budget, or nothing matched: nothing is shown.
    const scored = shown > 0 ? m : { ...factMetrics([], stated, units.length, 1), reciprocalRank: m.reciprocalRank };
    return { id: q.id, type: q.type, shown, ...scored };
  });
}

export type GoldenSummary = { recall: number; complete: number; mrr: number; ndcg: number; /** Mean facts lost per question. */ cut: number; missed: number; shown: number };

export function summarise(scores: readonly QuestionScore[]): GoldenSummary {
  if (scores.length === 0) throw new RangeError("no questions to average");
  const mean = (f: (s: QuestionScore) => number) => scores.reduce((a, s) => a + f(s), 0) / scores.length;
  const lost = (why: "cut" | "missed") => mean((s) => s.lost.filter((x) => x === why).length);
  return {
    recall: mean((s) => s.recall), complete: mean((s) => s.complete), mrr: mean((s) => s.reciprocalRank), ndcg: mean((s) => s.ndcg),
    cut: lost("cut"), missed: lost("missed"), shown: mean((s) => s.shown),
  };
}

/** Questions that retrieval can be scored on: those that need at least one fact from the handbook and no other tool. */
export const retrievable = (qs: readonly GoldenQuestion[]): GoldenQuestion[] => qs.filter((q) => q.type !== "unanswerable" && q.type !== "tool");
