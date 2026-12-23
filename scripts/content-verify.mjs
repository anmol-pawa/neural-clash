// Native verification of every content package (ARCH §4): python3 + numpy for Lab modules, g++ for problems.
// Usage: node scripts/content-verify.mjs [contentDir]   (exit code 1 on any failure)
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const NC_TEST_DIR = join(ROOT, "lib", "py");
const COMPILE_FLAGS = ["-std=c++17", "-O2", "-Wall", "-Wextra"];
const RUN_PYTHON = `
import json, sys
sys.path.insert(0, sys.argv[1])
import nc_test
ns = {"__name__": "__main__"}
for path in sys.argv[2:]:
    exec(compile(open(path).read(), path, "exec"), ns)
print(json.dumps(nc_test.run_tests(ns)))
`;

/** First python3 that can import numpy ($PYTHON wins; some images ship numpy only for /usr/bin/python3). */
export function findPython() {
  for (const bin of [process.env.PYTHON, "python3", "/usr/bin/python3"].filter(Boolean)) {
    if (spawnSync(bin, ["-c", "import numpy"], { encoding: "utf8" }).status === 0) return bin;
  }
  throw new Error("no python3 with numpy found: pip install --break-system-packages -r requirements-dev.txt");
}

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const listFiles = (dir, ext) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(ext)).sort() : []);

/** Runs `solution` then `tests` in one namespace; returns the nc_test result list. */
export function runPythonTests(python, solutionPath, testsPath) {
  const r = spawnSync(python, ["-I", "-c", RUN_PYTHON, NC_TEST_DIR, solutionPath, testsPath], { encoding: "utf8", timeout: 60_000 });
  if (r.status !== 0) return [{ name: "<harness>", ok: false, message: (r.stderr || r.error?.message || "python failed").trim().split("\n").pop() }];
  return JSON.parse(r.stdout.trim().split("\n").pop());
}

function need(errors, cond, msg) {
  if (!cond) errors.push(msg);
  return cond;
}

export function verifyLab(python, dir) {
  const errors = [];
  const meta = readJson(join(dir, "meta.json"));
  const id = meta.id ?? dir;
  for (const f of ["lesson.md", "spec.py", "reference/solution.py", "tests_visible.py", "tests_hidden.py"]) need(errors, existsSync(join(dir, f)), `${id}: missing ${f}`);
  need(errors, typeof meta.title === "string" && meta.language === "python", `${id}: meta needs title and language "python"`);
  const wrongs = listFiles(join(dir, "wrong"), ".py");
  need(errors, wrongs.length >= 2, `${id}: needs at least two wrong/*.py (has ${wrongs.length})`);
  for (const w of wrongs) need(errors, meta.wrong?.[w], `${id}: wrong/${w} is not documented in meta.wrong`);
  for (const w of Object.keys(meta.wrong ?? {})) need(errors, wrongs.includes(w), `${id}: meta.wrong lists ${w} but the file is missing`);
  if (errors.length) return errors;

  const ref = join(dir, "reference", "solution.py");
  for (const suite of ["tests_visible.py", "tests_hidden.py"]) {
    const results = runPythonTests(python, ref, join(dir, suite));
    need(errors, results.length > 0, `${id}: ${suite} has no tests`);
    for (const t of results.filter((t) => !t.ok)) errors.push(`${id}: reference fails ${suite}::${t.name}: ${t.message}`);
  }
  // The starter must not already pass: it would give the level away.
  const starter = runPythonTests(python, join(dir, "spec.py"), join(dir, "tests_hidden.py"));
  need(errors, starter.every((t) => !t.ok), `${id}: the unmodified spec.py passes some hidden tests`);
  for (const w of wrongs) {
    const results = runPythonTests(python, join(dir, "wrong", w), join(dir, "tests_hidden.py"));
    need(errors, results.some((t) => !t.ok), `${id}: wrong/${w} passes every hidden test (the tests are too weak)`);
  }
  return errors;
}

function sh(cmd, args, opts = {}) {
  return spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 64 << 20, ...opts });
}

function compile(src, out, errors, label) {
  const r = sh("g++", [...COMPILE_FLAGS, src, "-o", out]);
  if (r.status !== 0) errors.push(`${label}: does not compile:\n${r.stderr.split("\n").slice(0, 6).join("\n")}`);
  return r.status === 0;
}

/** Run a binary; returns { out } or { tle: true } or { crash: message }. */
function runBinary(bin, input, limitMs) {
  const r = sh(bin, [], { input, timeout: limitMs });
  if (r.error?.code === "ETIMEDOUT") return { tle: true };
  if (r.status !== 0) return { crash: `exit ${r.status}${r.signal ? ` (${r.signal})` : ""}` };
  return { out: r.stdout };
}

