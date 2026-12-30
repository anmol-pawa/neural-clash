/// <reference lib="webworker" />
// Retrieval Reef worker: holds the handbook and its indexes off the main thread.
import { createBench, type Bench } from "./bench";
import type { BenchConfig, Split } from "./config";
import type { ScenarioId } from "./scenarioConfig";
import { createScenarios, type Scenarios } from "./scenarios";

export type ReefJob = { kind: "bench"; config: BenchConfig; split: Split } | { kind: "scenario"; scenario: ScenarioId } | { kind: "routing" };
export type ReefToWorker = { id: number; job: ReefJob };
export type ReefFromWorker = { id: number; result: unknown } | { id: number; error: string };

const ctx = self as unknown as DedicatedWorkerGlobalScope;
let bench: Bench | undefined, scenarios: Scenarios | undefined;
const work = (job: ReefJob) =>
  job.kind === "bench" ? (bench ??= createBench()).run(job.config, job.split)
  : job.kind === "scenario" ? (scenarios ??= createScenarios()).run(job.scenario)
  : (scenarios ??= createScenarios()).routing();

ctx.onmessage = (e: MessageEvent<ReefToWorker>) => {
  const { id, job } = e.data;
  try {
    ctx.postMessage({ id, result: work(job) } satisfies ReefFromWorker);
  } catch (err) {
    ctx.postMessage({ id, error: String(err) } satisfies ReefFromWorker);
  }
};
