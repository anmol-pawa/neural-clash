import handbook from "@/content/datasets/handbook.json";

/**
 * The Lumen Labs Handbook: an original, fictional company knowledge base for the Retrieval Reef. The text and its planted
 * difficulties are documented in `scripts/data/gen-handbook.mjs`. The answer key is in `handbookLabels.ts`, a separate
 * module, so that a retrieval pipeline cannot read it by accident. Pure logic, no DOM. The JSON is large: import this only
 * from code that is loaded on demand.
 */
export type HandbookKind = "policy" | "faq" | "guide" | "note" | "spec" | "plans" | "runbook" | "service" | "office";

export type HandbookDoc = {
  id: string;
  title: string;
  kind: HandbookKind;
  team: string;
  version: number;
  /** ISO date from which this version applies. */
  effective: string;
  /** Only this field says that a document was replaced; its text does not. */
  status: "current" | "superseded";
  supersededBy?: string;
  /** Markdown: a title, a version line, then `##` sections with paragraphs, lists and tables. */
  body: string;
};

export const HANDBOOK_PROCESS: string = handbook.process;
export const HANDBOOK_DOCS = handbook.docs as readonly HandbookDoc[];

const BY_ID = new Map(HANDBOOK_DOCS.map((d) => [d.id, d]));

export function handbookDoc(id: string): HandbookDoc {
  const d = BY_ID.get(id);
  if (!d) throw new Error(`no handbook document "${id}"`);
  return d;
}

export type HandbookSection = {
  /** The `##` heading, or "" for the text before the first one. */
  heading: string;
  /** Character range in `body`, heading included. The sections of a document tile its body exactly. */
  start: number;
  end: number;
  text: string;
};

export function handbookSections(doc: Pick<HandbookDoc, "body">): HandbookSection[] {
  const heads = [...doc.body.matchAll(/^## (.+)$/gm)].map((m) => ({ heading: m[1], start: m.index }));
  if (heads.length === 0 || heads[0].start > 0) heads.unshift({ heading: "", start: 0 });
  return heads.map(({ heading, start }, i) => {
    const end = heads[i + 1]?.start ?? doc.body.length;
    return { heading, start, end, text: doc.body.slice(start, end) };
  });
}

/** Jaccard similarity of the sets of lowercase k-word shingles: 1 for the same text, near 0 for unrelated text. */
export function shingleSimilarity(a: string, b: string, k = 3): number {
  const shingles = (s: string) => {
    const words = s.toLowerCase().match(/[a-z0-9]+/g) ?? [];
    const out = new Set<string>();
    for (let i = 0; i + k <= words.length; i++) out.add(words.slice(i, i + k).join(" "));
    return out;
  };
  const A = shingles(a), B = shingles(b);
  if (A.size === 0 && B.size === 0) return 1;
  let both = 0;
  for (const s of A) if (B.has(s)) both++;
  return both / (A.size + B.size - both);
}
