import type { GoldenType } from "@/lib/datasets/golden";
import type { Retriever } from "@/lib/datasets/handbookPipeline";
import type { GoldenSummary } from "@/lib/datasets/goldenEval";
import { mcnemar, type PairedComparison } from "@/lib/solvers/prompting";

/**
 * What the Retrieval Reef bench can be set to, and what a run returns. Kept apart from `bench.ts`, which loads the handbook,
 * so that the page stays small. Pure logic, no DOM.
 */
export type ChunkerId = "fixed" | "overlap" | "sentences" | "recursive" | "structure" | "semantic" | "document";

export type BenchConfig = {
  chunker: ChunkerId;
  /** Largest chunk in words (whole documents ignore it). */
  size: number;
  retriever: Retriever;
  /** RRF's k, for the hybrid retriever. */
  rrfK: number;
  rerank: boolean;
  /** Search only documents in force on the date asked about. */
  versions: boolean;
  cutoff: { k: number } | { words: number };
};

export type Split = "dev" | "test";

export const CHUNKERS: readonly { id: ChunkerId; label: string; note: string }[] = [
  { id: "fixed", label: "Fixed windows", note: "Cuts every N words, even in the middle of a sentence." },
  { id: "overlap", label: "Fixed, half overlap", note: "Fixed windows that share half their words with the next one." },
  { id: "sentences", label: "Sentences", note: "Packs whole sentences, list items and table rows up to N words." },
  { id: "recursive", label: "Recursive", note: "Tries sections, then paragraphs, lines and sentences." },
  { id: "structure", label: "Sections", note: "One chunk per section. A split table keeps its header row." },
  { id: "semantic", label: "Semantic", note: "Cuts where the text on both sides is least alike, by LSA embeddings." },
  { id: "document", label: "Whole documents", note: "No cutting. Each result brings a full page of text." },
];
export const SIZES = [30, 60, 120] as const;
export const RETRIEVERS: readonly { id: Retriever; label: string; note: string }[] = [
  { id: "bm25", label: "BM25", note: "Matches words. Rare words count more." },
  { id: "tfidf", label: "TF-IDF cosine", note: "Matches words by the angle between weighted word vectors." },
  { id: "lsa", label: "LSA embeddings", note: "Compares 100-number embeddings learned from this handbook only." },
  { id: "hybrid", label: "Hybrid (BM25 + LSA)", note: "Fuses both rankings with reciprocal rank fusion." },
];
export const RRF_KS = [1, 10, 60] as const;
export const CUTOFFS: readonly { id: string; label: string; value: BenchConfig["cutoff"] }[] = [
  { id: "k1", label: "Top 1", value: { k: 1 } },
  { id: "k3", label: "Top 3", value: { k: 3 } },
  { id: "k5", label: "Top 5", value: { k: 5 } },
  { id: "k10", label: "Top 10", value: { k: 10 } },
  { id: "w150", label: "150 words", value: { words: 150 } },
  { id: "w300", label: "300 words", value: { words: 300 } },
];
export const cutoffId = (c: BenchConfig["cutoff"]): string => ("k" in c ? `k${c.k}` : `w${c.words}`);

/** A deliberately weak start, so that there is something to find. */
export const START: BenchConfig = { chunker: "fixed", size: 30, retriever: "bm25", rrfK: 60, rerank: false, versions: false, cutoff: { k: 5 } };

/** The bench's "today": questions without a date ask about the rules in force on this day. */
export const BENCH_TODAY = "2026-12-01";
export const LSA_DIMS = 100;

export const TYPE_LABELS: Readonly<Record<GoldenType, string>> = {
  direct: "Direct", paraphrased: "Paraphrased", exact: "Exact code or name", family: "Look-alike documents", outdated: "Asks about a version",
  conflict: "Conflicting documents", multihop: "Two facts", unanswerable: "Unanswerable", tool: "Needs a tool",
};

export type FactResult = {
  /** The sentence, list item or row that states the fact. */
  statement: string;
  title: string;
  /** "cut": no chunk holds the statement whole. "missed": one does, but it was not shown. */
  status: "shown" | "missed" | "cut";
  /** Place of the first chunk that states it, over the whole ranking; null if it is not in the ranking. */
  rank: number | null;
};

export type ShownChunk = {
  title: string;
  text: string;
  /** Which needed facts it states (indices into `facts`). */
  states: number[];
  /** The document was not in force on the date asked about. */
  stale: boolean;
};

export type QuestionResult = {
  id: string;
  type: GoldenType;
  question: string;
  answer: string[];
  /** Every needed fact was shown. */
  complete: boolean;
  recall: number;
  facts: FactResult[];
  /** How many chunks the model would see, and the first `MAX_SHOWN` of them. */
  shown: number;
  chunks: ShownChunk[];
};
export const MAX_SHOWN = 10;

export type TypeRow = GoldenSummary & { type: GoldenType; n: number };

export type BenchResult = {
  config: BenchConfig;
  split: Split;
  /** Chunks in the index, and their mean length in words. */
  chunks: number;
  meanWords: number;
  /** Mean words shown per question, titles and headings included. */
  wordsShown: number;
  overall: GoldenSummary;
  types: TypeRow[];
  questions: QuestionResult[];
};

export type Comparison = PairedComparison & { verdict: string };

/** Paired test on "all facts shown", question by question. */
export function compareRuns(before: BenchResult, after: BenchResult): Comparison {
  if (before.split !== after.split || before.questions.some((q, i) => q.id !== after.questions[i]?.id)) throw new RangeError("the runs must cover the same questions");
  const m = mcnemar(before.questions.map((q) => q.complete), after.questions.map((q) => q.complete));
  const won = m.bOnly, lost = m.aOnly;
  const verdict =
    won + lost === 0 ? "No question changed."
    : m.pValue >= 0.05 ? "This could be chance. Do not call it an improvement or a loss yet."
    : won > lost ? "Better, and unlikely to be chance."
    : "Worse, and unlikely to be chance.";
  return { ...m, verdict };
}

/** One line that names a run. */
export function describeConfig(c: BenchConfig): string {
  const cutoff = CUTOFFS.find((x) => x.id === cutoffId(c.cutoff))?.label ?? cutoffId(c.cutoff);
  return [
    CHUNKERS.find((x) => x.id === c.chunker)!.label + (c.chunker === "document" ? "" : ` ${c.size}`),
    RETRIEVERS.find((x) => x.id === c.retriever)!.label + (c.retriever === "hybrid" ? `, k = ${c.rrfK}` : ""),
    ...(c.versions ? ["version filter"] : []), ...(c.rerank ? ["reranked"] : []), cutoff,
  ].join(" · ");
}
