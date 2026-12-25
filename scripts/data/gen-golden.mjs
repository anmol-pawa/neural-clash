// Generates the golden set of the Lumen Labs Handbook (GDD §5.5, CUR A2): original questions whose labels are fact ids, so
// answers and relevant sections are computed from the handbook's answer key and never typed.
//   in:  scripts/data/golden/questions.txt, content/datasets/handbook-labels.json
//   out: content/datasets/handbook-golden.json      (`--check` fails if it is stale; used by tests/golden.test.ts)
//
// Source lines, by section:
//   paired        fact | direct question | the same question in other words     (one "direct" and one "paraphrased")
//   exact         fact | question | the code or name it contains
//   family        fact | question
//   outdated      fact | question [| date the question asks about; without it, the rule in force]
//   conflict      fact | question
//   multihop      fact > fact | question   the first fact only leads to the second, which is the answer
//                 fact + fact | question   both values are needed
//   unanswerable  the document that looks relevant | question | pattern that no document may contain
//   tool          tool | question [| count or list <fact pattern> = <value>]   questions a search index cannot answer
//
// Paired wording: a direct and a paraphrased question share a fact, so a gap between the two types is caused by wording
// alone. A paraphrase keeps at least one content word of the section that answers it, as real users do: with none at all, word
// search and LSA both found nothing, so the questions could not tell a good retriever from a bad one. The dev/test split keeps questions that share a fact together and balances the types.
import { readFileSync, writeFileSync } from "node:fs";

const OUT = new URL("../../content/datasets/handbook-golden.json", import.meta.url);
const { facts } = JSON.parse(readFileSync(new URL("../../content/datasets/handbook-labels.json", import.meta.url), "utf8"));
const DOCS = new Map(JSON.parse(readFileSync(new URL("../../content/datasets/handbook.json", import.meta.url), "utf8")).docs.map((d) => [d.id, d]));
const DEV_SHARE = 0.4;
const TOOLS = ["live", "action", "aggregate", "compute"];

const fail = (msg) => { throw new Error(`golden: ${msg}`); };
const fact = (id) => facts[id] ?? fail(`unknown fact "${id}"`);

/** The value in force on a date, from the version of the document that applied then. */
function valueOn(id, date) {
  const hits = fact(id).outdated.filter((o) => {
    const d = DOCS.get(o.doc);
    return d.effective <= date && date < DOCS.get(d.supersededBy).effective;
  });
  if (hits.length !== 1) fail(`${id}: ${hits.length} superseded statements were in force on ${date}`);
  return hits[0].value;
}

function aggregate(spec) {
  const m = /^(count|list) ([a-z]+)\.\*\.([a-z]+) = (.+)$/.exec(spec) ?? fail(`bad aggregate "${spec}"`);
  const [, how, head, tail, value] = m;
  const members = Object.keys(facts).filter((k) => k.startsWith(`${head}.`) && k.endsWith(`.${tail}`));
  const hits = members.filter((k) => facts[k].value === value).map((k) => k.slice(head.length + 1, -tail.length - 1));
  if (hits.length < 2 || hits.length === members.length) fail(`"${spec}" matches ${hits.length} of ${members.length}`);
  return how === "count" ? [String(hits.length)] : hits;
}

