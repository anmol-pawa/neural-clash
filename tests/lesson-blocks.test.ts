import { describe, expect, it } from "vitest";
import { LABS } from "../lib/labs/catalog";
import { lessonBlocks } from "../lib/labs/lessonBlocks";

describe("lessonBlocks", () => {
  it("parses headings, wrapped paragraphs, both list kinds and tables", () => {
    expect(lessonBlocks("# T\n\n## H\nOne\ntwo:\n- a\n  more\n- b\n\n1. x\n2. y\n\n| A | B |\n| --- | :-: |\n| 1 | - |\n")).toEqual([
      { kind: "heading", text: "H" },
      { kind: "paragraph", text: "One two:" },
      { kind: "bullets", items: ["a more", "b"] },
      { kind: "steps", items: ["x", "y"] },
      { kind: "table", head: ["A", "B"], rows: [["1", "-"]] },
    ]);
  });

  it("keeps every word of every Lab lesson, and every table row has the header's width", () => {
    const words = (s: string) => s.match(/[\p{L}\p{N}]+/gu) ?? [];
    for (const lab of LABS) {
      const blocks = lessonBlocks(lab.lesson);
      const text = blocks.flatMap((b) => ("text" in b ? [b.text] : "items" in b ? b.items : [...b.head, ...b.rows.flat()])).join("\n");
      const source = lab.lesson.replace(/^# .*\n/, "").replace(/^\d+\. /gm, "");
      expect(words(text), lab.id).toEqual(words(source));
      for (const b of blocks) if (b.kind === "table") for (const r of b.rows) expect(r.length, lab.id).toBe(b.head.length);
    }
  });
});
