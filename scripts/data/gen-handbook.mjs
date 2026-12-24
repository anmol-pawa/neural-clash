// Generates the Lumen Labs Handbook: the original, fictional company knowledge base the Retrieval Reef searches (GDD §5.5,
// CUR A2, ARCH §5 datasets). Sources: scripts/data/handbook/*.md (hand-written) and families.mjs (documents that share a
// skeleton on purpose). Outputs:
//   content/datasets/handbook.json         what a retrieval pipeline may read: documents and their metadata
//   content/datasets/handbook-labels.json  the answer key: where each fact is stated, and which statements are wrong
// `--check` fails if either committed file is stale (used by tests/handbook.test.ts).
//
// Source markup:
//   === id | title | team | effective date | version [| effective date of the previous version]
//   [[fact.id:value]]       a fact, stated here
//   [[fact.id:new|old]]     a fact that changed: the previous version of this document says "old"
//   [[!fact.id:value]]      a planted conflict: a current document that states something other than the authoritative value
// Labels are computed from this markup, never typed. The generator rejects a fact with two current values, so the only
// contradictions between marked facts are the planted ones.
//
// Planted difficulties: superseded versions kept beside current ones (only the metadata says so, as the text does not),
// stale or unapproved claims in current FAQs and notes (one of them newer than the policy it contradicts, so "newest wins"
// fails), and three families of near-duplicates.
import { readFileSync, writeFileSync } from "node:fs";
import { familySource } from "./handbook/families.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const OUT = new URL("../../content/datasets/handbook.json", import.meta.url);
const OUT_LABELS = new URL("../../content/datasets/handbook-labels.json", import.meta.url);
const KINDS = {
  pol: "policy", faq: "faq", help: "faq", eng: "guide", note: "note", prod: "spec", plan: "plans", rb: "runbook",
  svc: "service", office: "office",
};
const FAMILIES = ["service", "plans", "office"];
const FACT = /\[\[(!?)([a-z0-9.-]+):([^|\]]+)(?:\|([^\]]+))?\]\]/g;
const DATE = /^20\d\d-\d\d-\d\d$/;

const fail = (msg) => { throw new Error(`handbook: ${msg}`); };

/** Strip the markup, choosing the current or the previous value of each fact, and record where each value lands. */
function render(source, previous) {
  const spans = [];
  let text = "", last = 0;
  for (const m of source.matchAll(FACT)) {
    text += source.slice(last, m.index);
    const value = previous && m[4] !== undefined ? m[4] : m[3];
    spans.push({ fact: m[2], conflict: m[1] === "!", value, start: text.length, end: text.length + value.length });
    text += value;
    last = m.index + m[0].length;
  }
  text += source.slice(last);
  if (/\[\[|\]\]/.test(text)) fail(`unparsed markup near: ${text.slice(Math.max(0, text.search(/\[\[|\]\]/) - 40)).slice(0, 90)}`);
  return { text, spans };
}

