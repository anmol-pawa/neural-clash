"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import ReefScenarios from "@/components/ReefScenarios";
import { ReefClient } from "@/lib/reef/client";
import {
  BENCH_TODAY, CHUNKERS, compareRuns, CUTOFFS, cutoffId, describeConfig, RETRIEVERS, RRF_KS, SIZES, START, TYPE_LABELS,
  type BenchConfig, type BenchResult, type QuestionResult, type Split,
} from "@/lib/reef/config";

const pct = (x: number) => `${Math.round(x * 100)}%`;
const points = (x: number) => { const n = Math.round(x * 100); return n === 0 ? "same" : `${n > 0 ? "+" : "−"}${Math.abs(n)} pts`; };
const same = (a: BenchConfig, b: BenchConfig) => describeConfig(a) === describeConfig(b);

type Outcome = { result: BenchResult; baseline: BenchResult };

function Pick<T extends string | number>({ label, value, options, onChange, note, disabled }: {
  label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (v: T) => void; note?: string; disabled?: boolean;
}) {
  return (
    <label className={`grid content-start gap-1 text-sm ${disabled ? "opacity-50" : ""}`}>
      <span className="text-white/70">{label}</span>
      <select
        className="min-h-11 w-full rounded border border-white/20 bg-[#12142a] px-2 text-base" value={value} disabled={disabled}
        onChange={(e) => onChange(options.find((o) => String(o.value) === e.target.value)!.value)}
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {note && <span className="text-xs text-white/60">{note}</span>}
    </label>
  );
}

function Toggle({ label, note, checked, onChange }: { label: string; note: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="grid min-h-11 cursor-pointer grid-cols-[auto_1fr] items-start gap-x-3 text-sm">
      <input type="checkbox" className="mt-0.5 size-6 accent-[var(--accent)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}<span className="block text-xs text-white/60">{note}</span></span>
    </label>
  );
}

function Tile({ name, value, change, hint }: { name: string; value: string; change?: string; hint: string }) {
  return (
    <div className="rounded border border-white/10 bg-black/20 p-2">
      <div className="text-xs text-white/70">{name}</div>
      <div className="font-display text-2xl text-[var(--accent)]">{value}</div>
      {change && <div className="text-xs text-white/80">{change}</div>}
      <div className="text-xs text-white/60">{hint}</div>
    </div>
  );
}

const why = (f: QuestionResult["facts"][number], shown: number) =>
  f.status === "shown" ? `Shown at place ${f.rank}.`
  : f.status === "cut" ? "Cut: no chunk holds this whole statement, so no ranking can find it."
  : f.rank === null ? "Missed: a chunk holds it, but the search did not return that chunk."
  : `Missed: ranked at place ${f.rank}, and only ${shown} ${shown === 1 ? "chunk was" : "chunks were"} shown.`;

