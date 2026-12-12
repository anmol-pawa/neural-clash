"use client";

import { useEffect, useRef, useState } from "react";
import { defaultDraftStore } from "@/lib/editor/drafts";
import { playerPackage, type PythonTask } from "@/lib/editor/tasks";
import { KV_BENCH_CONFIG, kvBenchPython, parseKvBench, summariseKvBench, type KvBenchSummary } from "@/lib/labs/kvBench";
import { PyClient } from "@/lib/py/client";

const W = 480;
const H = 240;
const PAD = { l: 44, r: 12, t: 12, b: 30 };
const SERIES = [
  { key: "predictedRows", label: "work ratio: projection rows", color: "#ffd166", dash: [6, 4] },
  { key: "predictedScores", label: "work ratio: attention scores", color: "#5eead4", dash: [2, 3] },
  { key: "measured", label: "measured on your code", color: "#f472b6", dash: [] },
] as const;

/** Log-log pixel chart: x = new tokens, y = speed-up (uncached / cached). */
function draw(cv: HTMLCanvasElement, s: KvBenchSummary) {
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, W, H);
  const pts = s.points;
  const xs = pts.map((p) => Math.log2(p.n));
  const ys = pts.flatMap((p) => [p.measured, p.predictedRows, p.predictedScores]).map((v) => Math.log2(Math.max(v, 0.5)));
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const y0 = Math.min(0, Math.floor(Math.min(...ys))), y1 = Math.ceil(Math.max(...ys));
  const px = (lx: number) => Math.round(PAD.l + ((lx - x0) / Math.max(x1 - x0, 1e-9)) * (W - PAD.l - PAD.r));
  const py = (ly: number) => Math.round(H - PAD.b - ((ly - y0) / Math.max(y1 - y0, 1e-9)) * (H - PAD.t - PAD.b));
  ctx.font = "12px monospace";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let e = y0; e <= y1; e++) {
    ctx.fillStyle = e === 0 ? "#64748b" : "#1e293b";
    ctx.fillRect(PAD.l, py(e), W - PAD.l - PAD.r, e === 0 ? 2 : 1);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(`${2 ** e}×`, PAD.l - 6, py(e));
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const p of pts) ctx.fillText(String(p.n), px(Math.log2(p.n)), H - PAD.b + 8);
  for (const ser of SERIES) {
    ctx.strokeStyle = ser.color;
    ctx.lineWidth = 2;
    ctx.setLineDash([...ser.dash]);
    ctx.beginPath();
    pts.forEach((p, i) => {
      const X = px(Math.log2(p.n)), Y = py(Math.log2(Math.max(p[ser.key], 0.5)));
      if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = ser.color;
    for (const p of pts) ctx.fillRect(px(Math.log2(p.n)) - 3, py(Math.log2(Math.max(p[ser.key], 0.5))) - 3, 6, 6);
  }
}

type State =
  | { kind: "idle" }
  | { kind: "running"; stage: string }
  | { kind: "error"; message: string }
  | { kind: "done"; summary: KvBenchSummary };

/** Forge 16's measurement: times the player's own cache against full recompute, beside the exact work ratio. */
export default function KvBenchPanel({ task, solved }: { task: PythonTask; solved: boolean }) {
  const [st, setSt] = useState<State>({ kind: "idle" });
  const cv = useRef<HTMLCanvasElement>(null);
  const py = useRef<PyClient | null>(null);

  useEffect(() => () => py.current?.dispose(), []);
  useEffect(() => {
    if (st.kind === "done" && cv.current) draw(cv.current, st.summary);
  }, [st]);

  async function measure() {
    setSt({ kind: "running", stage: "loading your saved code" });
    try {
      const files = (await defaultDraftStore().load(task.key)) ?? {};
      const code = files[task.entry];
      if (!code) throw new Error("No saved code for this Lab yet. Write it in the editor first.");
      py.current ??= new PyClient({ onStage: (stage) => setSt({ kind: "running", stage }) });
      await py.current.mountPackage("player", playerPackage(task, files));
      setSt({ kind: "running", stage: "timing both decoders" });
      const r = await py.current.run({ code: `${code}\n${kvBenchPython()}` }, 60_000);
      if (r.error) throw new Error(r.error);
      const summary = summariseKvBench(parseKvBench(r.stdout));
      if (!summary.points.length) throw new Error("The bench printed nothing.");
      setSt({ kind: "done", summary });
    } catch (e) {
      setSt({ kind: "error", message: e instanceof Error ? e.message : String(e) });
    }
  }

  const c = KV_BENCH_CONFIG;
  return (
    <section className="panel grid gap-3 p-3 text-sm" aria-label="KV cache speed-up bench" data-testid="kv-bench">
      <h2 className="font-display text-lg text-[var(--accent)]">Speed-up bench</h2>
      <p className="text-white/70">
        Times your own <code>CachedSelfAttention</code> generating n tokens after a {c.promptLen}-token prompt (d_model {c.dModel}, {c.nHeads} query heads, {c.nKvHeads} K/V heads), once by recomputing the whole prefix every step with <code>forward_full</code> and once with your cache. Both loops make the same number of calls; each time is the best of {c.repeats}. It runs here, on this device, in Python compiled to WebAssembly.
      </p>
      {!solved ? (
        <p className="text-white/50" data-testid="kv-bench-locked">Pass the hidden checks first; the bench then measures your own cache.</p>
      ) : (
        <button type="button" className="min-h-11 justify-self-start rounded border border-[var(--accent)] px-4 hover:bg-white/10 disabled:opacity-50" disabled={st.kind === "running"} onClick={measure} data-testid="kv-bench-run">
          {st.kind === "running" ? `Measuring… (${st.stage})` : st.kind === "done" ? "Measure again" : "Measure the speed-up"}
        </button>
      )}
      {st.kind === "error" && <p className="text-red-300" role="alert">{st.message}</p>}
      {st.kind === "done" && (
        <div className="grid gap-3" data-testid="kv-bench-result">
          {!st.summary.valid && (
            <p className="text-red-300" role="alert" data-testid="kv-bench-invalid">
              Your cached outputs differ from the full recompute (largest gap {Math.max(...st.summary.points.map((p) => p.maxDiff)).toExponential(1)}), so these timings compare a right answer with a wrong one. Fix the cache before trusting the speed-up.
            </p>
          )}
          <canvas ref={cv} width={W} height={H} className="h-auto w-full max-w-[480px] rounded border border-slate-600" style={{ imageRendering: "pixelated" }} aria-label="Speed-up against new tokens: two exact work ratios and your measurement, log scales" />
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {SERIES.map((s) => (
              <li key={s.key} className="flex items-center gap-2"><span className="inline-block h-2 w-4" style={{ background: s.color }} />{s.label}</li>
            ))}
            <li className="text-white/50">x: new tokens, y: speed-up (both log scale)</li>
          </ul>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[300px] text-left text-xs tabular-nums">
              <thead className="text-white/50">
                <tr><th className="py-1 pr-2">n</th><th className="pr-2">no cache ms</th><th className="pr-2">cache ms</th><th className="pr-2">measured</th><th className="pr-2">rows</th><th>scores</th></tr>
              </thead>
              <tbody>
                {st.summary.points.map((p) => (
                  <tr key={p.n} className={p.exact ? "" : "text-red-300"}>
                    <td className="py-1 pr-2">{p.n}</td>
                    <td className="pr-2">{p.uncachedMs.toFixed(1)}</td>
                    <td className="pr-2">{p.cachedMs.toFixed(1)}</td>
                    <td className="pr-2 text-pink-300">{p.measured.toFixed(1)}×</td>
                    <td className="pr-2">{p.predictedRows.toFixed(1)}×</td>
                    <td>{p.predictedScores.toFixed(1)}×</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-white/70">
            The two work ratios are exact counts from <code>decode_work</code>: how many projection rows and causal scores the uncached loop computes for each one the cache computes. Your measured speed-up should grow with n but stay below them. Every call pays a fixed cost (Python, numpy dispatch, small allocations) that the cache cannot remove, and at these tiny sizes that cost is a large share of each step. On a GPU at real sizes, decode is limited by reading weights and the cache from memory instead, which Inference Interchange covers with the roofline model. Timings vary by device and run; the ratios do not.
          </p>
        </div>
      )}
    </section>
  );
}
