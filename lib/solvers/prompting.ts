// Prompting solvers for Prompt Plaza (CUR A1): strict template rendering, delimiting untrusted text, a JSON-Schema
// subset validator and the validate-and-retry loop, context packing under a token budget, prompt-length cost and
// latency, chain-of-thought cost per correct answer, self-consistency voting, few-shot selection (cosine top-k and MMR),
// comparing prompt revisions on a shared eval set, and a stable prompt version id.
// Pure and deterministic. There is no live model: retry loops run over scripted outputs, which content labels simulated.
// Prices and throughputs are parameters; content that shows them labels them illustrative.

// ---------------------------------------------------------------- templates

const PLACEHOLDER = /\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g;

export function templateVariables(template: string): string[] {
  const seen: string[] = [];
  for (const m of template.matchAll(PLACEHOLDER)) if (!seen.includes(m[1])) seen.push(m[1]);
  return seen;
}

export interface RenderResult {
  text: string;
  /** Variables supplied but never used by the template (often a sign of a stale template version). */
  unused: string[];
}

/**
 * Fill `{{name}}` placeholders. Strict: a missing variable throws instead of rendering an empty hole, and values are
 * inserted literally, so a value that itself contains `{{x}}` is never expanded a second time.
 */
export function renderTemplate(template: string, vars: Readonly<Record<string, string>>): RenderResult {
  const missing = templateVariables(template).filter((v) => !Object.prototype.hasOwnProperty.call(vars, v));
  if (missing.length) throw new Error(`missing template variables: ${missing.join(", ")}`);
  const used = new Set(templateVariables(template));
  const text = template.replace(PLACEHOLDER, (_, name: string) => vars[name]);
  return { text, unused: Object.keys(vars).filter((k) => !used.has(k)).sort() };
}

/**
 * Wrap untrusted text (a user upload, a retrieved page) in `<tag>…</tag>` after escaping `&`, `<` and `>`, so nothing
 * inside can close the block or open a fake one. Delimiting makes the boundary unambiguous to the model; it reduces
 * prompt injection but does not prevent it (that needs least privilege and output checks, S1).
 */
