import golden from "@/content/datasets/handbook-golden.json";
import { HANDBOOK_DOCS, handbookDoc, handbookSections, type HandbookDoc } from "@/lib/datasets/handbook";
import { HANDBOOK_FACTS, HANDBOOK_FAMILIES, type FactPlace } from "@/lib/datasets/handbookLabels";
import { contentTokens, textUnits, type Span } from "@/lib/solvers/retrieval";

/**
 * The golden set for the Retrieval Reef: original questions about the Lumen Labs Handbook, labelled by fact id
 * (`scripts/data/gen-golden.mjs`). Relevant and misleading sections are looked up in the handbook's answer key. For scoring
 * only: a pipeline may see `question` and nothing else. Pure logic, no DOM.
 */
export const GOLDEN_TYPES = [
  "direct", "paraphrased", "exact", "family", "outdated", "conflict", "multihop", "unanswerable", "tool",
] as const;
export type GoldenType = (typeof GOLDEN_TYPES)[number];

export type GoldenQuestion = {
  id: string;
  type: GoldenType;
  /** Tune on dev, report on test. No fact is used on both sides. */
  split: "dev" | "test";
  question: string;
  /** Facts needed to answer, in reading order. Empty when the handbook cannot answer. */
  facts: string[];
  /** Computed values. Empty for unanswerable questions, and for tool questions that need live data, an action or arithmetic. */
  answer: string[];
  /** exact: the code or name that the question and its document share. */
  code?: string;
  /** outdated: the question asks about the rule in force on this ISO date, not today's. */
  asOf?: string;
  /** multihop: in a chain, the first fact only tells you where to look for the second. */
  hop?: "chain" | "compare";
  /** unanswerable: a document that looks relevant, and a pattern that matches no document. */
  near?: string;
  absent?: string;
  /** tool: what the question needs instead of retrieval. */
  tool?: "live" | "action" | "aggregate" | "compute";
};

export const GOLDEN_QUESTIONS = golden.questions as readonly GoldenQuestion[];

/** One section of one document, written `doc#heading`. */
export type SectionKey = string;
export const sectionKey = (doc: string, heading: string): SectionKey => `${doc}#${heading}`;
const keys = (places: readonly FactPlace[]) => [...new Set(places.map((p) => sectionKey(p.doc, p.section)))];

/** For each fact the question needs, the places that state it: today's, or those in force on the date asked about. */
function relevantPlaces(q: Pick<GoldenQuestion, "facts" | "asOf">): FactPlace[][] {
  return q.facts.map((id) => {
    const f = HANDBOOK_FACTS[id];
    if (!q.asOf) return f.stated;
    const date = q.asOf;
    return f.outdated.filter((o) => {
      const d = handbookDoc(o.doc);
      return d.effective <= date && date < handbookDoc(d.supersededBy!).effective;
    });
  });
}

/** For each fact the question needs, the sections that state it. One section of each group is enough. */
export const relevantSections = (q: Pick<GoldenQuestion, "facts" | "asOf">): SectionKey[][] => relevantPlaces(q).map(keys);

const UNITS = new Map<string, Span[]>();
/**
 * For each fact the question needs, the sentences, list items or table rows that state it. A chunk of any size can be scored
 * against these. The whole unit is required, not just the value: a chunk that holds only "10:00" answers nothing.
 */
export function relevantUnits(q: Pick<GoldenQuestion, "facts" | "asOf">): (Span & { doc: string })[][] {
  return relevantPlaces(q).map((places) => places.map((p) => {
    if (!UNITS.has(p.doc)) UNITS.set(p.doc, textUnits(handbookDoc(p.doc).body));
    const unit = UNITS.get(p.doc)!.find((u) => u.start <= p.start && p.end <= u.end);
    if (!unit) throw new Error(`the value at ${p.doc}:${p.start} is not inside one unit`);
    return { doc: p.doc, ...unit };
  }));
}

/**
 * Sections that look right and mislead: another version of the rule, a current document that contradicts it, or, for a
 * family question, the same section about another member of the family.
 */
export function trapSections(q: Pick<GoldenQuestion, "facts" | "asOf" | "type">): SectionKey[] {
  const good = new Set(relevantSections(q).flat());
  const out = q.facts.flatMap((id) => {
    const f = HANDBOOK_FACTS[id];
    const other = keys([...f.stated, ...f.outdated, ...f.conflicting]);
    if (q.type !== "family") return other;
    const siblings = f.stated.flatMap((p) => {
      const ids = Object.values(HANDBOOK_FAMILIES).find((m) => m.includes(p.doc)) ?? [];
      return ids.flatMap((doc) => handbookSections(handbookDoc(doc)).filter((s) => s.heading === p.section).map((s) => sectionKey(doc, s.heading)));
    });
    return [...other, ...siblings];
  });
  return [...new Set(out)].filter((k) => !good.has(k));
}

/** The set of a text's content words (see `contentTokens`). */
export const contentWords = (text: string): Set<string> => new Set(contentTokens(text));

export type IndexedSection = { key: SectionKey; words: Set<string> };

/** Every section of the given documents as a set of content words, with its document's title unless `titles` is false. */
export function overlapIndex(docs: readonly HandbookDoc[] = HANDBOOK_DOCS, titles = true): IndexedSection[] {
  return docs.flatMap((d) => handbookSections(d).map((s) => ({ key: sectionKey(d.id, s.heading), words: contentWords(titles ? `${d.title} ${s.text}` : s.text) })));
}

/** The baseline to beat: rank sections by the number of question words they contain, shorter sections first on ties. */
export function overlapRank(question: string, index: readonly IndexedSection[]): SectionKey[] {
  const q = [...contentWords(question)];
  return index
    .map((s) => ({ s, hits: q.filter((w) => s.words.has(w)).length }))
    .sort((a, b) => b.hits - a.hits || a.s.words.size - b.s.words.size || (a.s.key < b.s.key ? -1 : 1))
    .map(({ s }) => s.key);
}

/** The share of needed facts that the first k sections state. */
export function factRecallAt(k: number, ranked: readonly SectionKey[], relevant: readonly SectionKey[][]): number {
  if (relevant.length === 0) throw new Error("recall is undefined for a question without relevant sections");
  const top = new Set(ranked.slice(0, k));
  return relevant.filter((g) => g.some((s) => top.has(s))).length / relevant.length;
}
