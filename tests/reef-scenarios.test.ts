import { describe, expect, it } from "vitest";
import { GOLDEN_QUESTIONS } from "../lib/datasets/golden";
import { handbookDoc, HANDBOOK_DOCS } from "../lib/datasets/handbook";
import { HANDBOOK_FACTS } from "../lib/datasets/handbookLabels";
import { ROUTES, SCENARIO_K, SCENARIOS, type ScenarioId } from "../lib/reef/scenarioConfig";
import { createScenarios } from "../lib/reef/scenarios";

const scenarios = createScenarios();
const results = Object.fromEntries(SCENARIOS.map((s) => [s.id, scenarios.run(s.id)]));
const option = (id: ScenarioId, o: string) => results[id].options.find((x) => x.id === o)!;
const right = (id: ScenarioId) => Object.fromEntries(results[id].options.map((o) => [o.id, o.right]));
const group = (id: ScenarioId, o: string, label: RegExp) => option(id, o).groups.find((g) => label.test(g.label))!;
const byId = new Map(GOLDEN_QUESTIONS.map((q) => [q.id, q]));

describe("Reef scenarios", () => {
  it("measures every option in the texts, on every question of its type", () => {
    const type = { versions: "outdated", conflicts: "conflict", multihop: "multihop" } as const;
    for (const s of SCENARIOS) {
      expect(results[s.id].options.map((o) => o.id)).toEqual(s.options.map((o) => o.id));
      const ids = GOLDEN_QUESTIONS.filter((q) => q.type === type[s.id]).map((q) => q.id);
      for (const o of results[s.id].options) {
        expect(o.cases.map((c) => c.id)).toEqual(ids);
        expect(o.right).toBe(o.cases.filter((c) => c.outcome === "right").length);
        expect(o.groups.reduce((n, g) => n + g.right, 0)).toBe(o.right);
        const limit = o.id === "more" ? 2 * SCENARIO_K : SCENARIO_K;
        for (const c of o.cases) for (const e of c.evidence) expect(e.rank ?? 1, `${o.id} ${c.id}`).toBeLessThanOrEqual(limit);
      }
    }
  });

  it("an outcome follows from the statement that the rule trusts", () => {
    for (const id of ["versions", "conflicts"] as const) for (const o of results[id].options) for (const c of o.cases) {
      const e = c.chosen === null ? null : c.evidence[c.chosen];
      expect(c.outcome, `${o.id} ${c.id}`).toBe(!e ? "nothing" : e.value === byId.get(c.id)!.answer[0] ? "right" : "wrong");
      expect(c.evidence.length === 0).toBe(c.chosen === null);
    }
  });

  it("versions: deleting old versions loses every question about the past; a date filter loses none", () => {
    expect(right("versions")).toEqual({ none: 19, latest: 18, dated: 24 });
    expect(group("versions", "latest", /2025/)).toMatchObject({ right: 0, n: 6 });
    expect(option("versions", "latest").cases.filter((c) => c.outcome === "wrong").length).toBe(5);
    for (const g of option("versions", "dated").groups) expect(g.right).toBe(g.n);
  });

  it("conflicts: authority beats recency, and depends on retrieving the policy", () => {
    expect(right("conflicts")).toEqual({ first: 5, newest: 7, policy: 10, reserve: 11 });
    // "a draft note and a new FAQ are newer than the policies they contradict"
    const newer = Object.values(HANDBOOK_FACTS).flatMap((f) => f.conflicting.filter((c) =>
      f.stated.filter((s) => handbookDoc(s.doc).kind === "policy").every((s) => handbookDoc(s.doc).effective < handbookDoc(c.doc).effective)));
    expect([...new Set(newer.map((c) => handbookDoc(c.doc).kind))].sort()).toEqual(["faq", "note"]);
    expect(newer.map((c) => handbookDoc(c.doc).title).some((t) => t.startsWith("Draft"))).toBe(true);
    // Trusting policies fails only where no policy statement was shown.
    for (const c of option("conflicts", "policy").cases) if (c.outcome !== "right") expect(c.evidence.some((e) => e.kind === "policy"), c.id).toBe(false);
    // The official value is always in a policy.
    for (const f of Object.values(HANDBOOK_FACTS)) if (f.conflicting.length > 0) expect(f.stated.some((s) => handbookDoc(s.doc).kind === "policy")).toBe(true);
  });

  it("multi-hop: more chunks help comparisons, a second search helps chains", () => {
    const score = (o: string) => [/leads/, /Compares/].map((g) => group("multihop", o, g).right);
    expect([score("once"), score("more"), score("steps")]).toEqual([[0, 6], [1, 8], [5, 6]]);
    const words = (o: string) => option("multihop", o).wordsShown!;
    expect(words("more")).toBeGreaterThan(1.9 * words("once"));
    expect(Math.abs(words("steps") / words("once") - 1)).toBeLessThan(0.05);
  });

  it("multi-hop: the second search finds the service that the first card names", () => {
    const names = HANDBOOK_DOCS.filter((d) => d.kind === "service" && d.status === "current").map((d) => d.title.replace("Service card: ", ""));
    const chains = option("multihop", "steps").cases.filter((c) => byId.get(c.id)!.hop === "chain");
    for (const c of chains) {
      const target = byId.get(c.id)!.facts.map((f) => f.split(".")[1]);
      expect(target.every((t) => names.includes(t))).toBe(true);
      expect(c.steps, c.id).toEqual(target);
    }
  });

  it("routing: every route comes up, and only answerable questions show their answer", () => {
    const { cases } = scenarios.routing();
    expect(new Set(cases.map((c) => c.route))).toEqual(new Set(ROUTES.map((r) => r.id)));
    for (const c of cases) {
      const q = byId.get(c.id)!;
      expect(c.results.length, c.id).toBe(3);
      const text = c.results.map((r) => r.text).join("\n");
      if (c.route === "answer") for (const a of q.answer) expect(text, c.id).toContain(a);
      if (c.route === "refuse") expect(text, c.id).not.toMatch(new RegExp(q.absent!, "i"));
    }
  });

  it("routing: a score cut-off refuses many questions that the handbook answers", () => {
    const { dev, test } = scenarios.routing().threshold;
    expect(dev).toEqual({ answered: 49, known: 71, refused: 11, other: 13 });
    expect(test).toEqual({ answered: 75, known: 107, refused: 12, other: 19 });
  });

  it("routing: the auth-gate question matches the auth-gate card first", () => {
    expect(scenarios.routing().cases.find((c) => c.question === "Is auth-gate down right now?")!.results[0].title).toBe("Service card: auth-gate");
  });
});
