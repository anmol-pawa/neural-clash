import type { BenchConfig, BenchResult, Split } from "./config";
import type { ReefFromWorker, ReefJob, ReefToWorker } from "./reef.worker";
import type { RoutingResult, ScenarioId, ScenarioResult } from "./scenarioConfig";

/** One long-lived worker, so that indexes survive between runs. Call `close` when the page goes away. */
export class ReefClient {
  private worker: Worker | null = null;
  private next = 0;
  private waiting = new Map<number, { resolve: (r: unknown) => void; reject: (e: Error) => void }>();

  constructor(private baseURL = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/reef/`) {}

  run = (config: BenchConfig, split: Split) => this.send<BenchResult>({ kind: "bench", config, split });
  scenario = (scenario: ScenarioId) => this.send<ScenarioResult>({ kind: "scenario", scenario });
  routing = () => this.send<RoutingResult>({ kind: "routing" });

  /** `T` is what the worker returns for this kind of job. */
  private send<T>(job: ReefJob): Promise<T> {
    const worker = (this.worker ??= this.start());
    const id = this.next++;
    return new Promise<T>((resolve, reject) => {
      this.waiting.set(id, { resolve: (r) => resolve(r as T), reject });
      worker.postMessage({ id, job } satisfies ReefToWorker);
    });
  }

  close(reason = "The bench was closed"): void {
    this.worker?.terminate();
    this.worker = null;
    for (const { reject } of this.waiting.values()) reject(new Error(reason));
    this.waiting.clear();
  }

  private start(): Worker {
    const w = new Worker(`${this.baseURL}worker.mjs`, { type: "module" });
    w.onmessage = (e: MessageEvent<ReefFromWorker>) => {
      const job = this.waiting.get(e.data.id);
      this.waiting.delete(e.data.id);
      if ("error" in e.data) job?.reject(new Error(e.data.error));
      else job?.resolve(e.data.result);
    };
    w.onerror = (e) => this.close(e.message || "The bench worker failed to start");
    return w;
  }
}
