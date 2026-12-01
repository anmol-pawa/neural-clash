import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { loreText, ngramScore } from "../lib/datasets/lore";

const python = findPython() as string;
const LAB = join(process.cwd(), "content/labs/forge-tiny-lm");

/** Loads the hidden tests' corpus excerpt (everything before the first helper) and the reference, runs `script`, parses JSON. */
function runWithReference(script: string): unknown {
  const prelude = [
    "import json, sys",
    `exec(open(${JSON.stringify(join(LAB, "reference/solution.py"))}).read())`,
    `exec(open(${JSON.stringify(join(LAB, "tests_hidden.py"))}).read().split("def _oracle_windows")[0].split("from nc_test")[1].split("\\n", 1)[1])`,
  ].join("\n");
  const r = spawnSync(python, ["-I", "-c", `${prelude}\n${script}`], { encoding: "utf8", timeout: 120_000 });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout.trim().split("\n").pop()!);
}

describe("forge-tiny-lm Lab", () => {
  const excerpt = runWithReference(`print(json.dumps({"train": LORE_TRAIN, "val": LORE_VAL}))`) as { train: string; val: string };

  it("the embedded Lore excerpts are exact prefixes of the training and validation splits", () => {
    expect(excerpt.train.split("\n").filter(Boolean)).toHaveLength(60);
    expect(excerpt.val.split("\n").filter(Boolean)).toHaveLength(12);
    expect(loreText("train").startsWith(excerpt.train)).toBe(true);
    expect(loreText("val").startsWith(excerpt.val)).toBe(true);
  });

  it("backs the lesson's claims: 10,986 parameters, beats every k=0.1 n-gram, loses to a 5-gram tuned to k=0.01", () => {
    const got = runWithReference(
      [
        "m = TinyLM(30, 8, 10, 96, seed=0)",
        "train(m, encode(LORE_TRAIN), 1000, batch_size=64, lr=1e-2, seed=1)",
        `print(json.dumps({"params": int(sum(v.size for v in m.params.values())), "ppl": perplexity(m, encode(LORE_VAL))}))`,
      ].join("\n"),
    ) as { params: number; ppl: number };
    expect(got.params).toBe(10_986);
    // The baselines come from the TS implementation (lib/datasets/lore.ts), independent of the Python test's recount.
    const baselines = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => ngramScore(excerpt.train, excerpt.val, n).perplexity);
    expect(got.ppl).toBeLessThan(Math.min(...baselines));
    expect(ngramScore(excerpt.train, excerpt.val, 5, 0.01).perplexity).toBeLessThan(got.ppl);
  }, 120_000);
});
