// Playwright smoke test for a region's lessons and deck (Prompt Plaza, or Retrieval Reef with REGION=retrieval) against the static export (run `npm run build:pages` first): opens
// the lessons, plays one card of each kind through /sync and finds the Readiness skill, at desktop and iPhone 14.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
const BASE = "/neural-clash";
const REGION = process.env.REGION ?? "prompting";
const SKILL = { prompting: /Prompt engineering \(/, retrieval: /Retrieval for RAG \(/ }[REGION];
const out = join(process.cwd(), "out");
const shots = process.argv[2] ?? join(process.cwd(), ".cache", "shots");
mkdirSync(shots, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".png": "image/png", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };

const server = createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (!url.pathname.startsWith(BASE)) return void res.writeHead(404).end();
  let p = normalize(join(out, url.pathname.slice(BASE.length)));
  if (!p.startsWith(out)) return void res.writeHead(403).end();
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, "index.html");
  if (!existsSync(p)) return void res.writeHead(404).end();
  res.writeHead(200, { "content-type": types[extname(p)] ?? "application/octet-stream" }).end(readFileSync(p));
});
await new Promise((r) => server.listen(0, r));
const origin = `http://127.0.0.1:${server.address().port}`;

let failed = false;
const check = (ok, msg) => { console.log(`${ok ? "PASS" : "FAIL"} ${msg}`); if (!ok) failed = true; };

const lessons = JSON.parse(readFileSync(join(process.cwd(), `content/lessons/${REGION}.json`), "utf8")).lessons;
// One card of each kind, plus the longest predict cards.
const CARDS = REGION === "retrieval"
  ? ["rr-overlap", "rr-metrics", "rr-lsa", "rr-score-sum", "rr-rrf", "rr-when", "rr-multi-missed", "rr-bug-rrf", "rr-shape-pq", "rr-derive-overlap"]
  : ["pp-plurality", "pp-mmr", "pp-ship", "pp-slice", "pp-cosine", "pp-roles", "pp-multi-structured", "pp-bug-pack", "pp-shape-votes", "pp-derive-mcnemar"];
const browser = await chromium.launch();
const run = async ([name, ctxOpts]) => {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  const overflow = async (label) => check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${name} ${label}: no horizontal overflow`);

  for (const l of lessons) {
    await page.goto(`${origin}${BASE}/learn/`);
    await page.getByRole("link", { name: l.title }).click();
    await page.getByText("Common trap").waitFor();
    check((await page.locator("pre[aria-label=Output]").count()) === l.sections.filter((s) => s.output).length, `${name} ${l.id}: every output block shown`);
    await overflow(l.id);
    await page.screenshot({ path: join(shots, `${l.id}-${name}.png`), fullPage: true });
  }

  await page.goto(`${origin}${BASE}/sync/`);
  await page.getByTestId("sync-queue").waitFor();
  await page.waitForTimeout(700); // save debounce
  await page.evaluate(async (ids) => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open("neural-clash-save", 1); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const cur = (await new Promise((res) => { const r = db.transaction("save", "readonly").objectStore("save").get("current"); r.onsuccess = () => res(r.result); })) ?? { version: 1, name: "Trainer", labs: {} };
    const old = Date.now() - 40 * 86_400_000;
    cur.srs = Object.fromEntries(ids.map((id, i) => [id, { box: 1, due: old + i, last: old - 86_400_000, reps: 1, lapses: 0 }]));
    await new Promise((res) => { const t = db.transaction("save", "readwrite"); t.objectStore("save").put(cur, "current"); t.oncomplete = res; });
  }, CARDS);
  await page.goto(`${origin}${BASE}/sync/`);
  await page.getByTestId("sync-queue").waitFor();
  await page.waitForTimeout(500);
  await page.getByTestId("sync-start").click();
  for (let i = 0; i < CARDS.length; i++) {
    const card = page.getByRole("region", { name: "Card" });
    await card.waitFor();
    await overflow(`question ${i + 1}`);
    await page.screenshot({ path: join(shots, `${REGION}-question-${i + 1}-${name}.png`), fullPage: true });
    const choices = card.getByRole("group", { name: "Choices" });
    if (await choices.count()) await choices.getByRole("button").first().click();
    else if (await card.getByRole("checkbox").count()) { await card.getByRole("checkbox").first().check(); await card.getByRole("button", { name: "Attack" }).click(); }
    else if (await card.getByLabel("Code").count()) await card.getByRole("button").first().click();
    else { const inputs = card.locator("input"); for (let k = 0; k < (await inputs.count()); k++) await inputs.nth(k).fill("1"); await card.getByRole("button", { name: "Attack" }).click(); }
    await page.getByTestId("sync-next").waitFor();
    await overflow(`card ${i + 1}`);
    await page.screenshot({ path: join(shots, `${REGION}-card-${i + 1}-${name}.png`), fullPage: true });
    await page.getByTestId("sync-next").click();
  }

  await page.goto(`${origin}${BASE}/readiness/`);
  await page.getByTestId("readiness").waitFor();
  check((await page.getByText(SKILL).count()) >= 1, `${name}: Readiness skill listed on /readiness`);
  await overflow("readiness");
  await page.screenshot({ path: join(shots, `${REGION}-readiness-${name}.png`), fullPage: true });
  check(errors.length === 0, `${name}: no console errors${errors.length ? ` (${errors[0]})` : ""}`);
  await ctx.close();
};
await Promise.all([["desktop", { viewport: { width: 1280, height: 900 } }], ["iphone14", { ...devices["iPhone 14"] }]].map(run));
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