function parse(text) {
  const byType = new Map();
  const add = (type, question, rest) => {
    if (!byType.has(type)) byType.set(type, []);
    byType.get(type).push({ type, question, ...rest });
  };
  const one = (id) => ({ facts: [id], answer: [fact(id).value] });
  let section = "";
  for (const line of text.split("\n")) {
    if (!line.trim() || line.startsWith("#")) continue;
    if (line.startsWith("== ")) { section = line.slice(3).trim(); continue; }
    // Only " | " separates fields, so a pattern may contain a bare "|".
    const [key, question, extra] = line.split(" | ").map((s) => s.trim());
    if (!question) fail(`bad line: ${line}`);
    if (section === "paired") {
      add("direct", question, one(key));
      add("paraphrased", extra ?? fail(`${key}: no paraphrase`), one(key));
    } else if (section === "exact") add("exact", question, { ...one(key), code: extra ?? fail(`${key}: no code`) });
    else if (section === "family" || section === "conflict") add(section, question, one(key));
    else if (section === "outdated") add(section, question, extra ? { facts: [key], answer: [valueOn(key, extra)], asOf: extra } : one(key));
    else if (section === "multihop") {
      const chain = key.includes(" > ");
      const ids = key.split(chain ? " > " : " + ");
      if (ids.length < 2) fail(`multihop needs two facts: ${line}`);
      add(section, question, { facts: ids, answer: (chain ? ids.slice(-1) : ids).map((id) => fact(id).value), hop: chain ? "chain" : "compare" });
    } else if (section === "unanswerable") {
      if (!DOCS.has(key)) fail(`unknown document "${key}"`);
      add(section, question, { facts: [], answer: [], near: key, absent: extra ?? fail(`${key}: no pattern`) });
    } else if (section === "tool") {
      if (!TOOLS.includes(key)) fail(`unknown tool "${key}"`);
      add(section, question, { facts: [], answer: extra ? aggregate(extra) : [], tool: key });
    } else fail(`unknown section "${section}"`);
  }
  return [...byType.values()].flatMap((qs) => qs.map((q, i) => ({ id: `${q.type}-${String(i + 1).padStart(2, "0")}`, ...q })));
}

/** FNV-1a: a fixed order that has nothing to do with the order in the source file. */
const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

/** Groups of questions linked by shared facts go to one side whole, largest first, wherever the types lack most. */
function split(questions) {
  const root = new Map();
  const find = (x) => { while (root.has(x) && root.get(x) !== x) x = root.get(x); return x; };
  for (const q of questions) for (const f of q.facts) root.set(find(f), find(q.facts[0]));
  const groups = new Map();
  for (const q of questions) {
    const k = q.facts.length ? find(q.facts[0]) : q.id;
    groups.set(k, [...(groups.get(k) ?? []), q]);
  }
  const total = {}, dev = {};
  for (const q of questions) { total[q.type] = (total[q.type] ?? 0) + 1; dev[q.type] = 0; }
  const side = new Map();
  for (const [, qs] of [...groups].sort(([a, x], [b, y]) => y.length - x.length || hash(a) - hash(b))) {
    // Squared error of the dev share, with and without this group.
    const cost = (extra) => Object.keys(total).reduce((s, t) => s + (dev[t] + (extra ? qs.filter((q) => q.type === t).length : 0) - DEV_SHARE * total[t]) ** 2, 0);
    const toDev = cost(true) < cost(false);
    for (const q of qs) { side.set(q.id, toDev ? "dev" : "test"); if (toDev) dev[q.type]++; }
  }
  return questions.map(({ id, type, ...rest }) => ({ id, type, split: side.get(id), ...rest }));
}

const questions = split(parse(readFileSync(new URL("./golden/questions.txt", import.meta.url), "utf8")));
const text = `${JSON.stringify({
  name: "Lumen Labs golden set", version: 1,
  process: "Original questions about the fictional Lumen Labs Handbook, labelled by fact id (scripts/data/gen-golden.mjs). Answers are read from the handbook's answer key.",
  questions,
}, null, 1)}\n`;
if (process.argv.includes("--check")) {
  let have = "";
  try { have = readFileSync(OUT, "utf8"); } catch { /* missing counts as stale */ }
  if (have !== text) {
    console.error(`${OUT.pathname} is stale: run node scripts/data/gen-golden.mjs`);
    process.exit(1);
  }
} else {
  writeFileSync(OUT, text);
  const n = {};
  for (const q of questions) (n[q.type] ??= { dev: 0, test: 0 })[q.split]++;
  console.table(n);
  console.log(`${questions.length} questions`);
}
