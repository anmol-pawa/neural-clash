import { GOLDEN_QUESTIONS, relevantUnits, type GoldenQuestion } from "@/lib/datasets/golden";
import { HANDBOOK_DOCS, handbookDoc } from "@/lib/datasets/handbook";
import { HANDBOOK_FACTS } from "@/lib/datasets/handbookLabels";
import { dateInQuestion, inForceOn } from "@/lib/solvers/denseRetrieval";
import {
  bm25Index, bm25Scores, chunkStructure, contentTokens, factsPerChunk, indexedText, rankPositive, withTitles, type Chunk,
} from "@/lib/solvers/retrieval";
import { BENCH_TODAY } from "./config";
import {
  SCENARIO_K, type Evidence, type OptionResult, type RoutingCase, type RoutingResult, type ScenarioCase, type ScenarioId, type ScenarioResult,
  type ThresholdResult,
} from "./scenarioConfig";

/**
 * The four Reef scenarios: each measures every fix the player can choose, on one fixed pipeline (sections of up to 120 words,
 * BM25, top 5), so that only the fix differs. The rules see the question, the text and document metadata; labels only score.
 * Loads the handbook: run it in a worker. Pure logic, no DOM.
 */
type Claim = { doc: string; start: number; end: number; value: string };

/** Every statement about a fact, in any version of any document. */
function claims(fact: string): Claim[] {
  const f = HANDBOOK_FACTS[fact];
  return [...f.stated.map((p) => ({ ...p, value: f.value })), ...f.outdated, ...f.conflicting];
}

/** Names that document titles list: services, products and offices. */
const SERVICES: readonly string[] = HANDBOOK_DOCS.flatMap((d) => (d.kind === "service" && d.status === "current" ? [d.title.replace("Service card: ", "")] : []));
const NAMES: readonly string[] = [...new Set([...SERVICES, ...HANDBOOK_DOCS.flatMap((d) =>
  d.kind === "plans" ? [d.title.replace(" plans and limits", "")]
  : d.kind === "office" ? [d.title.replace(" office guide", "")] : [])])];
const mentions = (text: string, name: string) => new RegExp(`(?<![\\w-])${name}(?![\\w-])`, "i").test(text);

/** The routing round, in playing order. Its routes come from the golden labels, never from here. */
const ROUTING_IDS = [
  "tool-02", "direct-01", "unanswerable-07", "tool-09", "tool-06", "unanswerable-17", "tool-14", "exact-01", "tool-11", "tool-08",
] as const;
const ROUTING_SHOWN = 3;

export type Scenarios = { run: (id: ScenarioId) => ScenarioResult; routing: () => RoutingResult };

