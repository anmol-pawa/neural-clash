"use client";

import { useRef, useState } from "react";
import type { ReefClient } from "@/lib/reef/client";
import {
  ROUTES, SCENARIO_K, SCENARIOS, type OptionResult, type RouteId, type RoutingResult, type Scenario, type ScenarioCase, type ScenarioResult,
} from "@/lib/reef/scenarioConfig";
import { mcnemar } from "@/lib/solvers/prompting";

const OUTCOME = { right: "right", wrong: "wrong value", nothing: "not found" } as const;

function Case({ c, scenario }: { c: ScenarioCase; scenario: Scenario }) {
  const facts = scenario.id === "multihop";
  return (
    <details className="rounded border border-white/10 bg-black/20" data-testid="case">
      <summary className="min-h-11 cursor-pointer p-3 text-sm">
        {c.question} <span className={`text-xs ${c.outcome === "right" ? "text-emerald-300" : "text-amber-200"}`}>{facts && c.outcome === "nothing" ? "a fact is missing" : OUTCOME[c.outcome]}</span>
      </summary>
      <div className="grid gap-2 px-3 pb-3 text-sm">
        <p><span className="text-white/60">Correct answer: </span>{c.answer.join("; ")}</p>
        {c.steps && c.steps.length > 0 && <p><span className="text-white/60">Searched for: </span>{c.steps.join(", then ")}</p>}
        {c.evidence.length === 0 && <p>No chunk shown says anything about this rule.</p>}
        {c.evidence.map((e, i) => (
          <div key={i} className={`border-l-4 pl-2 ${e.right ? "border-emerald-400" : "border-amber-300"}`}>
            <p className="break-words">{e.value}</p>
            <p className="text-xs text-white/70">
              {e.title} ({e.kind}), in force from {e.effective}. {e.rank === null ? "Not shown." : `Shown at place ${e.rank}.`}
              {c.chosen === i && <b> The rule trusts this one.</b>}
            </p>
          </div>
        ))}
      </div>
    </details>
  );
}

function Bar({ right, n }: { right: number; n: number }) {
  return <div className="h-3 bg-white/10" aria-hidden><div className="h-full bg-[var(--accent)]" style={{ width: `${(right / n) * 100}%` }} /></div>;
}

function versus(base: OptionResult, o: OptionResult): string {
  const m = mcnemar(base.cases.map((c) => c.outcome === "right"), o.cases.map((c) => c.outcome === "right"));
  return `Against the first option: ${m.bOnly} gained, ${m.aOnly} lost (paired test, p = ${m.pValue.toFixed(2)}).`;
}

