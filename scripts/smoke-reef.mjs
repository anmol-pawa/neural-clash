// Playwright smoke test for /reef against the static export (run `npm run build:pages` first).
// Runs pipelines in the worker, compares with the baseline, opens a miss; desktop and iPhone 14.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
const BASE = "/neural-clash";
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

const browser = await chromium.launch();
for (const [name, ctxOpts] of [["desktop", { viewport: { width: 1280, height: 900 } }], ["iphone14", { ...devices["iPhone 14"] }]]) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${origin}${BASE}/reef/`, { waitUntil: "networkidle" });
  const results = page.getByTestId("results");
  const recall = async () => Number(await results.getAttribute("data-recall"));
  const noOverflow = async (what) => check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${name}: no horizontal overflow (${what})`);
  const tooSmall = () => page.locator("main select, main button, main nav a, main summary").evaluateAll((els) => els.filter((e) => e.getClientRects().length > 0 && e.getBoundingClientRect().height < 44).length);
  check((await tooSmall()) === 0, `${name}: tap targets are at least 44 px`);
  await page.screenshot({ path: join(shots, `reef-start-${name}.png`), fullPage: true });
  await page.getByRole("button", { name: "Run practice questions" }).click();
  await results.waitFor();
  const start = await recall();
  check(start.toFixed(2) === "0.58", `${name}: the starting pipeline scores 0.58 (${start})`);
  check((await page.getByTestId("comparison").count()) === 0, `${name}: the baseline is not compared with itself`);
  const miss = page.getByTestId("miss").first();
  await miss.locator("summary").click();
  check(await miss.getByText("What the model needed").isVisible(), `${name}: a miss opens`);
  await noOverflow("open miss");
  await page.screenshot({ path: join(shots, `reef-miss-${name}.png`), fullPage: false });
  await miss.screenshot({ path: join(shots, `reef-miss-detail-${name}.png`) });

  await page.getByLabel("1. Chunker").selectOption("structure");
  await page.getByLabel("Largest chunk").selectOption("120");
  await page.getByLabel("2. Retriever").selectOption("hybrid");
  await page.getByLabel("4. Version filter").check();
  await page.getByLabel("5. Reranker").check();
  check(await page.getByText("Settings changed.").isVisible(), `${name}: says the results are from an earlier run`);
  const t0 = Date.now();
  await page.getByRole("button", { name: "Held-out check" }).click();
  await page.locator('[data-testid="results"][data-split="test"]').waitFor({ timeout: 60000 });
  console.log(`     ${name}: hybrid, filter and reranker took ${Date.now() - t0} ms`);
  check((await recall()).toFixed(2) === "0.84", `${name}: the full pipeline scores 0.84 held out (${await recall()})`);
  check((await page.getByTestId("comparison").textContent()).includes("Better, and unlikely to be chance."), `${name}: compared with the baseline`);
  await noOverflow("results");
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: join(shots, `reef-full-${name}.png`), fullPage: true });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${name}: no horizontal overflow`);
  // Scenarios: predict, measure, read the cases; then the routing round.
  await page.getByRole("button", { name: "Scenarios", exact: true }).click();
  for (const [title, choice, right] of [["Two versions, one answer", "Search only today's versions", "19,18,24"], ["Two documents disagree", "Trust the newest document", "5,7,10,11"], ["Two facts for one question", "Two searches, 5 chunks in total", "6,9,11"]]) {
    await page.getByRole("button", { name: title }).click();
    const box = page.getByRole("region", { name: title });
    check(await box.getByRole("button", { name: "Measure every option" }).isDisabled(), `${name}: ${title}: asks for a prediction first`);
    await page.screenshot({ path: join(shots, `reef-${right}-ask-${name}.png`), fullPage: true });
    await box.getByLabel(choice).check();
    await box.getByRole("button", { name: "Measure every option" }).click();
    const measured = box.getByTestId("scenario-results");
    await measured.waitFor();
    check((await measured.getAttribute("data-right")) === right, `${name}: ${title}: ${right} right`);
    await box.getByTestId("case").first().locator("summary").click();
    check((await tooSmall()) === 0, `${name}: ${title}: tap targets`);
    await noOverflow(title);
    await page.screenshot({ path: join(shots, `reef-${right}-${name}.png`), fullPage: true });
  }
  await page.getByRole("button", { name: "When search is the wrong tool" }).click();
  const routing = page.getByTestId("routing");
  await routing.getByRole("button", { name: "Start the round" }).click();
  for (let i = 0; i < 10; i++) {
    await routing.getByText(`Question ${i + 1} of 10`).waitFor();
    // The first pick is wrong on purpose.
    await routing.locator(`[data-pick="${i === 0 ? "answer" : await routing.getAttribute("data-route")}"]`).click();
    if (i === 0) await page.screenshot({ path: join(shots, `reef-routing-${name}.png`), fullPage: true });
    if (i < 9) await routing.getByRole("button", { name: "Next question" }).click();
  }
  check((await routing.getAttribute("data-score")) === "9", `${name}: the routing round scores 9 of 10`);
  check((await tooSmall()) === 0, `${name}: routing tap targets`);
  await noOverflow("routing");
  await page.screenshot({ path: join(shots, `reef-routing-end-${name}.png`), fullPage: true });
  await page.getByRole("button", { name: "Pipeline", exact: true }).click();
  check(await results.isVisible(), `${name}: switching views keeps the bench results`);
  check(errors.length === 0, `${name}: no console errors ${errors.join("|")}`);
  await ctx.close();
}
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