export function createScenarios(): Scenarios {
  const chunks: Chunk[] = withTitles(HANDBOOK_DOCS.flatMap((d) => chunkStructure(d, 120)), HANDBOOK_DOCS);
  const index = bm25Index(chunks.map((c) => contentTokens(indexedText(c))));
  const scoresFor = (q: string) => bm25Scores(index, contentTokens(q));
  const search = (q: string, date: string | null) => {
    const live = date === null ? null : inForceOn(HANDBOOK_DOCS, date);
    return rankPositive(scoresFor(q)).filter((c) => !live || live.has(chunks[c].doc));
  };
  const dateFor = (q: string) => dateInQuestion(q) ?? BENCH_TODAY;
  const of = (type: GoldenQuestion["type"]) => GOLDEN_QUESTIONS.filter((q) => q.type === type);

  /** The shown chunks that state a value for the question's fact, right or wrong, in rank order. */
  const evidence = (q: GoldenQuestion, shown: readonly number[]): Evidence[] => {
    const all = claims(q.facts[0]);
    return shown.flatMap((c, i) => {
      const { doc, start, end } = chunks[c];
      const hit = all.find((x) => x.doc === doc && start <= x.start && x.end <= end);
      if (!hit) return [];
      const d = handbookDoc(doc);
      return [{ rank: i + 1, title: d.title, kind: d.kind, effective: d.effective, value: hit.value, right: hit.value === q.answer[0] }];
    });
  };
  /** One question under one rule: the statement that the rule trusts. */
  const trusted = (q: GoldenQuestion, shown: readonly number[], pick: (e: readonly Evidence[]) => Evidence | undefined): ScenarioCase => {
    const found = evidence(q, shown), chosen = pick(found);
    return {
      id: q.id, group: "", question: q.question, answer: q.answer, outcome: !chosen ? "nothing" : chosen.right ? "right" : "wrong",
      evidence: found, chosen: chosen ? found.indexOf(chosen) : null,
    };
  };
  const first = (e: readonly Evidence[]) => e[0];
  const option = (id: string, cases: ScenarioCase[], wordsShown?: number): OptionResult => {
    const groups = [...new Set(cases.map((c) => c.group))];
    return {
      id, right: cases.filter((c) => c.outcome === "right").length, n: cases.length, cases, wordsShown,
      groups: groups.map((g) => ({ label: g, right: cases.filter((c) => c.group === g && c.outcome === "right").length, n: cases.filter((c) => c.group === g).length })),
    };
  };

  /**
   * One search per name in the question, inside that name's documents. If a question names one service, the card that the
   * search finds may name another: search that one's documents too. A rule, standing in for a model that plans searches.
   */
  const twoStep = (q: string): { shown: number[]; steps: string[] } => {
    const ranked = search(q, dateFor(q)), named = NAMES.filter((n) => mentions(q, n));
    const inside = (n: string) => ranked.filter((c) => mentions(chunks[c].context, n));
    if (named.length === 1) {
      const next = inside(named[0]).slice(0, SCENARIO_K).flatMap((c) => SERVICES.filter((n) => n !== named[0] && mentions(chunks[c].text, n)))[0];
      if (next) named.push(next);
    }
    if (named.length < 2) return { shown: ranked.slice(0, SCENARIO_K), steps: [] };
    const lists = named.map(inside), shown: number[] = [];
    for (let i = 0; shown.length < SCENARIO_K && lists.some((l) => i < l.length); i++) {
      for (const l of lists) if (l[i] !== undefined && !shown.includes(l[i]) && shown.length < SCENARIO_K) shown.push(l[i]);
    }
    return { shown, steps: named };
  };
  const words = (c: number) => indexedText(chunks[c]).match(/\S+/g)!.length;

  const runs: Record<ScenarioId, () => OptionResult[]> = {
    versions: () => {
      const under = (date: (q: string) => string | null) => of("outdated").map((q) => ({
        ...trusted(q, search(q.question, date(q.question)).slice(0, SCENARIO_K), first), group: q.asOf ? "Asks about June 2025" : "Asks about today",
      }));
      return [option("none", under(() => null)), option("latest", under(() => BENCH_TODAY)), option("dated", under(dateFor))];
    },
    conflicts: () => {
      const under = (pick: (e: readonly Evidence[]) => Evidence | undefined, reserve = false) => of("conflict").map((q) => {
        const ranked = search(q.question, dateFor(q.question)), top = ranked.slice(0, SCENARIO_K);
        const isPolicy = (c: number) => handbookDoc(chunks[c].doc).kind === "policy";
        const best = ranked.find(isPolicy);
        // The last slot goes to the best policy section when the top five hold none.
        const shown = reserve && best !== undefined && !top.some(isPolicy) ? [...top.slice(0, -1), best] : top;
        return { ...trusted(q, shown, pick), group: "" };
      });
      const policy = (e: readonly Evidence[]) => e.find((x) => x.kind === "policy") ?? e[0];
      return [
        option("first", under(first)),
        option("newest", under((e) => [...e].sort((a, b) => (a.effective < b.effective ? 1 : a.effective > b.effective ? -1 : 0))[0])),
        option("policy", under(policy)),
        option("reserve", under(policy, true)),
      ];
    },
    multihop: () => {
      const under = (plan: (q: string) => { shown: number[]; steps: string[] }) => {
        let total = 0;
        const cases = of("multihop").map((q): ScenarioCase => {
          const { shown, steps } = plan(q.question);
          total += shown.reduce((s, c) => s + words(c), 0);
          const units = relevantUnits(q), stated = factsPerChunk(shown.map((c) => chunks[c]), units);
          const found = units.map((places, f): Evidence => {
            const rank = stated.findIndex((s) => s.includes(f)) + 1, d = handbookDoc(places[0].doc);
            return { rank: rank || null, title: d.title, kind: d.kind, effective: d.effective, value: d.body.slice(places[0].start, places[0].end), right: rank > 0 };
          });
          return {
            id: q.id, group: q.hop === "chain" ? "One fact leads to the next" : "Compares two facts", question: q.question, answer: q.answer,
            outcome: found.every((e) => e.right) ? "right" : "nothing", evidence: found, chosen: null, steps,
          };
        });
        return option("", cases, total / cases.length);
      };
      const once = (k: number) => (q: string) => ({ shown: search(q, dateFor(q)).slice(0, k), steps: [] });
      return [{ ...under(once(SCENARIO_K)), id: "once" }, { ...under(once(2 * SCENARIO_K)), id: "more" }, { ...under(twoStep), id: "steps" }];
    },
  };

  /** Can the best BM25 score tell questions that the handbook answers from the rest? */
  const threshold = (): ThresholdResult => {
    const top = (q: GoldenQuestion) => {
      const scores = scoresFor(q.question), best = search(q.question, dateFor(q.question))[0];
      return best === undefined ? 0 : scores[best];
    };
    const all = GOLDEN_QUESTIONS.map((q) => ({ split: q.split, top: top(q), known: q.facts.length > 0 }));
    const rate = (split: "dev" | "test", t: number) => {
      const mine = all.filter((x) => x.split === split), known = mine.filter((x) => x.known), other = mine.filter((x) => !x.known);
      return { answered: known.filter((x) => x.top >= t).length, known: known.length, refused: other.filter((x) => x.top < t).length, other: other.length };
    };
    const balanced = (r: ReturnType<typeof rate>) => (r.answered / r.known + r.refused / r.other) / 2;
    // Chosen on practice questions for the best mean of the two rates; the lowest threshold wins a tie.
    const threshold = all.filter((x) => x.split === "dev").map((x) => x.top).sort((a, b) => a - b)
      .reduce((best, t) => (balanced(rate("dev", t)) > balanced(rate("dev", best)) ? t : best));
    return { threshold, dev: rate("dev", threshold), test: rate("test", threshold) };
  };

  return {
    run: (id) => ({ id, options: runs[id]() }),
    routing: () => ({
      cases: ROUTING_IDS.map((id): RoutingCase => {
        const q = GOLDEN_QUESTIONS.find((x) => x.id === id)!;
        return {
          id, question: q.question, answer: q.answer, route: q.tool ?? (q.type === "unanswerable" ? "refuse" : "answer"),
          results: search(q.question, dateFor(q.question)).slice(0, ROUTING_SHOWN).map((c) => ({ title: handbookDoc(chunks[c].doc).title, text: chunks[c].text })),
        };
      }),
      threshold: threshold(),
    }),
  };
}

