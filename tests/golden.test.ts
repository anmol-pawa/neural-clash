import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  contentWords, factRecallAt, GOLDEN_QUESTIONS, GOLDEN_TYPES, overlapIndex, overlapRank, relevantSections, sectionKey, trapSections,
  type GoldenQuestion, type GoldenType,
} from "../lib/datasets/golden";
import { HANDBOOK_DOCS, handbookDoc, handbookSections } from "../lib/datasets/handbook";
import { HANDBOOK_FACTS, HANDBOOK_FAMILIES } from "../lib/datasets/handbookLabels";

const of = (t: GoldenType) => GOLDEN_QUESTIONS.filter((q) => q.type === t);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const index = overlapIndex();
const wordsOf = new Map(index.map((s) => [s.key, s.words]));
const statement = (key: string) => {
  const cut = key.indexOf("#");
  return handbookSections(handbookDoc(key.slice(0, cut))).find((s) => s.heading === key.slice(cut + 1))!.text;
};
/** The share of a question's content words found in the relevant section that matches best. */
const wordShare = (q: GoldenQuestion) => {
  const words = [...contentWords(q.question)];
  return Math.max(...relevantSections(q).flat().map((k) => words.filter((w) => wordsOf.get(k)!.has(w)).length / words.length));
};

describe("golden set labels", () => {
  it("the committed JSON is exactly what the generator produces", () => {
    const r = spawnSync("node", ["scripts/data/gen-golden.mjs", "--check"], { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
  });

  it("has about 200 distinct questions, with enough of every type", () => {
    expect(GOLDEN_QUESTIONS.length).toBeGreaterThanOrEqual(190);
    expect(GOLDEN_QUESTIONS.length).toBeLessThanOrEqual(220);
    expect(new Set(GOLDEN_QUESTIONS.map((q) => q.id)).size).toBe(GOLDEN_QUESTIONS.length);
    expect(new Set(GOLDEN_QUESTIONS.map((q) => q.question.toLowerCase())).size).toBe(GOLDEN_QUESTIONS.length);
    for (const t of GOLDEN_TYPES) expect(of(t).length, t).toBeGreaterThanOrEqual(14);
    for (const q of GOLDEN_QUESTIONS) {
      expect(GOLDEN_TYPES, q.id).toContain(q.type);
      expect(q.question, q.id).toMatch(/^[A-Z`m].*[?.]$/);
      expect(q.question, q.id).not.toMatch(/\u2014|undefined|\|/);
    }
  });

  it("every needed fact is stated in a current section, or in the version in force on the date asked about", () => {
    for (const q of GOLDEN_QUESTIONS) {
      const groups = relevantSections(q);
      expect(groups.length > 0, q.id).toBe(q.type !== "unanswerable" && q.type !== "tool");
      groups.forEach((g, i) => {
        expect(g.length, q.id).toBeGreaterThan(0);
        const value = q.hop === "chain" ? HANDBOOK_FACTS[q.facts[i]].value : q.answer[i];
        for (const k of g) {
          expect(statement(k), `${q.id} ${k}`).toContain(value);
          expect(handbookDoc(k.split("#")[0]).status, q.id).toBe(q.asOf ? "superseded" : "current");
        }
      });
      const good = new Set(groups.flat());
      for (const k of trapSections(q)) {
        expect(good.has(k), q.id).toBe(false);
        expect(statement(k), k).toBeTruthy();
      }
    }
  });

  it("no question gives its answer away", () => {
    for (const q of GOLDEN_QUESTIONS) {
      // A comparison may name the options, but never the values.
      for (const a of q.tool ? [] : q.answer) expect(q.question.toLowerCase(), q.id).not.toContain(a.toLowerCase());
    }
  });

  it("only the outdated and conflict types have a rival statement, so each type isolates one difficulty", () => {
    for (const q of GOLDEN_QUESTIONS) {
      for (const id of q.facts) {
        const f = HANDBOOK_FACTS[id];
        if (q.type === "outdated") {
          expect(f.outdated.some((o) => o.value !== f.value), q.id).toBe(true);
          expect(f.conflicting, q.id).toEqual([]);
        } else if (q.type === "conflict") expect(f.conflicting.length, q.id).toBeGreaterThan(0);
        else expect([...f.outdated, ...f.conflicting], q.id).toEqual([]);
      }
    }
  });
});

describe("golden set types", () => {
  it("direct and paraphrased questions ask for the same facts; only the wording differs", () => {
    const direct = of("direct"), para = of("paraphrased");
    expect(para.map((q) => q.facts)).toEqual(direct.map((q) => q.facts));
    expect(para.map((q) => q.split)).toEqual(direct.map((q) => q.split));
    for (const q of direct) expect(wordShare(q), `${q.id} ${q.question}`).toBeGreaterThanOrEqual(0.6);
    for (const q of para) {
      expect(wordShare(q), `${q.id} ${q.question}`).toBeGreaterThan(0);
      expect(wordShare(q), `${q.id} ${q.question}`).toBeLessThanOrEqual(0.5);
    }
    expect(mean(para.map(wordShare))).toBeLessThan(mean(direct.map(wordShare)) / 2);
  });

  it("exact questions contain a rare code or name that the answering document also contains", () => {
    const has = (text: string, code: string) => new RegExp(`(?<![\\w.])${code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\w)`, "i").test(text);
    for (const q of of("exact")) {
      expect(has(q.question, q.code!), q.id).toBe(true);
      const docs = HANDBOOK_DOCS.filter((d) => has(d.body, q.code!)).map((d) => d.id);
      expect(docs.length, `${q.id}: ${docs}`).toBeLessThanOrEqual(3);
      expect(relevantSections(q).flat().some((k) => docs.includes(k.split("#")[0])), `${q.id}: ${docs}`).toBe(true);
    }
  });

  it("family questions name one member, and every sibling's section is a trap", () => {
    for (const q of of("family")) {
      const doc = relevantSections(q)[0][0].split("#")[0];
      const [kind, ids] = Object.entries(HANDBOOK_FAMILIES).find(([, m]) => m.includes(doc))!;
      const named = ids.filter((id) => q.question.toLowerCase().includes(id.slice(id.indexOf("-") + 1)));
      expect(named, q.id).toEqual([doc]);
      const siblings = trapSections(q).map((k) => k.split("#")[0]).filter((d) => ids.includes(d));
      expect(new Set(siblings).size, `${q.id} ${kind}`).toBe(ids.length - 1);
    }
  });

  it("outdated questions ask for today's rule, or name the year they ask about and get the old value", () => {
    const dated = of("outdated").filter((q) => q.asOf);
    expect(dated.length).toBeGreaterThanOrEqual(5);
    for (const q of of("outdated")) {
      const now = HANDBOOK_FACTS[q.facts[0]].value;
      if (q.asOf) {
        expect(q.question, q.id).toContain(q.asOf.slice(0, 4));
        expect(q.answer[0], q.id).not.toBe(now);
      } else {
        expect(q.question, q.id).not.toMatch(/20\d\d/);
        expect(q.answer, q.id).toEqual([now]);
      }
    }
  });

  it("the conflict type covers every planted conflict", () => {
    const planted = Object.keys(HANDBOOK_FACTS).filter((id) => HANDBOOK_FACTS[id].conflicting.length > 0);
    expect(new Set(of("conflict").flatMap((q) => q.facts))).toEqual(new Set(planted));
  });

  it("multi-hop questions need two documents, and a chain really leads from the first to the second", () => {
    for (const q of of("multihop")) {
      const docs = relevantSections(q).map((g) => new Set(g.map((k) => k.split("#")[0])));
      expect([...docs[0]].some((d) => docs[1].has(d)), q.id).toBe(false);
      if (q.hop !== "chain") continue;
      const bridge = HANDBOOK_FACTS[q.facts[0]].value;
      expect([...docs[1]], q.id).toContain(`svc-${bridge}`);
      expect(q.question, `${q.id} names the bridge`).not.toContain(bridge);
    }
  });

  it("nothing in the handbook mentions what an unanswerable question asks about", () => {
    for (const q of of("unanswerable")) {
      const re = new RegExp(q.absent!, "i");
      for (const d of HANDBOOK_DOCS) expect(re.test(d.body), `${q.id} ${d.id}`).toBe(false);
      expect(handbookDoc(q.near!).status, q.id).toBe("current");
    }
  });

  it("tool questions name their tool, and the counted answers match the service cards and office guides", () => {
    expect(new Set(of("tool").map((q) => q.tool))).toEqual(new Set(["live", "action", "aggregate", "compute"]));
    for (const q of of("tool")) expect(q.answer.length > 0, q.id).toBe(q.tool === "aggregate");
    // Counted again from the documents' text, not from the answer key.
    const cards = HANDBOOK_FAMILIES.service.map(handbookDoc);
    const answer = (start: string) => of("tool").find((q) => q.question.startsWith(start))!.answer;
    expect(answer("How many of our services are Tier 1")).toEqual([String(cards.filter((d) => d.body.includes("a Tier 1 service")).length)]);
    expect(answer("How many services have Porto")).toEqual([String(cards.filter((d) => d.body.includes("Main region: Porto")).length)]);
    expect([...answer("Which services depend directly")].sort()).toEqual(cards.filter((d) => d.body.includes("If auth-gate is down")).map((d) => d.id.slice(4)).sort());
    expect(answer("In how many offices")).toEqual([String(HANDBOOK_FAMILIES.office.filter((id) => handbookDoc(id).body.includes("at least two days ahead")).length)]);
  });
});

describe("dev/test split", () => {
  it("shares no fact, and gives each type about 40% dev", () => {
    const side = (s: string) => new Set(GOLDEN_QUESTIONS.filter((q) => q.split === s).flatMap((q) => q.facts));
    const dev = side("dev"), test = side("test");
    expect([...dev].filter((f) => test.has(f))).toEqual([]);
    for (const t of GOLDEN_TYPES) {
      const share = mean(of(t).map((q) => Number(q.split === "dev")));
      expect(share, t).toBeGreaterThanOrEqual(0.3);
      expect(share, t).toBeLessThanOrEqual(0.5);
    }
  });
});

describe("word-overlap baseline", () => {
  const scored = GOLDEN_TYPES.filter((t) => t !== "unanswerable" && t !== "tool");
  const round = (x: number) => Math.round(x * 100) / 100;
  function measure(qs: readonly GoldenQuestion[], idx = index) {
    const rows = qs.map((q) => {
      const ranked = overlapRank(q.question, idx), relevant = relevantSections(q), good = new Set(relevant.flat()), traps = new Set(trapSections(q));
      const first = ranked.findIndex((k) => good.has(k));
      return {
        recall1: factRecallAt(1, ranked, relevant), recall5: factRecallAt(5, ranked, relevant),
        // Can the question be answered at all from the first five sections?
        complete5: Number(factRecallAt(5, ranked, relevant) === 1),
        trapFirst: Number(ranked.slice(0, first < 0 ? ranked.length : first).some((k) => traps.has(k))),
      };
    });
    const avg = (k: keyof (typeof rows)[number]) => round(mean(rows.map((r) => r[k])));
    return { recall1: avg("recall1"), recall5: avg("recall5"), complete5: avg("complete5"), trapFirst: avg("trapFirst") };
  }
  const by = Object.fromEntries(scored.map((t) => [t, measure(of(t))]));

  it("measured per type over all versions of the handbook", () => {
    expect(by).toMatchInlineSnapshot(`
      {
        "conflict": {
          "complete5": 0.64,
          "recall1": 0.21,
          "recall5": 0.64,
          "trapFirst": 0.71,
        },
        "direct": {
          "complete5": 1,
          "recall1": 0.97,
          "recall5": 1,
          "trapFirst": 0,
        },
        "exact": {
          "complete5": 0.95,
          "recall1": 0.85,
          "recall5": 0.95,
          "trapFirst": 0,
        },
        "family": {
          "complete5": 1,
          "recall1": 0.9,
          "recall5": 1,
          "trapFirst": 0,
        },
        "multihop": {
          "complete5": 0.33,
          "recall1": 0.31,
          "recall5": 0.61,
          "trapFirst": 0,
        },
        "outdated": {
          "complete5": 0.96,
          "recall1": 0.71,
          "recall5": 0.96,
          "trapFirst": 0.25,
        },
        "paraphrased": {
          "complete5": 0.39,
          "recall1": 0.22,
          "recall5": 0.39,
          "trapFirst": 0,
        },
      }
    `);
  });

  it("the hard types are harder than direct questions, each in its own way", () => {
    // Wording: same facts, other words.
    expect(by.paraphrased.recall5).toBeLessThan(by.direct.recall5 - 0.4);
    // One question is not enough to find the second document.
    expect(by.multihop.complete5).toBeLessThan(by.direct.complete5 - 0.4);
    // A wrong statement outranks the right one.
    expect(by.direct.trapFirst).toBe(0);
    expect(by.outdated.trapFirst).toBeGreaterThan(0.15);
    expect(by.conflict.trapFirst).toBeGreaterThan(0.5);
  });

  it("families are easy while sections carry their document's title, and hard without it", () => {
    const bare = overlapIndex(HANDBOOK_DOCS, false);
    expect(by.family.recall1).toBeGreaterThanOrEqual(0.85);
    expect(measure(of("family"), bare).recall1).toBeLessThan(0.5);
    expect(measure(of("direct"), bare).recall1).toBeGreaterThan(0.7);
  });

  it("dropping superseded versions fixes today's questions and makes the dated ones impossible", () => {
    const live = overlapIndex(HANDBOOK_DOCS.filter((d) => d.status === "current"));
    const now = measure(of("outdated").filter((q) => !q.asOf), live), dated = measure(of("outdated").filter((q) => q.asOf), live);
    expect(now.trapFirst).toBe(0);
    expect(now.recall5).toBe(1);
    expect(dated.recall5).toBe(0);
    // It does nothing for conflicts: both documents are current.
    expect(measure(of("conflict"), live).trapFirst).toBeGreaterThan(0.5);
  });
});

describe("retrieval helpers", () => {
  it("contentWords drops stop words and common endings", () => {
    expect([...contentWords("How many releases does the release tool make?")]).toEqual(["releas", "tool", "make"]);
    expect(contentWords("error 429")).toEqual(new Set(["error", "429"]));
  });

  it("factRecallAt counts facts, not sections, and accepts any section that states one", () => {
    const relevant = [["a", "b"], ["c"]];
    expect(factRecallAt(1, ["b", "a", "c"], relevant)).toBe(0.5);
    expect(factRecallAt(2, ["b", "a", "c"], relevant)).toBe(0.5);
    expect(factRecallAt(3, ["b", "a", "c"], relevant)).toBe(1);
    expect(() => factRecallAt(5, ["a"], [])).toThrow();
  });

  it("overlapRank sorts by shared words, then by length", () => {
    const idx = [
      { key: "long", words: contentWords("red apple tree garden") },
      { key: "short", words: contentWords("red apple") },
      { key: "none", words: contentWords("blue") },
    ];
    expect(overlapRank("Where is a red apple?", idx)).toEqual(["short", "long", "none"]);
    expect(sectionKey("d", "H")).toBe("d#H");
  });
});