const norm = (s, mode) => (mode === "tokens" ? s.split(/\s+/).filter(Boolean).join(" ") : s.replace(/\s+$/, "").split("\n").map((l) => l.replace(/\s+$/, "")).join("\n"));

const PY_SOLVE = "import sys, runpy; sys.stdout.write(runpy.run_path(sys.argv[1])['solve'](sys.stdin.read()))";
const PY_LIMIT_MS = 3000;

/** Runs a Python Dojo variant (`solve(text) -> str`) on one input; same result shape as runBinary. */
function runPySolve(python, file, input, limitMs) {
  const r = sh(python, ["-I", "-c", PY_SOLVE, file], { input, timeout: limitMs });
  if (r.error?.code === "ETIMEDOUT") return { tle: true };
  if (r.status !== 0) return { crash: (r.stderr || "").trim().split("\n").pop() || `exit ${r.status}` };
  return { out: r.stdout };
}

export function verifyProblem(python, dir) {
  const errors = [];
  const meta = readJson(join(dir, "meta.json"));
  const id = meta.id ?? dir;
  for (const f of ["statement.md", "editorial.md", "solution.cpp", "brute.cpp", "gen.py"]) need(errors, existsSync(join(dir, f)), `${id}: missing ${f}`);
  need(errors, meta.hints?.length === 3, `${id}: needs a 3-rung hint ladder`);
  need(errors, meta.complexity?.time && meta.complexity?.space, `${id}: needs complexity.time and complexity.space`);
  need(errors, ["lines", "tokens"].includes(meta.compare), `${id}: compare must be "lines" or "tokens"`);
  for (const g of ["sample", "edge", "random", "perf"]) need(errors, meta.groups?.[g]?.length > 0, `${id}: group "${g}" has no seeds`);
  const wrongs = listFiles(join(dir, "wrong"), ".cpp");
  need(errors, wrongs.length >= 2, `${id}: needs at least two wrong/*.cpp`);
  need(errors, !(meta.difficulty === "M" || meta.difficulty === "H") || Object.values(meta.wrongExpect ?? {}).includes("TLE"), `${id}: mediums and hards need a wrong solution that must TLE`);
  for (const w of wrongs) need(errors, meta.wrongExpect?.[w], `${id}: wrong/${w} has no wrongExpect entry`);
  const pyMeta = meta.python;
  if (pyMeta) {
    for (const f of ["solution.py", "starter.py"]) need(errors, existsSync(join(dir, f)), `${id}: python variant is missing ${f}`);
    const pyWrongs = listFiles(join(dir, "wrong_py"), ".py");
    need(errors, pyWrongs.length >= 1, `${id}: python variant needs at least one wrong_py/*.py`);
    for (const w of pyWrongs) need(errors, pyMeta.wrong?.[w], `${id}: wrong_py/${w} has no python.wrong entry`);
    for (const w of Object.keys(pyMeta.wrong ?? {})) need(errors, pyWrongs.includes(w), `${id}: python.wrong lists ${w} but the file is missing`);
  }
  if (errors.length) return errors;

  const tmp = mkdtempSync(join(tmpdir(), "nc-verify-"));
  try {
    const ok = [
      compile(join(dir, "solution.cpp"), join(tmp, "ref"), errors, `${id}/solution.cpp`),
      compile(join(dir, "brute.cpp"), join(tmp, "brute"), errors, `${id}/brute.cpp`),
    ];
    const wrongBins = wrongs.map((w) => (compile(join(dir, "wrong", w), join(tmp, w), errors, `${id}/wrong/${w}`) ? w : null));
    if (!ok.every(Boolean)) return errors;

    const limit = meta.timeLimitMs ?? 1000;
    const verdicts = Object.fromEntries(wrongs.map((w) => [w, new Set()]));
    const pyWrongs = pyMeta ? Object.keys(pyMeta.wrong ?? {}) : [];
    const pyVerdicts = Object.fromEntries(pyWrongs.map((w) => [w, new Set()]));
    for (const [group, seeds] of Object.entries(meta.groups)) {
      for (const seed of seeds) {
        const gen = sh(python, ["-I", join(dir, "gen.py"), group, String(seed)]);
        if (gen.status !== 0) {
          errors.push(`${id}: generator failed for ${group}/${seed}: ${gen.stderr.trim()}`);
          continue;
        }
        const input = gen.stdout;
        const label = `${id}: ${group}/${seed}`;
        const expected = runBinary(join(tmp, "ref"), input, limit);
        if (!expected.out) {
          errors.push(`${label}: reference ${expected.tle ? "exceeded the time limit" : (expected.crash ?? "produced no output")}`);
          continue;
        }
        if (group !== "perf") {
          const brute = runBinary(join(tmp, "brute"), input, 20_000);
          if (norm(brute.out ?? "", meta.compare) !== norm(expected.out, meta.compare)) errors.push(`${label}: reference and brute force disagree`);
        }
        if (pyMeta) {
          const pyLimit = pyMeta.timeLimitMs ?? PY_LIMIT_MS;
          const got = runPySolve(python, join(dir, "solution.py"), input, pyLimit);
          if (norm(got.out ?? "", meta.compare) !== norm(expected.out, meta.compare)) errors.push(`${label}: python reference ${got.tle ? "exceeded the time limit" : (got.crash ?? "disagrees with the C++ reference")}`);
          for (const w of pyWrongs) {
            const g = runPySolve(python, join(dir, "wrong_py", w), input, pyLimit);
            pyVerdicts[w].add(g.tle ? "TLE" : g.crash ? "RE" : norm(g.out, meta.compare) === norm(expected.out, meta.compare) ? "AC" : "WA");
          }
        }
        for (const w of wrongBins.filter(Boolean)) {
          const got = runBinary(join(tmp, w), input, limit);
          verdicts[w].add(got.tle ? "TLE" : got.crash ? "RE" : norm(got.out, meta.compare) === norm(expected.out, meta.compare) ? "AC" : "WA");
        }
      }
    }
    for (const w of pyWrongs) need(errors, pyVerdicts[w].has(pyMeta.wrong[w]), `${id}: wrong_py/${w} should earn ${pyMeta.wrong[w]} on some case but got {${[...pyVerdicts[w]].join(", ")}}`);
    for (const w of wrongs) {
      const want = meta.wrongExpect[w];
      need(errors, verdicts[w].has(want), `${id}: wrong/${w} should earn ${want} on some case but got {${[...verdicts[w]].join(", ")}}`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return errors;
}

const VERIFIERS = { labs: verifyLab, problems: verifyProblem };

/** Every package under `contentDir`, as { kind, name, dir }, in a stable order. */
function listPackages(contentDir) {
  return Object.keys(VERIFIERS).flatMap((kind) => {
    const base = join(contentDir, kind);
    if (!existsSync(base)) return [];
    return readdirSync(base).sort().map((name) => ({ kind, name, dir: join(base, name) })).filter((p) => existsSync(join(p.dir, "meta.json")));
  });
}

/** Verifies everything under `contentDir` one package at a time; returns { checked: string[], errors: string[] }. */
export function verifyAll(contentDir = join(ROOT, "content"), log = () => {}) {
  const python = findPython();
  const packages = listPackages(contentDir);
  const errors = [];
  for (const { kind, name, dir } of packages) {
    const errs = VERIFIERS[kind](python, dir);
    log(`${errs.length ? "FAIL" : "ok  "} ${kind}/${name}`);
    errors.push(...errs);
  }
  if (packages.length === 0) errors.push(`no content packages found under ${contentDir}`);
  return { checked: packages.map((p) => `${p.kind}/${p.name}`), errors };
}

/**
 * The same checks with packages spread over worker threads. One core is left free by default so that
 * time-limit verdicts are not skewed by an overloaded machine. A worker that dies counts as an error.
 */
export async function verifyAllParallel(contentDir = join(ROOT, "content"), log = () => {}, jobs = Math.max(1, availableParallelism() - 1)) {
  const python = findPython();
  const packages = listPackages(contentDir);
  const results = packages.map(() => null);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs, packages.length) }, () => new Promise((done) => {
    let current = -1;
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { ncVerify: python } });
    const feed = () => {
      current = next++;
      if (current < packages.length) worker.postMessage(packages[current]);
      else { current = -1; worker.terminate(); }
    };
    const record = (errs) => {
      results[current] = errs;
      log(`${errs.length ? "FAIL" : "ok  "} ${packages[current].kind}/${packages[current].name}`);
    };
    worker.on("message", (errs) => { record(errs); feed(); });
    worker.on("error", (e) => { if (current >= 0) record([`${packages[current].name}: verifier crashed: ${e.message}`]); });
    worker.on("exit", done);
    feed();
  })));
  const errors = results.flatMap((errs, i) => errs ?? [`${packages[i].kind}/${packages[i].name}: was not verified`]);
  if (packages.length === 0) errors.push(`no content packages found under ${contentDir}`);
  return { checked: packages.map((p) => `${p.kind}/${p.name}`), errors };
}

if (!isMainThread && workerData?.ncVerify) {
  parentPort.on("message", ({ kind, name, dir }) => {
    let errs;
    try { errs = VERIFIERS[kind](workerData.ncVerify, dir); } catch (e) { errs = [`${kind}/${name}: verifier crashed: ${e.message}`]; }
    parentPort.postMessage(errs);
  });
} else if (isMainThread && process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { errors } = await verifyAllParallel(process.argv[2] ? resolve(process.argv[2]) : undefined, console.log);
  for (const e of errors) console.error(`  ${e}`);
  process.exit(errors.length ? 1 : 0);
}
