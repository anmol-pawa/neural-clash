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
  const small = await page.locator("main select, main button, main nav a, main summary").evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 44).length);
  check(small === 0, `${name}: tap targets are at least 44 px`);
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
  check(errors.length === 0, `${name}: no console errors ${errors.join("|")}`);
  await ctx.close();
}
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
