import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { attemptsForTarget, retryStats, stripFence, validateSchema, validateWithRetries, type JsonSchema } from "../lib/solvers/prompting";

const python = findPython() as string;
const LAB = join(process.cwd(), "content/labs/forge-structured-output");

/** Runs Python with the Lab reference loaded; `script` reads JSON from stdin and prints JSON. */
function runReference(script: string, input: unknown): unknown {
  const prelude = `import json, sys\nexec(open(${JSON.stringify(join(LAB, "reference/solution.py"))}).read())\n`;
  const r = spawnSync(python, ["-I", "-c", prelude + script], { input: JSON.stringify(input), encoding: "utf8", timeout: 120_000 });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

const ORDER: JsonSchema = {
  type: "object",
  properties: {
    id: { type: "string", minLength: 3, maxLength: 8 },
    total: { type: "number", minimum: 0, maximum: 1000 },
    gift: { type: "boolean" },
    note: { type: "null" },
    tier: { type: "string", enum: ["std", "pro"] },
    items: {
      type: "array",
      minItems: 1,
      maxItems: 3,
      items: {
        type: "object",
        properties: { sku: { type: "string" }, qty: { type: "integer", minimum: 1 } },
        required: ["sku", "qty"],
        additionalProperties: false,
      },
    },
  },
  required: ["id", "items"],
  additionalProperties: false,
};

/** Deterministic mutations of a valid order (LCG), so both sides see identical values. Keys are never numeric, so
 * JavaScript's integer-key ordering cannot reorder them. */
function orders(count: number, seed: number): unknown[] {
  let s = seed;
  const r = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const pick = <T,>(xs: T[]): T => xs[Math.floor(r() * xs.length)];
  const junk = [null, true, false, 0, 2, 2.5, -3, "", "ab", "abcdefghij", "pro", [], [1], {}, { sku: "A" }];
  return Array.from({ length: count }, () => {
    const o: Record<string, unknown> = { id: "ord1", total: 12.5, items: [{ sku: "A", qty: 1 }] };
    const n = 1 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const key = pick(["id", "total", "gift", "note", "tier", "items", "extra", "itemsDeep", "dropId", "dropItems"]);
      if (key === "dropId") delete o.id;
      else if (key === "dropItems") delete o.items;
      else if (key === "itemsDeep") o.items = Array.from({ length: Math.floor(r() * 5) }, () => pick([{ sku: "B", qty: pick([0, 1, 2.5, "2", true]) }, { qty: 3 }, { sku: 9, qty: 1, colour: "red" }, pick(junk)]));
      else o[key] = pick(junk);
    }
    return o;
  });
}

describe("forge-structured-output Lab agrees with the A1 solver (lib/solvers/prompting.ts)", () => {
  const values = [...orders(300, 24), ...[null, true, 1, 1.5, "x", [], {}]];
  const replies = [
    '{"id": "ord9", "items": [{"sku": "A", "qty": 2}]}',
    '```json\n{"id": "ord9", "items": []}\n```',
    "Sure! here you go",
    '{"id": "ord9", "items": [{"sku": "A", "qty": 2}],}',
    '{"id": 7}',
    '  {"id": "abc", "items": [{"sku": "Z", "qty": 1}], "tier": "pro"}  ',
  ];
  const scripts = [[2, 4, 0], [1, 5], [3, 3, 3, 3], [0], [4, 2, 1, 5, 0], [2, 2]].map((idx) => idx.map((i) => replies[i]));
  const grid = [0.01, 0.2, 0.5, 0.75, 0.9, 0.999];
  const out = runReference(
    `inp = json.load(sys.stdin)
res = {"val": [validate(v, inp["schema"]) for v in inp["values"]], "strip": [strip_fence(r) for r in inp["replies"]], "loops": []}
for script in inp["scripts"]:
    for k in range(1, len(script) + 1):
        o = generate_structured(ScriptedModel(script), "p", inp["schema"], k)
        res["loops"].append([o["ok"], o["value"], [a[1] for a in o["attempts"]], [a[2] if a[1] != "parse" else [] for a in o["attempts"]]])
res["stats"] = [[list(retry_stats(p, k)) for k in range(1, 9)] for p in inp["grid"]]
res["target"] = [[attempts_for_target(p, t) for t in (0.5, 0.9, 0.99, 0.999)] for p in inp["grid"]]
print(json.dumps(res))`,
    { schema: ORDER, values, replies, scripts, grid },
  ) as { val: string[][]; strip: string[]; loops: [boolean, unknown, (string | null)[], string[][]][]; stats: number[][][]; target: number[][] };

  it("validate returns the same errors, in the same order, as validateSchema", () => {
    let invalid = 0;
    values.forEach((v, i) => {
      const want = validateSchema(v, ORDER);
      expect(out.val[i]).toEqual(want);
      if (want.length) invalid++;
    });
    expect(invalid).toBeGreaterThan(200);
  });

  it("strip_fence matches stripFence", () => {
    replies.forEach((r, i) => expect(out.strip[i]).toEqual(stripFence(r)));
  });

  it("the retry loop reaches the same outcome as validateWithRetries", () => {
    let n = 0;
    for (const script of scripts) {
      for (let k = 1; k <= script.length; k++) {
        const [ok, value, failures, errors] = out.loops[n++];
        const want = validateWithRetries(script, ORDER, k);
        expect(ok).toBe(want.ok);
        if (want.ok) expect(value).toEqual(want.value);
        expect(failures).toEqual(want.attempts.map((a) => a.failure ?? null));
        expect(errors).toEqual(want.attempts.map((a) => (a.failure === "parse" ? [] : a.errors)));
      }
    }
  });

  it("retry maths match retryStats and attemptsForTarget", () => {
    grid.forEach((p, i) => {
      out.stats[i].forEach(([s, c], j) => {
        const want = retryStats(p, j + 1);
        expect(s).toBeCloseTo(want.successProb, 12);
        expect(c).toBeCloseTo(want.expectedAttempts, 12);
      });
      expect(out.target[i]).toEqual([0.5, 0.9, 0.99, 0.999].map((t) => attemptsForTarget(p, t)));
    });
  });
});