export function delimitUntrusted(text: string, tag = "document"): string {
  if (!/^[a-z][a-z0-9_-]*$/.test(tag)) throw new RangeError("tag must be lower-case letters, digits, _ or -");
  const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<${tag}>\n${escaped}\n</${tag}>`;
}

/** 32-bit FNV-1a of the template with line endings normalised and trailing spaces trimmed: a stable version id. */
export function promptVersionId(template: string): string {
  const norm = template.replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/[ \t]+$/, "")).join("\n").trim();
  let h = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(norm)) {
    h ^= byte;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

// ---------------------------------------------------------------- JSON Schema subset

export type JsonSchema =
  | { type: "string"; enum?: readonly string[]; minLength?: number; maxLength?: number }
  | { type: "number" | "integer"; minimum?: number; maximum?: number }
  | { type: "boolean" }
  | { type: "null" }
  | { type: "array"; items?: JsonSchema; minItems?: number; maxItems?: number }
  | {
      type: "object";
      properties?: Readonly<Record<string, JsonSchema>>;
      required?: readonly string[];
      additionalProperties?: boolean;
    };

function typeOf(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  if (typeof v === "number") return Number.isInteger(v) ? "integer" : "number";
  return typeof v;
}

/**
 * Validate `value` against a small JSON-Schema subset (type, enum, min/max length, minimum/maximum, items,
 * min/maxItems, properties, required, additionalProperties). Returns every error as `path: message`, in document
 * order, so a retry prompt can quote them all at once. An empty list means valid.
 */
export function validateSchema(value: unknown, schema: JsonSchema, path = "$"): string[] {
  const t = typeOf(value);
  const ok = schema.type === t || (schema.type === "number" && t === "integer");
  if (!ok) return [`${path}: expected ${schema.type}, got ${t}`];
  const errors: string[] = [];
  switch (schema.type) {
    case "string": {
      const s = value as string;
      if (schema.enum && !schema.enum.includes(s)) errors.push(`${path}: must be one of ${schema.enum.join("|")}`);
      if (schema.minLength !== undefined && s.length < schema.minLength) errors.push(`${path}: shorter than ${schema.minLength}`);
      if (schema.maxLength !== undefined && s.length > schema.maxLength) errors.push(`${path}: longer than ${schema.maxLength}`);
      break;
    }
    case "number":
    case "integer": {
      const n = value as number;
      if (schema.minimum !== undefined && n < schema.minimum) errors.push(`${path}: below minimum ${schema.minimum}`);
      if (schema.maximum !== undefined && n > schema.maximum) errors.push(`${path}: above maximum ${schema.maximum}`);
      break;
    }
    case "array": {
      const a = value as unknown[];
      if (schema.minItems !== undefined && a.length < schema.minItems) errors.push(`${path}: fewer than ${schema.minItems} items`);
      if (schema.maxItems !== undefined && a.length > schema.maxItems) errors.push(`${path}: more than ${schema.maxItems} items`);
      if (schema.items) a.forEach((x, i) => errors.push(...validateSchema(x, schema.items as JsonSchema, `${path}[${i}]`)));
      break;
    }
    case "object": {
      const o = value as Record<string, unknown>;
      for (const key of schema.required ?? []) {
        if (!Object.prototype.hasOwnProperty.call(o, key)) errors.push(`${path}.${key}: required`);
      }
      const props = schema.properties ?? {};
      for (const key of Object.keys(o)) {
        if (Object.prototype.hasOwnProperty.call(props, key)) errors.push(...validateSchema(o[key], props[key], `${path}.${key}`));
        else if (schema.additionalProperties === false) errors.push(`${path}.${key}: not allowed`);
      }
      break;
    }
  }
  return errors;
}

export interface Attempt {
  raw: string;
  /** "parse" when the text is not JSON, "schema" when it parses but fails validation. */
  failure?: "parse" | "schema";
  errors: string[];
}

export interface RetryOutcome {
  ok: boolean;
  /** The validated value, when ok. */
  value?: unknown;
  attempts: Attempt[];
}

/** Strip one surrounding markdown code fence (```json … ```), a common harmless wrapper. */
export function stripFence(raw: string): string {
  const m = raw.trim().match(/^```[a-zA-Z]*\n([\s\S]*?)\n?```$/);
  return m ? m[1] : raw.trim();
}

/**
 * The validate-and-retry loop over a scripted (simulated) model: attempt i reads `outputs[i]`. Each failure's errors
 * would be fed back in the next prompt. Stops at the first valid output or after `maxAttempts`.
 */
export function validateWithRetries(outputs: readonly string[], schema: JsonSchema, maxAttempts: number): RetryOutcome {
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new RangeError("maxAttempts must be a positive integer");
  const attempts: Attempt[] = [];
  for (let i = 0; i < Math.min(maxAttempts, outputs.length); i++) {
    const raw = outputs[i];
    let parsed: unknown;
    try {
      parsed = JSON.parse(stripFence(raw));
    } catch (e) {
      attempts.push({ raw, failure: "parse", errors: [`$: not valid JSON (${(e as Error).message})`] });
      continue;
    }
    const errors = validateSchema(parsed, schema);
    if (errors.length === 0) {
      attempts.push({ raw, errors });
      return { ok: true, value: parsed, attempts };
    }
    attempts.push({ raw, failure: "schema", errors });
  }
  return { ok: false, attempts };
}

export interface RetryStats {
  /** P(at least one valid output within maxAttempts) = 1 - (1-p)^k. */
  successProb: number;
  /** Expected calls made, counting the stop at k: sum_{i<k} (1-p)^i = (1 - (1-p)^k) / p. */
  expectedAttempts: number;
}

/** Closed form for independent attempts that each validate with probability p. */
export function retryStats(p: number, maxAttempts: number): RetryStats {
  if (!(p >= 0 && p <= 1)) throw new RangeError("p must be in [0, 1]");
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new RangeError("maxAttempts must be a positive integer");
  const fail = (1 - p) ** maxAttempts;
  return { successProb: 1 - fail, expectedAttempts: p === 0 ? maxAttempts : (1 - fail) / p };
}

/** Smallest k with 1 - (1-p)^k >= target. */
export function attemptsForTarget(p: number, target: number): number {
  if (!(p > 0 && p <= 1)) throw new RangeError("p must be in (0, 1]");
  if (!(target > 0 && target < 1)) throw new RangeError("target must be in (0, 1)");
  if (p === 1) return 1;
  let k = Math.max(1, Math.ceil(Math.log(1 - target) / Math.log(1 - p) - 1e-12));
  while (1 - (1 - p) ** k < target) k++;
  while (k > 1 && 1 - (1 - p) ** (k - 1) >= target) k--;
  return k;
}

// ---------------------------------------------------------------- context packing, cost and latency

export interface PromptPart {
  id: string;
  tokens: number;
  /** Higher is kept first. */
  priority: number;
  required?: boolean;
}

export interface Packed {
  /** Kept part ids, in their original order (the order the prompt is assembled in). */
  kept: string[];
  dropped: string[];
  tokens: number;
}

/**
 * Fit prompt parts into a token budget: every required part, then optional parts by priority (ties: earlier part
 * first), each kept only if it still fits. Throws when the required parts alone overflow.
 */
export function packContext(parts: readonly PromptPart[], budget: number): Packed {
  let used = parts.filter((p) => p.required).reduce((s, p) => s + p.tokens, 0);
  if (used > budget) throw new RangeError(`required parts need ${used} tokens, budget is ${budget}`);
  const keep = new Set(parts.filter((p) => p.required).map((p) => p.id));
  const optional = parts
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => !p.required)
    .sort((a, b) => b.p.priority - a.p.priority || a.i - b.i);
  for (const { p } of optional) {
    if (used + p.tokens <= budget) {
      keep.add(p.id);
      used += p.tokens;
    }
  }
  return { kept: parts.filter((p) => keep.has(p.id)).map((p) => p.id), dropped: parts.filter((p) => !keep.has(p.id)).map((p) => p.id), tokens: used };
}

export interface Prices {
  /** Price per million input tokens. */
  inputPerMillion: number;
  outputPerMillion: number;
}

export function callCost(inputTokens: number, outputTokens: number, prices: Prices): number {
  return (inputTokens * prices.inputPerMillion + outputTokens * prices.outputPerMillion) / 1e6;
}

/** Idealised latency: fixed overhead + prefill at `prefillTps` + decode at `decodeTps` (seconds). */
export function callLatency(inputTokens: number, outputTokens: number, prefillTps: number, decodeTps: number, overheadS = 0): number {
  if (prefillTps <= 0 || decodeTps <= 0) throw new RangeError("throughputs must be positive");
  return overheadS + inputTokens / prefillTps + outputTokens / decodeTps;
}

/** Expected spend per correct answer: cost per call divided by accuracy. */
export function costPerCorrect(costPerCall: number, accuracy: number): number {
  if (!(accuracy > 0 && accuracy <= 1)) throw new RangeError("accuracy must be in (0, 1]");
  return costPerCall / accuracy;
}

/**
 * Self-consistency cost for n sampled answers. With `inputOnce` the prompt is billed once (n samples from one request,
 * where the API supports it); otherwise each sample is its own call.
 */
export function selfConsistencyCost(inputTokens: number, outputTokens: number, n: number, prices: Prices, inputOnce = false): number {
  if (!Number.isInteger(n) || n < 1) throw new RangeError("n must be a positive integer");
  return callCost(inputOnce ? inputTokens : n * inputTokens, n * outputTokens, prices);
}

// ---------------------------------------------------------------- self-consistency voting

function logFactorial(n: number): number {
  let s = 0;
  for (let i = 2; i <= n; i++) s += Math.log(i);
  return s;
}

export function binomialPmf(k: number, n: number, p: number): number {
  if (k < 0 || k > n) return 0;
  if (p === 0) return k === 0 ? 1 : 0;
  if (p === 1) return k === n ? 1 : 0;
  return Math.exp(logFactorial(n) - logFactorial(k) - logFactorial(n - k) + k * Math.log(p) + (n - k) * Math.log(1 - p));
}

/**
 * Accuracy of a plurality vote over n independent samples. `probs[0]` is the chance a sample gives the correct answer,
 * `probs[1..]` the chances of each distinct wrong answer (they may sum to < 1; the rest are scattered answers that
 * never repeat; an all-scattered vote counts as wrong). Ties among the top answers (scattered singletons included) are
 * broken uniformly at random. Exact enumeration over vote counts: keep n and the number of answers small.
 */
export function pluralityAccuracy(probs: readonly number[], n: number): number {
  if (!Number.isInteger(n) || n < 1) throw new RangeError("n must be a positive integer");
  const total = probs.reduce((a, b) => a + b, 0);
  if (probs.some((p) => p < 0) || total > 1 + 1e-12) throw new RangeError("probs must be non-negative and sum to at most 1");
  const scatter = Math.max(0, 1 - total);
  const cats = [...probs, scatter];
  const m = cats.length;
  const counts = new Array<number>(m).fill(0);
  let acc = 0;
  const lf = logFactorial(n);
  const rec = (i: number, left: number): void => {
    if (i === m - 1) {
      counts[i] = left;
      let logP = lf;
      for (let j = 0; j < m; j++) {
        if (counts[j] > 0) {
          if (cats[j] === 0) return;
          logP += counts[j] * Math.log(cats[j]) - logFactorial(counts[j]);
        }
      }
      // Scattered answers are each unique (count 1), so they tie with the real answers only when the top count is 1.
      const top = Math.max(...counts.slice(0, m - 1));
      if (counts[0] === top && top > 0) {
        const tied = counts.slice(0, m - 1).filter((c) => c === top).length + (top === 1 ? counts[m - 1] : 0);
        acc += Math.exp(logP) / tied;
      }
      return;
    }
    for (let c = 0; c <= left; c++) {
      counts[i] = c;
      rec(i + 1, left - c);
    }
  };
  rec(0, n);
  return acc;
}

/** Two-answer special case (right with p, otherwise one consistent wrong answer): strict majority + half the ties. */
export function majorityAccuracy(p: number, n: number): number {
  let acc = 0;
  for (let k = 0; k <= n; k++) {
    if (2 * k > n) acc += binomialPmf(k, n, p);
    else if (2 * k === n) acc += binomialPmf(k, n, p) / 2;
  }
  return acc;
}

// ---------------------------------------------------------------- few-shot selection

export function termVector(text: string): Map<string, number> {
  const v = new Map<string, number>();
  for (const w of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) v.set(w, (v.get(w) ?? 0) + 1);
  return v;
}

export function cosine(a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const [k, x] of a) {
    na += x * x;
    const y = b.get(k);
    if (y !== undefined) dot += x * y;
  }
  for (const y of b.values()) nb += y * y;
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}

/** Indices of the k pool examples most similar to the query (term-count cosine), ties to the earlier example. */
export function topKExamples(query: string, pool: readonly string[], k: number): number[] {
  const q = termVector(query);
  return pool
    .map((t, i) => ({ i, s: cosine(q, termVector(t)) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, k)
    .map((x) => x.i);
}

/**
 * Maximal marginal relevance: repeatedly pick argmax lambda*sim(q, d) - (1-lambda)*max_{s in picked} sim(d, s).
 * lambda = 1 is plain top-k; smaller lambda trades relevance for diversity (fewer near-duplicate examples).
 */
export function mmrExamples(query: string, pool: readonly string[], k: number, lambda = 0.5): number[] {
  if (!(lambda >= 0 && lambda <= 1)) throw new RangeError("lambda must be in [0, 1]");
  const q = termVector(query);
  const vecs = pool.map(termVector);
  const rel = vecs.map((v) => cosine(q, v));
  const picked: number[] = [];
  while (picked.length < Math.min(k, pool.length)) {
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      if (picked.includes(i)) continue;
      const red = picked.length ? Math.max(...picked.map((j) => cosine(vecs[i], vecs[j]))) : 0;
      const score = lambda * rel[i] - (1 - lambda) * red;
      if (score > bestScore + 1e-12) {
        best = i;
        bestScore = score;
      }
    }
    picked.push(best);
  }
  return picked;
}

// ---------------------------------------------------------------- comparing prompt revisions

/** Wilson score interval for a pass rate (z = 1.96 for ~95%). */
export function wilsonInterval(passes: number, n: number, z = 1.96): [number, number] {
  if (n <= 0) throw new RangeError("n must be positive");
  const p = passes / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const half = (z / denom) * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}

export interface PairedComparison {
  /** Items A passes and B fails. */
  aOnly: number;
  /** Items B passes and A fails. */
  bOnly: number;
  /** Exact two-sided McNemar p-value: a binomial(aOnly + bOnly, 1/2) test on the discordant items. */
  pValue: number;
}

/** Compare two revisions scored on the same items (true = pass). */
export function mcnemar(a: readonly boolean[], b: readonly boolean[]): PairedComparison {
  if (a.length !== b.length) throw new RangeError("both revisions must be scored on the same items");
  let aOnly = 0;
  let bOnly = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] && !b[i]) aOnly++;
    else if (!a[i] && b[i]) bOnly++;
  }
  const n = aOnly + bOnly;
  let tail = 0;
  for (let k = 0; k <= Math.min(aOnly, bOnly); k++) tail += binomialPmf(k, n, 0.5);
  return { aOnly, bOnly, pValue: n === 0 ? 1 : Math.min(1, 2 * tail) };
}

export interface Revision {
  id: string;
  /** Per-item pass/fail on the shared eval set. */
  results: readonly boolean[];
  /** Mean prompt tokens (cost tie-break). */
  tokens: number;
}

export interface ShipDecision {
  ship: string;
  reason: "better" | "not-significant" | "slice-regression" | "baseline";
  pValue?: number;
}

/**
 * The house ship rule (a stated heuristic, not a law): a candidate replaces the baseline only if it passes more items,
 * the paired McNemar p-value is below `alpha`, and no named slice (item indices, e.g. "refunds" or "non-English")
 * loses more than `sliceTolerance` in pass rate. Candidates are tried best-first (pass count, then fewer tokens).
 */
export function chooseRevision(
  baseline: Revision,
  candidates: readonly Revision[],
  slices: Readonly<Record<string, readonly number[]>> = {},
  alpha = 0.05,
  sliceTolerance = 0,
): ShipDecision {
  const passes = (r: Revision) => r.results.filter(Boolean).length;
  const ordered = [...candidates].sort((x, y) => passes(y) - passes(x) || x.tokens - y.tokens);
  let fallback: ShipDecision = { ship: baseline.id, reason: "baseline" };
  for (const c of ordered) {
    if (passes(c) <= passes(baseline)) continue;
    const { pValue } = mcnemar(baseline.results, c.results);
    if (pValue >= alpha) {
      if (fallback.reason === "baseline") fallback = { ship: baseline.id, reason: "not-significant", pValue };
      continue;
    }
    const regress = Object.values(slices).some((idx) => {
      if (idx.length === 0) return false;
      const rate = (r: Revision) => idx.filter((i) => r.results[i]).length / idx.length;
      return rate(baseline) - rate(c) > sliceTolerance + 1e-12;
    });
    if (regress) {
      if (fallback.reason !== "slice-regression") fallback = { ship: baseline.id, reason: "slice-regression", pValue };
      continue;
    }
    return { ship: c.id, reason: "better", pValue };
  }
  return fallback;
}