function Miss({ q }: { q: QuestionResult }) {
  return (
    <details className="rounded border border-white/10 bg-black/20" data-testid="miss">
      <summary className="min-h-11 cursor-pointer p-3 text-sm">
        {q.question} <span className="text-xs text-amber-200">{q.facts.filter((f) => f.status !== "shown").map((f) => f.status).join(", ")}</span>
      </summary>
      <div className="grid gap-3 px-3 pb-3 text-sm">
        <p><span className="text-white/60">Answer: </span>{q.answer.join("; ")}</p>
        <div className="grid gap-2">
          <h4 className="text-white/60">What the model needed</h4>
          {q.facts.map((f, i) => (
            <div key={i} className={`border-l-4 pl-2 ${f.status === "shown" ? "border-emerald-400" : "border-amber-300"}`}>
              <p className="break-words">{f.statement}</p>
              <p className="text-xs text-white/60">From {f.title}</p>
              <p className="text-xs">{why(f, q.shown)}</p>
            </div>
          ))}
        </div>
        <div className="grid gap-2">
          <h4 className="text-white/60">What it was shown</h4>
          {q.chunks.length === 0 && <p>Nothing. The best chunk does not fit, or no chunk matched.</p>}
          <ol className="grid gap-2">
            {q.chunks.map((c, i) => (
              <li key={i} className={`rounded border p-2 ${c.states.length > 0 ? "border-emerald-400/70" : "border-white/10"}`}>
                <p className="text-xs text-white/70">
                  {i + 1}. {c.title}
                  {c.states.length > 0 && <b className="text-emerald-300"> · states a needed fact</b>}
                  {c.stale && <b className="text-amber-200"> · not in force on that date</b>}
                </p>
                <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap break-words text-xs" tabIndex={0}>{c.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </details>
  );
}

function Results({ result: r, baseline: b }: Outcome) {
  const [type, setType] = useState<string>("all");
  const isBaseline = same(r.config, b.config);
  const cmp = isBaseline ? null : compareRuns(b, r);
  const d = (f: (x: BenchResult) => number) => (isBaseline ? undefined : `${points(f(r) - f(b))} vs baseline`);
  const misses = r.questions.filter((q) => !q.complete);
  const listed = misses.filter((q) => type === "all" || q.type === type);
  const lost = r.questions.flatMap((q) => q.facts);
  const count = (s: string) => lost.filter((f) => f.status === s).length;
  return (
    <section className="grid gap-4" aria-label="Results" data-testid="results" data-split={r.split} data-recall={r.overall.recall.toFixed(4)}>
      <div className="panel grid gap-3 p-3">
        <h2 className="font-display text-xl">{r.split === "dev" ? "Practice questions" : "Held-out questions"}</h2>
        <p className="text-sm text-white/70" data-testid="run-name">{describeConfig(r.config)}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Tile name="Fact recall" value={pct(r.overall.recall)} change={d((x) => x.overall.recall)} hint="needed facts shown" />
          <Tile name="Answerable" value={pct(r.overall.complete)} change={d((x) => x.overall.complete)} hint="all facts shown" />
          <Tile name="MRR" value={r.overall.mrr.toFixed(2)} hint="1.00 = always first" change={isBaseline ? undefined : `was ${b.overall.mrr.toFixed(2)}`} />
          <Tile name="nDCG" value={r.overall.ndcg.toFixed(2)} hint="1.00 = ideal order" change={isBaseline ? undefined : `was ${b.overall.ndcg.toFixed(2)}`} />
        </div>
        <p className="text-sm">
          {r.chunks} chunks of {Math.round(r.meanWords)} words on average. The model reads about {Math.round(r.wordsShown)} words per question
          {isBaseline ? "." : `, against ${Math.round(b.wordsShown)} for the baseline.`}
        </p>
        <p className="text-sm">Facts lost: <b>{count("cut")}</b> cut by the chunker, <b>{count("missed")}</b> ranked too low or not found.</p>
        {r.split === "dev" && r.config.rerank && <p className="text-sm text-amber-200">The reranker learned from these questions, so this score flatters it. Trust the held-out check.</p>}
        {cmp && (
          <div className="border-t border-white/10 pt-3 text-sm" data-testid="comparison">
            <p className="text-white/70">Baseline: {describeConfig(b.config)}</p>
            <p>{cmp.bOnly} questions became answerable and {cmp.aOnly} stopped being answerable (paired test, p {cmp.pValue < 0.001 ? "< 0.001" : `= ${cmp.pValue.toFixed(3)}`}).</p>
            <p><b>{cmp.verdict}</b></p>
          </div>
        )}
      </div>

      <div className="panel grid gap-2 p-3">
        <h2 className="font-display text-xl">By question type</h2>
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-white/60"><tr><th className="py-1 font-normal">Type</th><th className="font-normal">Answerable</th><th className="text-right font-normal">MRR</th></tr></thead>
          <tbody>
            {r.types.map((t, i) => (
              <tr key={t.type} className="border-t border-white/10">
                <th scope="row" className="py-2 pr-2 font-normal">{TYPE_LABELS[t.type]} <span className="text-xs text-white/60">({t.n})</span></th>
                <td className="w-2/5 pr-2">
                  <div className="flex items-center gap-2">
                    <div className="relative h-3 flex-1 bg-white/10" aria-hidden>
                      <div className="h-full bg-[var(--accent)]" style={{ width: pct(t.complete) }} />
                      {!isBaseline && <div className="absolute -inset-y-0.5 w-0.5 bg-white" style={{ left: `min(${pct(b.types[i].complete)}, calc(100% - 2px))` }} />}
                    </div>
                    <span className="w-10 text-right">{pct(t.complete)}</span>
                  </div>
                </td>
                <td className="text-right">{t.mrr.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-xs text-white/60">{isBaseline ? "" : "The white mark is the baseline. "}Each type has few questions, so one question moves its bar a lot.</p>
      </div>

      <div className="panel grid gap-3 p-3">
        <h2 className="font-display text-xl">Misses ({misses.length} of {r.questions.length})</h2>
        <Pick label="Show" value={type} onChange={setType} options={[{ value: "all", label: "All types" }, ...r.types.map((t) => ({ value: t.type as string, label: `${TYPE_LABELS[t.type]} (${misses.filter((q) => q.type === t.type).length})` }))]} />
        {listed.length === 0 ? <p className="text-sm">No misses here.</p> : <div className="grid gap-2">{listed.map((q) => <Miss key={q.id} q={q} />)}</div>}
      </div>
    </section>
  );
}

export default function ReefBench() {
  const [config, setConfig] = useState<BenchConfig>(START);
  const [baseline, setBaseline] = useState<BenchConfig>(START);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [busy, setBusy] = useState<Split | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checks, setChecks] = useState(0);
  const client = useRef<ReefClient | null>(null);
  useEffect(() => () => { client.current?.close(); client.current = null; }, []);

  const [tab, setTab] = useState<"bench" | "scenarios">("bench");
  const getClient = () => (client.current ??= new ReefClient());

  const set = (patch: Partial<BenchConfig>) => setConfig((c) => ({ ...c, ...patch }));
  const run = async (split: Split) => {
    const c = getClient();
    setBusy(split);
    setError(null);
    try {
      const [result, base] = await Promise.all([c.run(config, split), c.run(baseline, split)]);
      setOutcome({ result, baseline: base });
      if (split === "test") setChecks((n) => n + 1);
    } catch (e) {
      if (client.current === c) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };
  const changed = outcome !== null && !same(outcome.result.config, config);
  const chunker = CHUNKERS.find((c) => c.id === config.chunker)!;

  return (
    <main className="mx-auto grid max-w-3xl gap-4 px-4 py-6" data-testid="reef">
      <nav className="flex items-center justify-between text-sm">
        <Link href="/" className="inline-flex min-h-11 items-center underline">Title</Link>
        <Link href="/learn" className="inline-flex min-h-11 items-center underline">Lessons</Link>
        <Link href="/guardian/reef" className="inline-flex min-h-11 items-center underline">Guardian</Link>
      </nav>
      <h1 className="font-display text-3xl text-[var(--accent)]">Retrieval Reef bench</h1>
      <div className="grid grid-cols-2 gap-3" role="group" aria-label="View">
        {([["bench", "Pipeline"], ["scenarios", "Scenarios"]] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} className={`px-btn min-h-11 px-4 py-2 ${tab === id ? "px-btn-primary" : ""}`} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {/* Both views stay mounted, so switching loses nothing. */}
      <div hidden={tab !== "scenarios"}><ReefScenarios getClient={getClient} /></div>
      <div className={tab === "bench" ? "grid gap-4" : "hidden"}>
      <p className="text-sm text-white/80">
        Build a search pipeline over the Lumen Labs Handbook, 142 made-up company documents, and see which facts reach the model. Change one step at a time.
        Tune on the practice questions, then check once on the held-out ones. No language model runs here: the bench scores retrieval only.
      </p>

      <section className="panel grid gap-4 p-3" aria-label="Pipeline">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Pick label="1. Chunker" value={config.chunker} options={CHUNKERS.map((c) => ({ value: c.id, label: c.label }))} note={chunker.note} onChange={(v) => set({ chunker: v })} />
          <Pick label="Largest chunk" value={config.size} disabled={config.chunker === "document"} options={SIZES.map((n) => ({ value: n as number, label: `${n} words` }))} onChange={(v) => set({ size: v })} />
          <Pick label="2. Retriever" value={config.retriever} options={RETRIEVERS.map((r) => ({ value: r.id, label: r.label }))} note={RETRIEVERS.find((r) => r.id === config.retriever)!.note} onChange={(v) => set({ retriever: v })} />
          <Pick label="3. Fusion constant k" value={config.rrfK} disabled={config.retriever !== "hybrid"} options={RRF_KS.map((k) => ({ value: k as number, label: `k = ${k}` }))} note={config.retriever === "hybrid" ? "Small k lets first places decide." : "Only the hybrid retriever fuses."} onChange={(v) => set({ rrfK: v })} />
          <Toggle label="4. Version filter" note={`Search only documents in force on the date asked about (today is ${BENCH_TODAY}).`} checked={config.versions} onChange={(v) => set({ versions: v })} />
          <Toggle label="5. Reranker" note="Reorders the top 30 with six features, trained on the practice questions." checked={config.rerank} onChange={(v) => set({ rerank: v })} />
          <Pick label="6. Show the model" value={cutoffId(config.cutoff)} options={CUTOFFS.map((c) => ({ value: c.id, label: c.label }))} note="Compare chunkers at an equal number of words." onChange={(v) => set({ cutoff: CUTOFFS.find((c) => c.id === v)!.value })} />
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="px-btn px-btn-primary px-4 py-2" disabled={busy !== null} onClick={() => void run("dev")}>Run practice questions</button>
          <button type="button" className="px-btn px-4 py-2" disabled={busy !== null} onClick={() => void run("test")}>Held-out check</button>
          <button type="button" className="px-btn px-4 py-2" disabled={busy !== null || same(config, baseline)} onClick={() => { setBaseline(config); setOutcome(null); }}>Make this the baseline</button>
        </div>
        <p className="text-xs text-white/60">Baseline: {describeConfig(baseline)}</p>
        {checks > 1 && <p className="text-sm text-amber-200" data-testid="peeks">You have looked at the held-out questions {checks} times. Each look you act on makes them less of a fair test.</p>}
        <p role="status" className="min-h-5 text-sm">
          {busy ? "Building the index and scoring every question…" : changed ? "Settings changed. The results below are from the earlier run." : ""}
        </p>
        {error && <p role="alert" className="text-sm text-rose-300">The bench stopped: {error}</p>}
      </section>

      {outcome && <Results key={`${outcome.result.split} ${describeConfig(outcome.result.config)}`} {...outcome} />}
      </div>
    </main>
  );
}
