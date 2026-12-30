import { GOLDEN_QUESTIONS, GOLDEN_TYPES, relevantUnits } from "@/lib/datasets/golden";
import { retrievable, scoreGolden, summarise } from "@/lib/datasets/goldenEval";
import { HANDBOOK_DOCS, handbookDoc } from "@/lib/datasets/handbook";
import { handbookEngine, type HandbookEngine, type PipelineConfig } from "@/lib/datasets/handbookPipeline";
import { inForceOn } from "@/lib/solvers/denseRetrieval";
import {
  chunkFixed, chunkRecursive, chunkSentences, chunkStructure, factsPerChunk, indexedText, withTitles, wordCount, type Chunk,
} from "@/lib/solvers/retrieval";
import { chunkSemantic, documentEmbedder, type Embed } from "@/lib/solvers/semanticChunk";
import { BENCH_TODAY, LSA_DIMS, MAX_SHOWN, type BenchConfig, type BenchResult, type ChunkerId, type Split } from "./config";

/**
 * The Retrieval Reef bench: builds the chosen pipeline over the handbook and scores it on the golden set. Indexes and reranker
 * weights are kept, so changing a later step is quick. Only scoring and the reranker's training on dev questions read labels.
 * Loads the handbook: run it in a worker. Pure logic, no DOM.
 */
export type Bench = { chunks: (chunker: ChunkerId, size: number) => readonly Chunk[]; run: (config: BenchConfig, split: Split) => BenchResult };

export function createBench(): Bench {
  let embed: Embed | undefined;
  const cut = (chunker: ChunkerId, size: number): Chunk[] => {
    switch (chunker) {
      case "fixed": return HANDBOOK_DOCS.flatMap((d) => chunkFixed(d, size));
      case "overlap": return HANDBOOK_DOCS.flatMap((d) => chunkFixed(d, size, size / 2));
      case "sentences": return HANDBOOK_DOCS.flatMap((d) => chunkSentences(d, size));
      case "recursive": return HANDBOOK_DOCS.flatMap((d) => chunkRecursive(d, size));
      case "structure": return HANDBOOK_DOCS.flatMap((d) => chunkStructure(d, size));
      case "semantic": return chunkSemantic(HANDBOOK_DOCS, (embed ??= documentEmbedder(HANDBOOK_DOCS)), { size });
      case "document": return HANDBOOK_DOCS.flatMap((d) => chunkFixed(d, 100_000));
    }
  };
  const indexes = new Map<string, { chunks: Chunk[]; engine: HandbookEngine; weights: Map<string, number[]> }>();
  const indexFor = (chunker: ChunkerId, size: number) => {
    const key = chunker === "document" ? chunker : `${chunker} ${size}`;
    let hit = indexes.get(key);
    if (!hit) {
      const chunks = withTitles(cut(chunker, size), HANDBOOK_DOCS);
      hit = { chunks, engine: handbookEngine(chunks, HANDBOOK_DOCS), weights: new Map() };
      indexes.set(key, hit);
    }
    return hit;
  };
  const all = retrievable(GOLDEN_QUESTIONS);

  return {
    chunks: (chunker, size) => indexFor(chunker, size).chunks,
    run(config, split) {
      const { chunks, engine, weights } = indexFor(config.chunker, config.size);
      const pipeline: PipelineConfig = {
        retriever: config.retriever, dims: LSA_DIMS, rrfK: config.rrfK, ...(config.versions ? { versions: { today: BENCH_TODAY } } : {}),
      };
      if (config.rerank) {
        const key = `${config.retriever} ${config.retriever === "hybrid" ? config.rrfK : ""} ${config.versions}`;
        if (!weights.has(key)) weights.set(key, engine.fitReranker(all.filter((q) => q.split === "dev"), pipeline));
        pipeline.weights = weights.get(key);
      }
      const questions = all.filter((q) => q.split === split);
      const rankings = new Map(questions.map((q) => [q.question, engine.rank(q.question, pipeline)]));
      const scores = scoreGolden(chunks, (q) => rankings.get(q)!, questions, config.cutoff);
      const sizes = chunks.map((c) => wordCount(indexedText(c)));
      let wordsShown = 0;

      const results = questions.map((q, i): BenchResult["questions"][number] => {
        const score = scores[i], ranked = rankings.get(q.question)!;
        const units = relevantUnits(q), stated = factsPerChunk(chunks, units);
        const top = ranked.slice(0, score.shown);
        wordsShown += top.reduce((s, c) => s + sizes[c], 0);
        const live = inForceOn(HANDBOOK_DOCS, q.asOf ?? BENCH_TODAY);
        return {
          id: q.id, type: q.type, question: q.question, answer: q.answer, complete: score.complete === 1, recall: score.recall, shown: score.shown,
          facts: units.map((places, f) => {
            const rank = ranked.findIndex((c) => stated[c].includes(f)) + 1;
            const doc = handbookDoc(places[0].doc);
            return {
              statement: doc.body.slice(places[0].start, places[0].end), title: doc.title, rank: rank || null,
              status: rank > 0 && rank <= score.shown ? "shown" : stated.some((s) => s.includes(f)) ? "missed" : "cut",
            };
          }),
          chunks: top.slice(0, MAX_SHOWN).map((c) => ({
            title: handbookDoc(chunks[c].doc).title, text: chunks[c].text, states: stated[c], stale: !live.has(chunks[c].doc),
          })),
        };
      });
      return {
        config, split, chunks: chunks.length, meanWords: chunks.reduce((s, c) => s + wordCount(c.text), 0) / chunks.length,
        wordsShown: wordsShown / questions.length, overall: summarise(scores),
        types: GOLDEN_TYPES.flatMap((type) => {
          const mine = scores.filter((s) => s.type === type);
          return mine.length > 0 ? [{ type, n: mine.length, ...summarise(mine) }] : [];
        }),
        questions: results,
      };
    },
  };
}
