/** The small markdown subset that Lab lessons use, parsed into blocks. Pure logic, no DOM. */
export type LessonBlock =
  | { kind: "heading" | "paragraph"; text: string }
  | { kind: "bullets" | "steps"; items: string[] }
  | { kind: "table"; head: string[]; rows: string[][] };

const cells = (line: string): string[] => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

/** Drops the `# title` line. A list or table may follow a line of text directly; an indented or plain line continues its item. */
export function lessonBlocks(markdown: string): LessonBlock[] {
  const out: LessonBlock[] = [];
  let open: LessonBlock | null = null;
  const start = (b: LessonBlock) => out.push((open = b));
  for (const line of markdown.replace(/^# .*\n/, "").split("\n")) {
    const last = open as LessonBlock | null;
    const bullet = /^- (.*)/.exec(line);
    const step = /^\d+\. (.*)/.exec(line);
    if (!line.trim()) open = null;
    else if (line.startsWith("## ")) {
      start({ kind: "heading", text: line.slice(3) });
      open = null;
    } else if (line.startsWith("|")) {
      if (last?.kind !== "table") start({ kind: "table", head: cells(line), rows: [] });
      else if (!/^[|\s:-]+$/.test(line)) last.rows.push(cells(line));
    } else if (bullet || step) {
      const kind = bullet ? "bullets" : "steps";
      const item = (bullet ?? step)![1];
      if (last?.kind === kind) last.items.push(item);
      else start({ kind, items: [item] });
    } else if (last?.kind === "bullets" || last?.kind === "steps") last.items[last.items.length - 1] += ` ${line.trim()}`;
    else if (last?.kind === "paragraph") last.text += ` ${line.trim()}`;
    else start({ kind: "paragraph", text: line.trim() });
  }
  return out;
}
