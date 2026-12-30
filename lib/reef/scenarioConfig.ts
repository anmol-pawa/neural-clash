import type { HandbookKind } from "@/lib/datasets/handbook";

/**
 * The texts, options and result types of the Reef scenarios. Kept apart from `scenarios.ts`, which loads the handbook, so that
 * the page stays small. Every claim in `finding` is checked against the measured results in `tests/reef-scenarios.test.ts`.
 */
export type ScenarioId = "versions" | "conflicts" | "multihop";

/** Chunks shown to the model, unless an option says otherwise. */
export const SCENARIO_K = 5;

export type Scenario = {
  id: ScenarioId;
  title: string;
  brief: string;
  /** What counts as a success, in the results. */
  counts: string;
  /** The first option is what the others are compared with. */
  options: readonly { id: string; label: string; note: string }[];
  finding: string;
  interview: string;
};

export const SCENARIOS: readonly Scenario[] = [
  {
    id: "versions", title: "Two versions, one answer",
    brief: "The handbook keeps its old policies. The text of an old policy does not say that it was replaced; only its metadata does. Most staff ask about today's rule, but some ask what the rule was in June 2025.",
    counts: "the first statement about the topic comes from the version in force on the date asked about",
    options: [
      { id: "none", label: "Search every version", note: "Trust the ranking to put the right version first." },
      { id: "latest", label: "Search only today's versions", note: "Drop every replaced document from the index." },
      { id: "dated", label: "Search the versions in force on the date asked about", note: "Read a date from the question. Without one, use today." },
    ],
    finding: "Deleting old versions makes every question about the past unanswerable, and in most of them the search still brings back a wrong value. Filtering by the date in the question fixes both groups. The date reader here is a simple rule: it understands \"June 2025\", but not \"before the move\".",
    interview: "Say that you would store effective dates and replaced-by links as metadata, and filter before the top-k cut. Then ask whether users need answers about the past.",
  },
  {
    id: "conflicts", title: "Two documents disagree",
    brief: "Some FAQs and notes contradict the policy, and both documents are current, so the version filter cannot help. The policy is the official source. Which statement should the assistant trust?",
    counts: "the statement that the rule trusts has the official value",
    options: [
      { id: "first", label: "Trust the best-ranked statement", note: "What you get when nobody plans for conflicts." },
      { id: "newest", label: "Trust the newest document", note: "Compare effective dates." },
      { id: "policy", label: "Trust a policy over other documents", note: "Use the document type as a level of authority." },
      { id: "reserve", label: "Trust a policy, and keep one place for a policy section", note: "If the top five hold no policy, the best one replaces the fifth result." },
    ],
    finding: "Newer is not the same as official: here a draft note and a new FAQ are newer than the policies they contradict. Authority works better, but only when the policy was retrieved. Keeping a place for a policy section helps a little more, and still misses questions where the search finds the wrong section.",
    interview: "Rank your sources by authority with the people who own them, show the source next to the answer, and report conflicts so that somebody fixes the document. If the model sees two values, it should say so.",
  },
  {
    id: "multihop", title: "Two facts for one question",
    brief: "Some questions need two facts from two documents. In a chain, the first fact tells you where to look for the second: to find who owns the service that auth-gate needs, you must first find out which service that is.",
    counts: "both facts are among the chunks shown",
    options: [
      { id: "once", label: "One search, top 5", note: "The usual pipeline." },
      { id: "more", label: "One search, top 10", note: "Give the model twice as many chunks." },
      { id: "steps", label: "Two searches, 5 chunks in total", note: "Search the named service's card, find the next service in it, then search that card. If the question names two things, search once for each." },
    ],
    finding: "More chunks help when a question compares two things, because its words match both. They hardly help a chain: the question never names the second document. A second search that uses the first result finds more chains with the same amount of text, but it fails on several, and each step adds delay.",
    interview: "Name the two shapes, comparison and chain, and use the cheap fix for the first. For chains, describe an agent loop with a limit on steps, or store the links between services in a database and query that.",
  },
];

export type Evidence = {
  /** Place among the chunks shown, or null if it was not shown. */
  rank: number | null;
  title: string;
  kind: HandbookKind;
  effective: string;
  value: string;
  /** versions, conflicts: the value is the correct one. multihop: the fact was shown. */
  right: boolean;
};

export type ScenarioCase = {
  id: string;
  /** Questions that behave alike; "" if the scenario has one group. */
  group: string;
  question: string;
  answer: string[];
  outcome: "right" | "wrong" | "nothing";
  evidence: Evidence[];
  /** versions, conflicts: index of the statement that the rule trusts. */
  chosen: number | null;
  /** multihop: the names searched for one by one; empty for a single search. */
  steps?: string[];
};

export type OptionResult = {
  id: string;
  right: number;
  n: number;
  groups: { label: string; right: number; n: number }[];
  /** multihop: mean words shown per question. */
  wordsShown?: number;
  cases: ScenarioCase[];
};
export type ScenarioResult = { id: ScenarioId; options: OptionResult[] };

/** What the assistant can do next, once it has seen the search results. */
export const ROUTES = [
  { id: "answer", label: "Answer from these results", why: "The results state the answer, so quote it and name the document." },
  { id: "refuse", label: "Say the handbook does not cover it", why: "The results look related, but none of them answers the question. Say so, and point to the right team." },
  { id: "live", label: "Look it up in a live system", why: "The answer changes from minute to minute or belongs to one person. Documents only describe the system, so call a read-only API." },
  { id: "action", label: "Prepare an action and ask for confirmation", why: "The user wants something done, not explained. Call a tool that changes data, with permission checks and a confirmation." },
  { id: "aggregate", label: "Count over all records", why: "The answer depends on every record, and top-k search shows only a few. Query structured data instead." },
  { id: "compute", label: "Use a calculator", why: "This is arithmetic, and no document holds the result. Let code do the calculation." },
] as const;
export type RouteId = (typeof ROUTES)[number]["id"];

export type RoutingCase = {
  id: string;
  question: string;
  route: RouteId;
  /** Empty when no document holds a value. */
  answer: string[];
  results: { title: string; text: string }[];
};

export type ThresholdRates = {
  /** Handbook questions that stay above the cut-off, of `known`. */
  answered: number; known: number;
  /** Questions that documents cannot answer and that fall below it, of `other`. */
  refused: number; other: number;
};
export type ThresholdResult = { threshold: number; dev: ThresholdRates; test: ThresholdRates };
export type RoutingResult = { cases: RoutingCase[]; threshold: ThresholdResult };
