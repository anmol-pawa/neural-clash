import { describe, expect, it } from "vitest";
import { GOLDEN_QUESTIONS, type GoldenQuestion } from "../lib/datasets/golden";
import { retrievable, scoreGolden, summarise, type Cutoff } from "../lib/datasets/goldenEval";
import { HANDBOOK_DOCS } from "../lib/datasets/handbook";
import { mcnemar } from "../lib/solvers/prompting";
import {
  bm25Index, bm25Scores, chunkSentences, chunkStructure, contentTokens, indexedText, rankPositive, textUnits, withTitles, wordCount, type Chunk,
} from "../lib/solvers/retrieval";
import { boundarySimilarity, chunkSemantic, documentEmbedder } from "../lib/solvers/semanticChunk";

/** Two hand-made topics: cats on one axis, rockets on the other. */
const toy = (text: string) => ["cat", "rocket"].map((w) => text.toLowerCase().split(w).length - 1);
const doc = (body: string) => ({ id: "d", title: "T", body });
const texts = (cs: readonly Chunk[]) => cs.map((c) => c.text);

describe("semantic chunker", () => {
  const body = "Cat one. Cat two. Cat three. Rocket one. Rocket two.";

  it("cuts where the topic changes", () => {
    const s = boundarySimilarity(body, textUnits(body), toy, 1);
    expect(s).toEqual([1, 1, 0, 1].map((x) => expect.closeTo(x, 12)));
    expect(texts(chunkSemantic([doc(body)], toy, { size: 100, window: 1 }))).toEqual(["Cat one. Cat two. Cat three.", "Rocket one. Rocket two."]);
    expect(texts(chunkSemantic([doc(body)], toy, { size: 100, window: 1, cutShare: 0 }))).toEqual([body]);
  });

  it("a wider window smooths over one stray sentence", () => {
    const stray = "Cat one. Cat two. Rocket. Cat three. Cat four.";
    const at = (w: number) => boundarySimilarity(stray, textUnits(stray), toy, w)[1]!;
    expect(at(1)).toBeCloseTo(0, 12);
    expect(at(2)).toBeGreaterThan(0.7);
  });

  it("a size limit cuts at the least similar boundary first", () => {
    expect(texts(chunkSemantic([doc(body)], toy, { size: 6, window: 1, cutShare: 0 }))).toEqual(["Cat one. Cat two. Cat three.", "Rocket one. Rocket two."]);
  });

  it("does not leave a heading at the end of a chunk, and never cuts on missing evidence", () => {
    const b = "## Cat\n\nCat one. Rocket one.\n\n## Rocket\n\nUnknown words.";
    expect(boundarySimilarity(b, textUnits(b), toy, 1)[0]).toBeNull();
    expect(boundarySimilarity(b, textUnits(b), toy, 1).at(-1)).toBeNull();
    for (const size of [3, 5, 8]) for (const t of texts(chunkSemantic([doc(b)], toy, { size, window: 1 }))) {
      if (textUnits(t).length > 1) expect(t.split("\n").at(-1), t).not.toMatch(/^#/);
    }
  });

  it("rejects bad settings and handles empty input", () => {
    for (const o of [{ size: 0 }, { size: 5, window: 0 }, { size: 5, cutShare: 2 }]) expect(() => chunkSemantic([doc(body)], toy, o)).toThrow(RangeError);
    expect(chunkSemantic([doc("")], toy, { size: 5 })).toEqual([]);
  });

  const embed = documentEmbedder(HANDBOOK_DOCS);

  it("on the handbook: exact slices that keep every word, whole units, and the size limit", () => {
    for (const size of [10, 30, 60, 120]) {
      const chunks = chunkSemantic(HANDBOOK_DOCS, embed, { size });
      for (const d of HANDBOOK_DOCS) {
        const mine = chunks.filter((c) => c.doc === d.id);
        expect(mine.flatMap((c) => textUnits(c.text).map((u) => c.text.slice(u.start, u.end)))).toEqual(textUnits(d.body).map((u) => d.body.slice(u.start, u.end)));
        for (const c of mine) {
          expect(c.text).toBe(d.body.slice(c.start, c.end));
          if (wordCount(c.text) > size) expect(textUnits(c.text).length).toBe(1);
        }
      }
    }
  });

  it("measured with BM25 on the golden set: compared with sentence packing and sections", () => {
    const all = retrievable(GOLDEN_QUESTIONS);
    const run = (chunks: readonly Chunk[], qs: readonly GoldenQuestion[], cutoff: Cutoff) => {
      const index = bm25Index(chunks.map((c) => contentTokens(indexedText(c))));
      return scoreGolden(chunks, (q) => rankPositive(bm25Scores(index, contentTokens(q))), qs, cutoff);
    };
    const r2 = (x: number) => Math.round(x * 100) / 100;
    const sets = {
      "semantic 60": withTitles(chunkSemantic(HANDBOOK_DOCS, embed, { size: 60 }), HANDBOOK_DOCS),
      "sentences 60": withTitles(HANDBOOK_DOCS.flatMap((d) => chunkSentences(d, 60)), HANDBOOK_DOCS),
      "semantic 30": withTitles(chunkSemantic(HANDBOOK_DOCS, embed, { size: 30 }), HANDBOOK_DOCS),
      "sentences 30": withTitles(HANDBOOK_DOCS.flatMap((d) => chunkSentences(d, 30)), HANDBOOK_DOCS),
      "sections": withTitles(HANDBOOK_DOCS.flatMap((d) => chunkStructure(d, 120)), HANDBOOK_DOCS),
    };
    const words = { words: 150 };
    const test = all.filter((q) => q.split === "test");
    const table = Object.fromEntries(Object.entries(sets).map(([n, cs]) => {
      const at = (split: string, c: Cutoff) => summarise(run(cs, all.filter((q) => q.split === split), c));
      return [n, `${cs.length} chunks | dev k=5 ${r2(at("dev", { k: 5 }).recall)}, 150 words ${r2(at("dev", words).recall)} | test k=5 ${r2(at("test", { k: 5 }).recall)}, 150 words ${r2(at("test", words).recall)} | cut ${at("dev", words).cut}`];
    }));
    const pass = (n: keyof typeof sets) => run(sets[n], test, words).map((s) => s.complete === 1);
    const paired = Object.fromEntries((["sentences 60", "sections"] as const).map((n) => {
      const m = mcnemar(pass("semantic 60"), pass(n));
      return [`semantic 60 / ${n}`, { ...m, pValue: Number(m.pValue.toPrecision(2)) }];
    }));
    expect({ table, paired }).toMatchInlineSnapshot(`
      {
        "paired": {
          "semantic 60 / sections": {
            "aOnly": 2,
            "bOnly": 9,
            "pValue": 0.065,
          },
          "semantic 60 / sentences 60": {
            "aOnly": 3,
            "bOnly": 8,
            "pValue": 0.23,
          },
        },
        "table": {
          "sections": "608 chunks | dev k=5 0.82, 150 words 0.82 | test k=5 0.81, 150 words 0.81 | cut 0",
          "semantic 30": "944 chunks | dev k=5 0.73, 150 words 0.78 | test k=5 0.68, 150 words 0.71 | cut 0",
          "semantic 60": "624 chunks | dev k=5 0.82, 150 words 0.8 | test k=5 0.76, 150 words 0.76 | cut 0",
          "sentences 30": "589 chunks | dev k=5 0.78, 150 words 0.8 | test k=5 0.75, 150 words 0.75 | cut 0",
          "sentences 60": "321 chunks | dev k=5 0.86, 150 words 0.83 | test k=5 0.84, 150 words 0.79 | cut 0",
        },
      }
    `);
  });
});
