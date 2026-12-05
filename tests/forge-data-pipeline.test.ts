import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findPython } from "../scripts/content-verify.mjs";
import { epochsPerSource, jaccard, lshCandidateProb, lshThreshold, mixtureWeights, shingles } from "../lib/solvers/pretrain";

const python = findPython() as string;
const LAB = join(process.cwd(), "content/labs/forge-data-pipeline");

/** Runs Python with the Lab reference loaded; `script` reads JSON from stdin and prints JSON. */
function runReference(script: string, input: unknown): unknown {
  const prelude = `import json, sys\nimport numpy as np\nexec(open(${JSON.stringify(join(LAB, "reference/solution.py"))}).read())\n`;
  const r = spawnSync(python, ["-I", "-c", prelude + script], { input: JSON.stringify(input), encoding: "utf8", timeout: 120_000 });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

describe("forge-data-pipeline Lab agrees with the T3 solver (lib/solvers/pretrain.ts)", () => {
  it("shingles and Jaccard match the solver on normalised text", () => {
    const texts = ["the river carries silt", "the river carried silt", "abc", "", "a quiet field of wheat and barley"];
    const out = runReference(
      `ts = json.load(sys.stdin)
print(json.dumps([[sorted(shingles(a, 3)), jaccard(shingles(a, 3), shingles(b, 3))] for a in ts for b in ts]))`,
      texts,
    ) as [string[], number][];
    let n = 0;
    for (const a of texts)
      for (const b of texts) {
        const [sh, j] = out[n++];
        expect(sh).toEqual([...shingles(a, 3)].sort());
        expect(j).toBeCloseTo(jaccard(shingles(a, 3), shingles(b, 3)), 12);
      }
  });

  it("the Lab's MinHash LSH candidate rate follows the solver's S-curve", () => {
    // For each target similarity, many independent hash seeds on one fixed pair of sets; the share of seeds
    // under which the pair becomes an LSH candidate should match 1 - (1 - s^r)^b.
    const bands = 8, rows = 4, trials = 300;
    const rates = runReference(
      `c = json.load(sys.stdin)
out = []
for shared in c["shared"]:
    A = {f"s{i}" for i in range(60)}
    B = {f"s{i}" for i in range(60 - shared)} | {f"t{i}" for i in range(shared)}
    hits = 0
    for seed in range(c["trials"]):
        p = make_hash_params(c["bands"] * c["rows"], seed)
        hits += len(lsh_candidates([minhash_signature(A, p), minhash_signature(B, p)], c["bands"], c["rows"])) == 1
    out.append([jaccard(A, B), hits / c["trials"]])
print(json.dumps(out))`,
      { shared: [6, 15, 24, 36, 48], bands, rows, trials },
    ) as [number, number][];
    for (const [s, rate] of rates) expect(Math.abs(rate - lshCandidateProb(s, bands, rows))).toBeLessThan(0.1);
    expect(lshThreshold(16, 4)).toBeCloseTo(0.5, 12); // the value quoted in the lesson
  }, 120_000);

  it("mixture weights and epochs match the solver", () => {
    const sizes = [5e9, 1e9, 2e8, 3e7];
    const alphas = [0, 0.3, 0.7, 1];
    const out = runReference(
      `c = json.load(sys.stdin)
print(json.dumps([[mixture_weights(c["sizes"], a).tolist(), epochs_per_source(c["sizes"], mixture_weights(c["sizes"], a), 1e10).tolist()] for a in c["alphas"]]))`,
      { sizes, alphas },
    ) as [number[], number[]][];
    alphas.forEach((a, i) => {
      const w = mixtureWeights(sizes, a);
      out[i][0].forEach((v, j) => expect(v).toBeCloseTo(w[j], 12));
      const e = epochsPerSource(sizes, w, 1e10);
      out[i][1].forEach((v, j) => expect(v / e[j]).toBeCloseTo(1, 10));
    });
  });
});
