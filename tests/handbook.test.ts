import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { HANDBOOK_DOCS, handbookDoc, handbookSections, shingleSimilarity } from "../lib/datasets/handbook";
import { HANDBOOK_FACTS, HANDBOOK_FAMILIES } from "../lib/datasets/handbookLabels";

const facts = Object.entries(HANDBOOK_FACTS);
const current = HANDBOOK_DOCS.filter((d) => d.status === "current");
const superseded = HANDBOOK_DOCS.filter((d) => d.status === "superseded");

describe("Lumen Labs Handbook", () => {
  it("the committed JSON is exactly what the generator produces", () => {
    const r = spawnSync("node", ["scripts/data/gen-handbook.mjs", "--check"], { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
  });

  it("has about 150 documents of every kind, with unique ids and clean text", () => {
    expect(HANDBOOK_DOCS.length).toBeGreaterThanOrEqual(140);
    expect(HANDBOOK_DOCS.length).toBeLessThanOrEqual(160);
    expect(new Set(HANDBOOK_DOCS.map((d) => d.id)).size).toBe(HANDBOOK_DOCS.length);
    expect(new Set(HANDBOOK_DOCS.map((d) => d.kind)).size).toBe(9);
    for (const d of HANDBOOK_DOCS) {
      expect(d.body.startsWith(`# ${d.title}\n`), d.id).toBe(true);
      expect(d.body, d.id).not.toMatch(/\[\[|\]\]|undefined|\u2014/);
      expect(d.body.split(/\s+/).length, d.id).toBeGreaterThan(50);
    }
    expect(() => handbookDoc("nope")).toThrow();
  });

  it("sections tile each body exactly", () => {
    for (const d of HANDBOOK_DOCS) {
      const s = handbookSections(d);
      expect(s.map((x) => x.text).join("")).toBe(d.body);
      expect(s[0].heading).toBe("");
      expect(s.length, d.id).toBeGreaterThanOrEqual(4);
    }
    expect(handbookSections({ body: "## A\nx\n## B\ny" }).map((s) => s.heading)).toEqual(["A", "B"]);
    expect(handbookSections({ body: "plain" })).toEqual([{ heading: "", start: 0, end: 5, text: "plain" }]);
  });

  it("every label points at the exact text and the right section", () => {
    expect(facts.length).toBeGreaterThan(250);
    for (const [id, f] of facts) {
      expect(f.stated.length, id).toBeGreaterThan(0);
      const places = [...f.stated.map((p) => ({ ...p, value: f.value })), ...f.outdated, ...f.conflicting];
      for (const p of places) {
        const d = handbookDoc(p.doc);
        expect(d.body.slice(p.start, p.end), id).toBe(p.value);
        const s = handbookSections(d).find((x) => p.start >= x.start && p.end <= x.end);
        expect(s?.heading, id).toBe(p.section);
      }
      for (const p of [...f.stated, ...f.conflicting]) expect(handbookDoc(p.doc).status, id).toBe("current");
      for (const p of f.outdated) expect(handbookDoc(p.doc).status, id).toBe("superseded");
    }
  });

  it("superseded versions differ from their successor in a fact, and only the metadata says they were replaced", () => {
    expect(superseded.length).toBeGreaterThanOrEqual(15);
    for (const d of superseded) {
      const next = handbookDoc(d.supersededBy!);
      expect(next.status).toBe("current");
      expect(next.version).toBe(d.version + 1);
      expect(d.effective < next.effective, d.id).toBe(true);
      expect(d.body).not.toMatch(/superseded|replaced by|out of date/i);
      expect(facts.some(([, f]) => f.outdated.some((o) => o.doc === d.id && o.value !== f.value)), d.id).toBe(true);
      expect(shingleSimilarity(d.body, next.body), d.id).toBeGreaterThan(0.5);
    }
  });

  it("planted conflicts are real, and neither 'newest wins' nor 'oldest wins' resolves them all", () => {
    const conflicts = facts.flatMap(([id, f]) => f.conflicting.map((c) => ({ id, f, c })));
    expect(conflicts.length).toBeGreaterThanOrEqual(6);
    let claimIsNewer = 0, claimIsOlder = 0;
    for (const { id, f, c } of conflicts) {
      expect(c.value, id).not.toBe(f.value);
      const authority = f.stated.map((p) => handbookDoc(p.doc)).find((d) => d.kind === "policy");
      expect(authority, `${id} needs a policy that settles it`).toBeDefined();
      expect(handbookDoc(c.doc).kind, id).not.toBe("policy");
      if (handbookDoc(c.doc).effective > authority!.effective) claimIsNewer++;
      else claimIsOlder++;
    }
    expect(claimIsNewer).toBeGreaterThan(0);
    expect(claimIsOlder).toBeGreaterThan(0);
  });

  it("family members are near-duplicates of each other, and other documents are not", () => {
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const pairs = (ids: string[]) => ids.flatMap((a, i) => ids.slice(i + 1).map((b) => shingleSimilarity(handbookDoc(a).body, handbookDoc(b).body)));
    for (const [k, ids] of Object.entries(HANDBOOK_FAMILIES)) {
      expect(ids.length, k).toBeGreaterThanOrEqual(6);
      expect(mean(pairs(ids)), k).toBeGreaterThan(0.3);
    }
    // Tables are followed by a blank line, so a structure-aware chunker can tell where they stop.
    for (const d of HANDBOOK_DOCS) expect(d.body, d.id).not.toMatch(/^\|.*\n[^|\n]/m);
    const inFamily = new Set(Object.values(HANDBOOK_FAMILIES).flat());
    const others = pairs(current.filter((d) => !inFamily.has(d.id)).map((d) => d.id));
    expect(Math.max(...others)).toBeLessThan(0.2);
  });

  it("documents that refer to another one by name point at a real title or service", () => {
    const titles = new Set(HANDBOOK_DOCS.map((d) => d.title));
    const refs = HANDBOOK_DOCS.flatMap((d) => [...d.body.matchAll(/the ([A-Z][a-z]+(?: [a-z]+)* (?:policy|guide))\b/g)].map((m) => m[1]));
    expect(refs.length).toBeGreaterThan(3);
    for (const r of refs) expect(titles.has(r), r).toBe(true);
    const services = new Set(HANDBOOK_FAMILIES.service.map((id) => id.slice(4)));
    for (const d of HANDBOOK_DOCS.filter((x) => x.kind === "runbook")) {
      expect(services.has(d.title.replace("Runbook: ", "").split(" ")[0]), d.id).toBe(true);
    }
  });
});

describe("shingleSimilarity", () => {
  it("is 1 for the same words, 0 for unrelated text, and symmetric", () => {
    expect(shingleSimilarity("a b c d", "A, b c. D!")).toBe(1);
    expect(shingleSimilarity("a b c d", "e f g h")).toBe(0);
    // {abc, bcd} and {abc, bce}: one shared shingle of three.
    expect(shingleSimilarity("a b c d", "a b c e")).toBeCloseTo(1 / 3, 12);
    expect(shingleSimilarity("a b c e", "a b c d")).toBeCloseTo(1 / 3, 12);
    expect(shingleSimilarity("", "")).toBe(1);
  });
});
