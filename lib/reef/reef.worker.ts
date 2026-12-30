/// <reference lib="webworker" />
// Retrieval Reef worker: holds the handbook and its indexes off the main thread.
import { createBench } from "./bench";
import type { BenchConfig, BenchResult, Split } from "./config";

export type ReefToWorker = { id: number; config: BenchConfig; split: Split };
export type ReefFromWorker = { id: number; result: BenchResult } | { id: number; error: string };

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const bench = createBench();
ctx.onmessage = (e: MessageEvent<ReefToWorker>) => {
  const { id, config, split } = e.data;
  try {
    ctx.postMessage({ id, result: bench.run(config, split) } satisfies ReefFromWorker);
  } catch (err) {
    ctx.postMessage({ id, error: String(err) } satisfies ReefFromWorker);
  }
};