function sectionAt(body, offset) {
  const heads = [...body.slice(0, offset).matchAll(/^## (.+)$/gm)];
  return heads.length ? heads[heads.length - 1][1] : "";
}

export function buildHandbook() {
  const source = ["policies", "faqs", "guides", "products", "runbooks"].map((f) => read(`./handbook/${f}.md`)).join("") + familySource();
  const docs = [], statements = [];
  for (const block of source.split(/^=== /m).slice(1)) {
    const nl = block.indexOf("\n");
    const [id, title, team, effective, ver, oldEffective] = block.slice(0, nl).split("|").map((s) => s.trim());
    const raw = block.slice(nl + 1).trim();
    const kind = KINDS[id.split("-")[0]] ?? fail(`${id}: unknown kind`);
    const version = Number(ver);
    if (!DATE.test(effective) || !(version >= 1)) fail(`${id}: bad header`);
    const changed = [...raw.matchAll(FACT)].some((m) => m[4] !== undefined);
    if (changed !== (oldEffective !== undefined)) fail(`${id}: changed facts and a previous version must come together`);
    if (oldEffective && (!DATE.test(oldEffective) || oldEffective >= effective || version < 2)) fail(`${id}: bad previous version`);

    const add = (docId, v, date, status) => {
      const head = `# ${title}\n\nVersion ${v}, effective ${date}. Owner: ${team} team.\n\n`;
      const { text, spans } = render(raw.replace(/\n(?=## )/g, "\n\n").replace(/^(## .+)\n/gm, "$1\n\n").replace(/^(\|.*)\n(?=[^|\n])/gm, "$1\n\n"), status === "superseded");
      const body = `${head}${text}\n`;
      const headings = [...body.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
      if (headings.length < 3 || new Set(headings).size !== headings.length) fail(`${docId}: needs 3+ distinct sections`);
      if (docs.some((d) => d.id === docId)) fail(`${docId}: duplicate id`);
      docs.push({
        id: docId, title, kind, team, version: v, effective: date, status,
        ...(status === "superseded" ? { supersededBy: id } : {}), body,
      });
      for (const s of spans) {
        const start = s.start + head.length;
        statements.push({ ...s, doc: docId, status, section: sectionAt(body, start), start, end: s.end + head.length });
      }
    };
    add(id, version, effective, "current");
    if (oldEffective) add(`${id}-v${version - 1}`, version - 1, oldEffective, "superseded");
  }

  const facts = {};
  const place = ({ doc, section, start, end, value }, withValue) => ({ doc, section, start, end, ...(withValue ? { value } : {}) });
  for (const s of statements) {
    if (s.status !== "current" || s.conflict) continue;
    const f = (facts[s.fact] ??= { value: s.value, stated: [], outdated: [], conflicting: [] });
    if (f.value !== s.value) fail(`${s.fact}: "${f.value}" and "${s.value}" are both current (${s.doc})`);
    f.stated.push(place(s));
  }
  for (const s of statements) {
    const f = facts[s.fact] ?? fail(`${s.fact}: no authoritative statement`);
    if (s.conflict && s.value === f.value) fail(`${s.fact}: the planted conflict in ${s.doc} agrees with the policy`);
    if (s.status === "superseded") f.outdated.push(place(s, true));
    else if (s.conflict) f.conflicting.push(place(s, true));
  }
  const families = Object.fromEntries(FAMILIES.map((k) => [k, docs.filter((d) => d.kind === k && d.status === "current").map((d) => d.id)]));

  return {
    handbook: {
      name: "Lumen Labs Handbook", version: 1, fictional: true,
      process: "Original text for a fictional company, written for this game (scripts/data/gen-handbook.mjs). Superseded versions, stale claims and near-duplicate families are planted on purpose. Names, prices (in credits) and figures are invented.",
      docs,
    },
    labels: { version: 1, facts, families },
  };
}

const { handbook, labels } = buildHandbook();
const outputs = [[OUT, handbook], [OUT_LABELS, labels]].map(([url, data]) => [url, `${JSON.stringify(data, null, 1)}\n`]);
if (process.argv.includes("--check")) {
  for (const [url, text] of outputs) {
    let have = "";
    try { have = readFileSync(url, "utf8"); } catch { /* missing counts as stale */ }
    if (have !== text) {
      console.error(`${url.pathname} is stale: run node scripts/data/gen-handbook.mjs`);
      process.exit(1);
    }
  }
} else {
  for (const [url, text] of outputs) writeFileSync(url, text);
  const F = Object.values(labels.facts);
  console.log(`${handbook.docs.length} docs (${handbook.docs.filter((d) => d.status === "superseded").length} superseded), ${F.length} facts, ` +
    `${F.filter((f) => f.outdated.some((o) => o.value !== f.value)).length} changed, ${F.filter((f) => f.conflicting.length).length} in conflict`);
}
