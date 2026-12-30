import type { GoldenQuestion } from "@/lib/datasets/golden";
import { relevantUnits } from "@/lib/datasets/golden";
import type { HandbookDoc } from "@/lib/datasets/handbook";
import {
  dateInQuestion, inForceOn, lsaFactor, lsaScores, rerank, rerankFeatures, rrf, tfidfModel, tfidfScores, trainReranker, type LsaModel, type RerankGroup,
} from "@/lib/solvers/denseRetrieval";
import { bm25Index, bm25Scores, contentTokens, factsPerChunk, indexedText, rankPositive, type Chunk } from "@/lib/solvers/retrieval";

/**
 * Retrieval pipelines over the Lumen Labs Handbook, assembled from the solvers, for the Reef bench and the measurements that
 * lessons may quote. A pipeline sees the question text and document metadata, never the labels; only `fitReranker` reads
 * labels, and it must be given dev questions. Pure logic, no DOM. An engine's first LSA ranking takes about a second: use a worker.
 */
export type Retriever = "bm25" | "tfidf" | "lsa" | "hybrid";

export type PipelineConfig = {
  retriever: Retriever;
  /** LSA dimensions (used by "lsa", "hybrid" and the reranker's cosine). */
  dims: number;
  /** RRF's k for "hybrid" (default 60). Small values let the first places of each list decide. */
  rrfK?: number;
  /** Reranker weights; none = no reranking. */
  weights?: readonly number[];
  /** Search only documents in force on the date the question names, or on `today` if it names none. */
  versions?: { today: string };
};

/** How many of the first results the reranker reorders. The rest keep their order below them. */
export const RERANK_DEPTH = 30;
/** How many results of each list are fused. */
export const FUSION_DEPTH = 50;

export type HandbookEngine = {
  rank: (question: string, config: PipelineConfig) => number[];
  /** Weights learned from the given questions, with the candidates of the given pipeline. */
  fitReranker: (dev: readonly GoldenQuestion[], config: PipelineConfig) => number[];
  lsa: (dims: number) => LsaModel;
};

export function handbookEngine(chunks: readonly Chunk[], docs: readonly HandbookDoc[]): HandbookEngine {
  const tokens = chunks.map((c) => contentTokens(indexedText(c)));
  const index = bm25Index(tokens), tfidf = tfidfModel(tokens);
  // The slow part (cubic in the number of chunks), so it waits until a pipeline needs an embedding.
  let factor: ReturnType<typeof lsaFactor> | undefined;
  const models = new Map<number, LsaModel>();
  const lsa = (dims: number) => {
    const m = models.get(dims) ?? (factor ??= lsaFactor(tfidf)).take(dims);
    models.set(dims, m);
    return m;
  };

  const candidates = (question: string, { retriever, dims, rrfK, versions }: PipelineConfig) => {
    const q = contentTokens(question);
    const live = versions ? inForceOn(docs, dateInQuestion(question) ?? versions.today) : null;
    // Filter before cutting the list: filtering the final top k instead would return fewer than k results.
    const keep = (ranked: number[]) => (live ? ranked.filter((c) => live.has(chunks[c].doc)) : ranked);
    const lexical = bm25Scores(index, q);
    let embedded: number[] | undefined;
    const cosine = () => (embedded ??= lsaScores(lsa(dims), q));
    const ranked =
      retriever === "bm25" ? keep(rankPositive(lexical))
      : retriever === "tfidf" ? keep(rankPositive(tfidfScores(tfidf, q)))
      : retriever === "lsa" ? keep(rankPositive(cosine()))
      : rrf([lexical, cosine()].map((s) => keep(rankPositive(s)).slice(0, FUSION_DEPTH)), rrfK);
    const top = ranked.slice(0, RERANK_DEPTH);
    return { ranked, top, features: () => rerankFeatures(q, top, chunks, index, lexical, cosine()) };
  };

  return {
    lsa,
    rank(question, config) {
      const { ranked, top, features } = candidates(question, config);
      return config.weights ? [...rerank(top, features(), config.weights), ...ranked.slice(top.length)] : ranked;
    },
    fitReranker(dev, config) {
      if (dev.some((q) => q.split !== "dev")) throw new Error("train on dev questions only");
      const groups = dev.map((q): RerankGroup => {
        const { top, features } = candidates(q.question, config);
        const stated = factsPerChunk(top.map((c) => chunks[c]), relevantUnits(q));
        return { features: features(), relevant: stated.map((s) => s.length > 0) };
      });
      return trainReranker(groups).weights;
    },
  };
}
