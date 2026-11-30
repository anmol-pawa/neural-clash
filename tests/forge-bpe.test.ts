import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { loreText } from "../lib/datasets/lore";
import { decode, encode, trainBpe } from "../lib/solvers/bpe";

const python = findPython() as string;
const LAB = join(process.cwd(), "content/labs/forge-bpe");

/** Runs Python with the Lab reference loaded; `script` reads JSON from stdin and prints JSON. */
function runReference(script: string, input: unknown): unknown {
  const prelude = `import json, sys\nexec(open(${JSON.stringify(join(LAB, "reference/solution.py"))}).read())\n`;
  const r = spawnSync(python, ["-I", "-c", prelude + script], { input: JSON.stringify(input), encoding: "utf8", timeout: 120_000 });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

describe("forge-bpe Lab agrees with the TS solver (lib/solvers/bpe.ts)", () => {
  it("trains identical merges on the full Lore training split and encodes validation identically", () => {
    const train = loreText("train");
    const val = loreText("val");
    const got = runReference(
      `d = json.load(sys.stdin)\nv, m = train_bpe(d["train"], 200)\nprint(json.dumps({"vocab": v, "merges": m, "ids": encode(v, m, d["val"])}))`,
      { train, val },
    ) as { vocab: string[]; merges: [number, number][]; ids: number[] };
    const model = trainBpe(train, { numMerges: 200 });
    expect(model.merges.length).toBe(200);
    expect(got.vocab).toEqual(model.vocab);
    expect(got.merges).toEqual(model.merges);
    expect(got.ids).toEqual(encode(model, val));
    expect(decode(model, got.ids)).toBe(val);
  }, 120_000);

  it("the Lore excerpt embedded in the hidden tests is an exact prefix of the training split", () => {
    const r = spawnSync(python, ["-I", "-c", `import json\nns = {}\nexec(open(${JSON.stringify(join(LAB, "tests_hidden.py"))}).read().split("def _oracle")[0], ns)\nprint(json.dumps(ns["LORE"]))`], { encoding: "utf8" });
    expect(r.status).toBe(0);
    const excerpt = JSON.parse(r.stdout) as string;
    expect(excerpt.length).toBeGreaterThan(2000);
    expect(loreText("train").startsWith(excerpt)).toBe(true);
  });
});