function Measured({ scenario, result, guess }: { scenario: Scenario; result: ScenarioResult; guess: string }) {
  const [view, setView] = useState(guess);
  const best = Math.max(...result.options.map((o) => o.right));
  const mine = result.options.find((o) => o.id === guess)!, shown = result.options.find((o) => o.id === view)!;
  const label = (id: string) => scenario.options.find((o) => o.id === id)!.label;
  return (
    <div className="grid gap-4" data-testid="scenario-results" data-scenario={scenario.id} data-right={result.options.map((o) => o.right).join(",")}>
      <p role="status" className="text-sm">
        {mine.right === best
          ? <b className="text-emerald-300">Good call: no other option got more questions right.</b>
          : <b className="text-amber-200">Your choice got {mine.right} of {mine.n}. The best option got {best}.</b>}
      </p>
      <p className="text-xs text-white/70">Counted as right: {scenario.counts}.</p>
      <ul className="grid gap-4">
        {result.options.map((o, i) => (
          <li key={o.id} className="grid gap-1 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span>{label(o.id)}{o.id === guess && <span className="text-xs text-[var(--accent)]"> · your choice</span>}</span>
              <span className="shrink-0 font-display text-lg">{o.right} of {o.n}</span>
            </div>
            <Bar right={o.right} n={o.n} />
            {o.groups.length > 1 && <p className="text-xs text-white/70">{o.groups.map((g) => `${g.label}: ${g.right} of ${g.n}`).join(" · ")}</p>}
            {o.wordsShown !== undefined && <p className="text-xs text-white/70">The model reads about {Math.round(o.wordsShown)} words per question.</p>}
            {i > 0 && <p className="text-xs text-white/70">{versus(result.options[0], o)}</p>}
          </li>
        ))}
      </ul>
      <div className="grid gap-2 border-t border-white/10 pt-3 text-sm">
        <h3 className="font-display text-lg">What this shows</h3>
        <p>{scenario.finding}</p>
        <p><b>In an interview:</b> {scenario.interview}</p>
        <p className="text-xs text-white/70">With so few questions, a difference with p above 0.05 could be chance. The rules were written by someone who had read these questions, so expect lower scores on new questions.</p>
      </div>
      <div className="grid gap-2 border-t border-white/10 pt-3">
        <label className="grid gap-1 text-sm">
          <span className="text-white/70">Read the questions under</span>
          <select className="min-h-11 w-full rounded border border-white/20 bg-[#12142a] px-2 text-base" value={view} onChange={(e) => setView(e.target.value)}>
            {scenario.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
        {[...shown.cases].sort((a, b) => Number(a.outcome === "right") - Number(b.outcome === "right")).map((c) => <Case key={`${view} ${c.id}`} c={c} scenario={scenario} />)}
      </div>
    </div>
  );
}

function Fixes({ scenario, getClient }: { scenario: Scenario; getClient: () => ReefClient }) {
  const [guess, setGuess] = useState<string | null>(null);
  const [result, setResult] = useState<ScenarioResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const measure = async () => {
    setBusy(true);
    setError(null);
    try { setResult(await getClient().scenario(scenario.id)); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  return (
    <section className="panel grid gap-4 p-3" aria-label={scenario.title}>
      <h2 className="font-display text-xl">{scenario.title}</h2>
      <p className="text-sm">{scenario.brief}</p>
      {result && guess ? <Measured scenario={scenario} result={result} guess={guess} /> : (
        <>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm text-white/70">Which option will get the most questions right? Choose before you measure.</legend>
            {scenario.options.map((o) => (
              <label key={o.id} className={`grid min-h-11 cursor-pointer grid-cols-[auto_1fr] items-start gap-x-3 rounded border p-3 text-sm ${guess === o.id ? "border-[var(--accent)]" : "border-white/10"}`}>
                <input type="radio" name={scenario.id} className="mt-0.5 size-5 accent-[var(--accent)]" checked={guess === o.id} onChange={() => setGuess(o.id)} />
                <span>{o.label}<span className="block text-xs text-white/70">{o.note}</span></span>
              </label>
            ))}
          </fieldset>
          <button type="button" className="px-btn px-btn-primary min-h-11 px-4 py-2" disabled={!guess || busy} onClick={() => void measure()}>{busy ? "Measuring…" : "Measure every option"}</button>
        </>
      )}
      {error && <p role="alert" className="text-sm text-rose-300">The bench stopped: {error}</p>}
    </section>
  );
}

function Routing({ getClient }: { getClient: () => ReefClient }) {
  const [round, setRound] = useState<RoutingResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [at, setAt] = useState(0);
  const [picks, setPicks] = useState<RouteId[]>([]);
  const top = useRef<HTMLElement>(null);
  // The next question starts above the button that opens it.
  const show = (i: number) => { setAt(i); top.current?.scrollIntoView(); };
  const start = async () => {
    setBusy(true);
    setError(null);
    try { setRound(await getClient().routing()); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const route = (id: RouteId) => ROUTES.find((r) => r.id === id)!;
  const c = round?.cases[at], pick = picks[at];
  const score = round ? round.cases.filter((x, i) => picks[i] === x.route).length : 0;
  const t = round?.threshold.test;
  return (
    <section ref={top} className="panel grid gap-4 p-3" aria-label="When search is the wrong tool" data-testid="routing" data-route={c?.route} data-score={score}>
      <h2 className="font-display text-xl">When search is the wrong tool</h2>
      <p className="text-sm">Search nearly always returns something, even when no document can answer. Read the question and the top three results, then decide what the assistant should do next.</p>
      {!round && <button type="button" className="px-btn px-btn-primary min-h-11 px-4 py-2" disabled={busy} onClick={() => void start()}>{busy ? "Searching…" : "Start the round"}</button>}
      {error && <p role="alert" className="text-sm text-rose-300">The bench stopped: {error}</p>}
      {c && (
        <>
          <p className="text-xs text-white/70">Question {at + 1} of {round!.cases.length}</p>
          <p className="text-base"><b>{c.question}</b></p>
          <ol className="grid gap-2">
            {c.results.map((r, i) => (
              <li key={`${c.id} ${i}`} className="rounded border border-white/10 bg-black/20 p-2">
                <p className="text-xs text-white/70">{i + 1}. {r.title}</p>
                <p className="mt-1 max-h-32 overflow-y-auto whitespace-pre-wrap break-words text-xs" tabIndex={0}>{r.text}</p>
              </li>
            ))}
          </ol>
          <div className="grid gap-2 sm:grid-cols-2">
            {ROUTES.map((r) => (
              <button
                key={r.id} type="button" data-pick={r.id} disabled={pick !== undefined} onClick={() => setPicks([...picks, r.id])}
                className={`min-h-11 rounded border p-3 text-left text-sm ${pick !== undefined && r.id === c.route ? "border-emerald-400 bg-emerald-400/10" : pick === r.id ? "border-amber-300 bg-amber-300/10" : "border-white/20 bg-[#12142a]"}`}
              >{r.label}</button>
            ))}
          </div>
          <div role="status" className="grid gap-2 text-sm">
            {pick !== undefined && (
              <>
                <p><b className={pick === c.route ? "text-emerald-300" : "text-amber-200"}>{pick === c.route ? "Right." : `Better: ${route(c.route).label.toLowerCase()}.`}</b> {route(c.route).why}</p>
                {c.answer.length > 0 && <p><span className="text-white/60">Answer: </span>{c.answer.join(", ")}</p>}
              </>
            )}
          </div>
          {pick !== undefined && at + 1 < round!.cases.length && <button type="button" className="px-btn px-btn-primary min-h-11 px-4 py-2" onClick={() => show(at + 1)}>Next question</button>}
        </>
      )}
      {t && picks.length === round!.cases.length && (
        <div className="grid gap-2 border-t border-white/10 pt-3 text-sm" data-testid="routing-end">
          <p className="font-display text-xl">{score} of {round!.cases.length} right</p>
          <h3 className="font-display text-lg">Could a score cut-off do this for you?</h3>
          <p>
            A common idea is to refuse when the best search score is low. We chose the best cut-off on the practice questions and tried it on the held-out ones.
            It refused {t.refused} of the {t.other} questions that search cannot answer, but it also refused {t.known - t.answered} of the {t.known} that the handbook does answer.
          </p>
          <p>A search score measures shared words, not whether the text answers the question. &quot;Is auth-gate down right now?&quot; matches the auth-gate card very well.</p>
          <p><b>In an interview:</b> decide the route before or after the search as its own step, give it labelled questions of every type, and measure wrong answers and needless refusals separately.</p>
          <button type="button" className="px-btn min-h-11 px-4 py-2" onClick={() => { setPicks([]); show(0); }}>Play again</button>
        </div>
      )}
    </section>
  );
}

const TABS = [...SCENARIOS.map((s) => ({ id: s.id as string, title: s.title })), { id: "routing", title: "When search is the wrong tool" }];

export default function ReefScenarios({ getClient }: { getClient: () => ReefClient }) {
  const [open, setOpen] = useState(TABS[0].id);
  return (
    <div className="grid gap-4" data-testid="scenarios">
      <p className="text-sm text-white/80">
        Four situations that break a simple pipeline. Except where an option says otherwise, each uses sections of up to 120 words, BM25 and the top {SCENARIO_K} results, so only the fix differs.
        No language model runs here: fixed rules decide, and labels made for this handbook check them.
      </p>
      <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Scenario">
        {TABS.map((t, i) => (
          <button key={t.id} type="button" aria-pressed={open === t.id} onClick={() => setOpen(t.id)} className={`min-h-11 rounded border p-3 text-left text-sm ${open === t.id ? "border-[var(--accent)] bg-[var(--accent)]/10" : "border-white/20"}`}>{i + 1}. {t.title}</button>
        ))}
      </div>
      {SCENARIOS.map((s) => <div key={s.id} hidden={open !== s.id}><Fixes scenario={s} getClient={getClient} /></div>)}
      <div hidden={open !== "routing"}><Routing getClient={getClient} /></div>
    </div>
  );
}
