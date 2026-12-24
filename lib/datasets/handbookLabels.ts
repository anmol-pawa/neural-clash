import labels from "@/content/datasets/handbook-labels.json";

/**
 * The answer key of the Lumen Labs Handbook, computed by `scripts/data/gen-handbook.mjs` from marks in the source text.
 * For scoring and tests only: a retrieval pipeline must never import this.
 */
export type FactPlace = {
  doc: string;
  /** The `##` heading the statement sits under ("" before the first one). */
  section: string;
  /** Character range of the value in the document's body. */
  start: number;
  end: number;
};
export type ClaimPlace = FactPlace & { value: string };

export type HandbookFact = {
  /** The value in force. */
  value: string;
  /** Every place in a current document that states the value in force. */
  stated: FactPlace[];
  /** Statements in superseded versions. Their value may be the old one or one that never changed. */
  outdated: ClaimPlace[];
  /** Current documents that state something else (a planted conflict). */
  conflicting: ClaimPlace[];
};

export const HANDBOOK_FACTS: Readonly<Record<string, HandbookFact>> = labels.facts;
/** Groups of documents that share a skeleton, by kind. */
export const HANDBOOK_FAMILIES: Readonly<Record<"service" | "plans" | "office", string[]>> = labels.families;
