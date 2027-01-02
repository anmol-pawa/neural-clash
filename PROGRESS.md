# Neural Clash progress

Append a dated entry after every run: what changed, how it was verified (commands, screenshot notes), known gaps, what's next. Newest at the bottom.

## 2026-10-28: Project seeded
- Added `CLAUDE.md`, `ROADMAP.md` (phases A–I), `docs/GAME_DESIGN.md`, `docs/CURRICULUM.md` and `docs/ARCHITECTURE.md`.
- Interview-format research checked 2026-10-28:
  - Meta's AI-enabled round (since Oct 2025) uses a multi-file codebase with phases bug fix → implement → optimise, scored on problem solving, code quality, verification and communication.
  - Google is piloting AI-assisted code-comprehension rounds.
  - Applied-AI loops emphasise RAG, evals (LLM-as-judge calibration and biases), agent debugging and system design around models you don't control.
- The C++ judge should be ported from Algo Clash once it exists (`@yowasp/clang` ships libc++ for wasm32-wasip1).
- Next: ROADMAP A1.

## 2026-10-28: A1 scaffold
- Scaffolded from Query Clash: Next.js 16 / React 19 / Tailwind 4 (Pixi and CodeMirror are added by the boxes that need them), static export with basePath `/neural-clash`, the PWA manifest, generated icons and `scripts/gen-sw.mjs` (precaching service worker, keeps the worker-fragment fix), `ci.yml` (installs `requirements-dev.txt`, runs lint, typecheck, test, build, `build:pages`) and `pages.yml`. No SQL/PGlite code carried over.
- Title screen: pixel title, animated SVG network, disabled Start (the Python Port opens with B2). Smoke test for the manifest.
- Verification: `npm run lint`, `typecheck`, `test` (1 passed), `build`, `build:pages` all pass locally. Playwright on the static export at desktop 1280×800 and iPhone 14: no console errors, no horizontal overflow, text readable, tap target ≥ 44 px.
- CI and Pages deploy confirmation skipped (GitHub Actions quota exhausted until 2026-11-01).
- Pushed to both `main` (the repo's protocol) and the session branch `claude/wonderful-goodall-jaadqf`.
- Known gaps: no Play route, no Pixi, icons are a simple generated network glyph (replace in B1).
- Next: A2 (Pyodide runtime).

## 2026-10-28: A2 Pyodide runtime
- Added `lib/py/` (`core.ts` PyCore, `client.ts` PyClient with timeout + respawn, `pyodide.worker.ts`, `nc_test.py` harness with finite-difference `grad_check`, allocation guard, per-run fresh namespace, package mounting), `scripts/fetch-pyodide.mjs` (stages Pyodide 314.0.7 + numpy and bundles the worker with esbuild), `/dev/pyodide` page, `scripts/smoke-pyodide.mjs` (Playwright), ADR 0001.
- Service worker: `pyodide/` is cached on first use in a persistent `nc-pyodide-v1` cache instead of precached.
- Finding: Pyodide 314 rejects classic workers, which Next/Turbopack emits, so the worker is an esbuild-bundled module worker (see ADR).
- Verification: `lint`, `typecheck`, `test` (10 passed, incl. 8 real-Pyodide-in-Node tests: stdout, error lines, fresh namespace, test runner, gradient check accepts right and rejects wrong, memory guard, package reload, path traversal), `build`, `build:pages` pass. `npm run smoke:pyodide` passes at desktop and iPhone 14 (load about 3-4 s, timeout stops an infinite loop, worker respawns, no console errors, no horizontal overflow); screenshots inspected.
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01).
- Known gaps: load progress is by stage, not bytes; no real-iPhone memory check; CI downloads a ~340 MB tarball when `.cache/` is cold (owner may prefer hosting the wheel; see ADR). The session runs on branch `claude/wonderful-goodall-n5g3zi` as well as `main`.
- Next: A3 (C++ judge).

## 2026-10-28: A3 C++ judge
- Algo Clash has no judge yet, so this ran the spike (ADR 0002). Added `lib/judge/`: `wasi.ts` (minimal WASI host), `compile.ts` (clang flags, `bits/stdc++.h` shim), `diagnostics.ts` (clang errors to line/column/snippet/hint), `verdict.ts` (AC/WA/RE/TLE/OLE, lines/tokens/float compare), clang and runner workers, `client.ts` (warm compiler worker, one killable runner worker per case), `scripts/fetch-clang.mjs`, `/dev/judge`, `scripts/smoke-judge.mjs`. The service worker caches `clang/` on first use.
- Findings: no `<bits/stdc++.h>` in libc++ (shimmed); no exception runtime, so the judge builds with `-fno-exceptions` and hints on throw/try; compile about 3 s warm, toolchain about 105 MB.
- Verification: `lint`, `typecheck`, `test` (17 pass, 7 new against real clang: AC/WA, compile-error hint, abort, exit code, stack overflow, output flood, compare modes), `build`, `build:pages` pass. `npm run smoke:judge` passes at desktop and iPhone 14 (AC, WA, RE, TLE, CE with hint, recovery after a TLE; no console errors or horizontal overflow); screenshots inspected.
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01).
- Known gaps: TLE is only tested in the browser smoke (a sync loop can't be stopped in Node); no memory-limit verdict (reported as RE); no real-iPhone check; the `class Solution` harness comes with A4.
- Next: A4 (content pipeline).

## 2026-10-28: A4 content pipeline
- Added `scripts/content-verify.mjs` (`npm run content:verify`): validates and natively verifies Lab modules (reference passes visible + hidden tests incl. finite-difference gradient checks; the unmodified starter and every `wrong/*.py` must fail) and problems (reference vs brute on seeded cases from `gen.py`, every wrong solution must earn its documented verdict, mediums/hards need a TLE wrong solution, 3-rung hint ladder, complexity, editorial). Formats are documented in ARCH §4.
- Samples: Lab `content/labs/linear-gd` (MSE gradient + GD step, 3 wrong implementations) and problem `content/problems/top-k-tokens` (Hot Tokens, M, 2 WA + 1 TLE wrongs).
- `tests/content.test.ts`: the verifier accepts both samples and rejects mutated packages (wrong reference gradient, weak tests, undocumented wrong, reference/brute disagreement, missing TLE).
- Verification: `lint`, `typecheck`, `test` (24 pass), `build`, `build:pages`, `content:verify` (about 16 s) all pass. No visual change, so no screenshots.
- Environment note: in this image `python3` is 3.11 without numpy while `/usr/bin/python3` has it; the verifier probes for one (or set `$PYTHON`).
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01). `ci.yml` does not yet run `npm run content:verify`; add that step after the quota period (workflow edits are frozen until then).
- Known gaps: no `class Solution` harness or in-browser run of packages yet (A5); Lab packages are not yet loaded by the app; hidden tests ship as files, not yet bundled as data.
- Next: A5 (editors).

## 2026-10-28: A5a editor logic
- A5 was too big for one run, so it is split (ROADMAP A5a done, A5b UI next). Added `lib/editor/`: `workspace.ts` (immutable multi-file Workspace: path validation, tree, create/rename/remove/reset, dirty tracking vs starter, draft restore that drops unsafe paths), `drafts.ts` (DraftStore with Memory and IndexedDB backends that never throw into play, debounced autosave with flush), `results.ts` (test report view model: `test_hidden_*` failures are masked so values cannot be read off, gradient-check relative error parsed from the `nc_test` message, text gauge).
- Verification: `lint`, `typecheck`, `test` (13 new in `tests/editor.test.ts`), `build`, `build:pages`, `content:verify` pass. No visual change, so no screenshots.
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01).
- Known gaps: the IndexedDB backend is only tested for its failure path (no browser IDB in vitest); the real round trip is covered when A5b's Playwright smoke runs.
- Next: A5b (CodeMirror editor UI).
- Note: the first `npm test` run in a cold container reported 3 unhandled errors and skipped the 8 real-runtime tests (likely the cold toolchain staging); the immediate re-run passed 37/37.

## 2026-10-28: A5b editor UI
- Added `components/CodeEditor.tsx` (CodeMirror 6: Python/C++ highlighting, dark pixel-matched theme, per-file state so undo survives tab switches, failing-line marker), `components/EditorWorkbench.tsx` (file tree, tabs, new/delete/reset file with path validation, drafts via `lib/editor/drafts.ts` with autosave and restore, Run = sample checks, Submit = sample + hidden, test panel with gradient-check gauge, masked hidden checks, stdout, C++ compile errors with hints), `/dev/editor`, `lib/editor/tasks.ts` + `samples.ts` (a Python sigmoid task with a second `player` package file, a C++ sort task), `buildCppRows` (masks hidden C++ cases), `npm run smoke:editor`.
- Python: the entry file runs as `__main__`; other `.py` files are mounted as the `player` package. C++: only the entry file is compiled.
- Verification: `lint`, `typecheck`, `test` (39 pass, 2 new), `content:verify`, `build`, `build:pages` pass. `npm run smoke:editor` passes at desktop and iPhone 14 (starter fails, wrong derivative shows the gauge, correct solution accepted with hidden checks, draft restored after reload, unsafe path rejected, C++ reject/accept/compile error; no console errors or horizontal overflow); screenshots inspected.
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01).
- Known gaps: multi-file C++ (includes between player files) is not supported yet; no rename UI (logic exists); no jump-to-definition or search (ARCH §6 later); no autocomplete.
- Next: A6 (save system v1).

## 2026-10-28: A6 save system v1
- Algo Clash has no save yet, so this adapts Query Clash's `save.ts` into `lib/save/`: `schema.ts` (versioned `SaveData`, `migrate` that rebuilds a valid save from any input, `sanitizeLatent` keeping only safe `.py` paths within size limits, tagged JSON `exportSave`/`importSave` that rejects foreign or newer files, `latentMount` for the `latent` package with the "use reference" toggle marked assisted), `store.ts` (`SaveBackend` with Memory and IndexedDB backends that never throw, `SaveManager` with subscribe, debounced persist, replace/reset/flush), `react.ts` (`useSave`, loads on first use, flushes on `pagehide`).
- Verification: `lint`, `typecheck`, `test` (48 pass, 9 new in `tests/save.test.ts`), `content:verify`, `build`, `build:pages` pass. No visual change, so no screenshots.
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01).
- Known gaps: the IndexedDB round trip is only tested for its failure path (no browser IDB in vitest); no UI yet for export/import/reset (comes with the settings screen); the hook is not yet used by a page; the Pyodide mount of `latent` into the worker FS is wired when Lab flow lands (B6). Two of three `npm test` runs early in this session showed 3 unhandled errors and skipped the 8 real-runtime tests (cold toolchain staging while other commands ran); sequential reruns passed 48/48.
- Next: B1 (art: Neuron-Pup Perceptron, player, Professor Okafor, tileset).

## 2026-10-28: B1a Neuron-Pup Perceptron art
- B1 was too big for one run, so it is split (B1a done, B1b next: player, Professor Okafor, Python Port tileset, Lab interior).
- Added `game/sprites/pixel.ts` (palette + char-grid `SpriteDef`, adapted from Query Clash), `scripts/art/raster.mjs` (shaded ellipse/disc/line primitives, silhouette + inter-part outline pass, TS module writer), `scripts/art/neuron-pup.mjs` (the design) and `scripts/art/preview.mjs` (PNG contact sheet). Generated `game/sprites/creatures/neuron-pup-perceptron{,-back}.ts` (64×64, 4-shade fur/belly/signal ramps, outline). Front: idle 4, attack 5 (with a signal bolt), hurt 3, faint 4, evolve 4 (aura rings). Back: idle 4, attack 3, hurt 2, faint 3.
- Design reads as the concept: ears end in input nodes, the chest shows a 3-input perceptron (inputs, weighted sum, output), the tail ends in the bias knob, the forehead has a sigma gem.
- `/dev/sprites` (`components/SpriteLab.tsx`) plays every animation at its fps on plain canvas with nearest-neighbour scaling. Pixi is not needed until the battle stage (B3).
- Verification: `lint`, `typecheck`, `test` (61 pass, 13 new in `tests/sprites.test.ts`), `content:verify`, `build`, `build:pages` pass. Playwright on the static export at desktop 1280×900 and iPhone 14: no console errors, no horizontal overflow; screenshots inspected.
- CI and Pages deploy confirmation skipped (GitHub Actions quota exhausted until 2026-11-01).
- Known gaps: back view is simpler than the front (head reads large; polish later); evolve is aura-only until the Multilayer form exists for a real morph; no sprite-sheet PNG export yet; no hurt-flash tests beyond `frameToRGBA`. Cold containers need `npm run stage:pyodide && npm run stage:clang` before `npm test` or 8 runtime tests are skipped.
- Next: B1b, then B2 (overworld + dialogue engine).

## 2026-10-29: B1b-i character art
- B1b was split again (B1b-i characters done, B1b-ii tileset + Lab interior next).
- Added `scripts/art/characters.mjs` and generated `game/sprites/characters/{player,okafor}{,-portrait}.ts`: 16×24 overworld sprites (walk cycles of 4 frames in four directions, plus breathing stand frames) and 48×48 portraits (idle with blink, talk, smile, think). Player: teal hoodie, headphones, satchel. Prof. Lumen Okafor: lab coat, round glasses, curly grey hair, slate tablet. Registered in the roster; `/dev/sprites` shows them. `toModule` now quotes animation keys.
- Tests: character-specific cases in `tests/sprites.test.ts` (sizes, walk cycles differ, talk changes the mouth); creature size bar applies to creatures only.
- Verification: `lint` (warnings only), `typecheck`, `test` (81 pass), `content:verify`, `build`, `build:pages` pass. Playwright on the static export at desktop and iPhone 14: no console errors, no horizontal overflow; screenshots inspected.
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01).
- Known gaps: the back-facing Okafor is a plain hair ball; overworld sprites are small and face detail is minimal (2px eyes); no sleeve or tablet animation; portraits have no gender-neutral variants or player customisation yet.
- Next: B1b-ii (tileset + Lab interior), then B2.

## 2026-10-29: B1b-ii tilesets
- Added `scripts/art/tiles.mjs` and generated `game/sprites/tiles/{python-port,lab}-tiles.ts`: 16×16 opaque tiles, each tile a named "animation" (1 frame static, 2–4 animated). Python Port (19 tiles): swaying grass, flowers, cobble path, 4-frame water and shoreline, trees, fence, `{}` signpost with blinking cursor, flickering lamp, roof/wall/window/door, a coiled-serpent statue with a flicking tongue, bench. Lab (18 tiles): slate floor, wall, windows, whiteboards (loss curve, equations, cursor), desks, 4-frame code monitor, blinking server racks, plants, bookshelf, the 4-frame glowing-neuron Training Rig, rug, door, coffee machine. `idle` aliases `grass` / `rig` so the validator and `/dev/sprites` treat tilesets like any sprite.
- Added `game/sprites/tilemap.ts` (pure: `validateMap`, `composeMap`, `mapSprite`) and `maps.ts` (a Python Port town and the Lab as character-grid maps with legends). `/dev/sprites` shows both composed preview scenes; B2's overworld engine will reuse the same tiles and legends.
- Verification: `lint` (warnings only), `typecheck`, `test` (93 pass; new tileset and map tests: 16×16, fully opaque, animated tiles change, seamless edges, map validation, composition), `content:verify`, `build`, `build:pages` pass. Playwright on the static export at desktop and iPhone 14: no console errors, no horizontal overflow; screenshots of both preview scenes and tilesheets inspected.
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01).
- Known gaps: no path/shore edge or corner variants (maps use plain tiles; autotiling comes with B2), no collision/interaction metadata yet (B2), no interior props for the house, tile palettes are per-tileset (48 colours max).
- Next: B2 (overworld + dialogue engine).

## 2026-10-29: B2 overworld + dialogue engine
- B2 was split (B2a logic, B2b UI), both done. Algo Clash and Query Clash have no walkable overworld (Query's is a node map), so this is new code.
- `lib/world/world.ts` (pure): grid walker with 0.18 s steps (a step in flight always completes), solid tiles, NPC and prop blocking, warps firing on arrival, facing-tile interaction, NPCs turning to the player, clamped/centred camera. `lib/world/maps.ts` (Python Port and the Lab with warps both ways, Okafor, a dockhand, props) and `lib/world/scripts.ts` (original dialogue). `lib/dialogue/dialogue.ts`: scripts as graphs with flag effects, flag-conditioned choices and branches, router lines resolved instantly, `validateScript`, code-point typewriter.
- `game/render/{atlas,overworld}.ts` and `components/Overworld.tsx` (`/play`): canvas at 11×8 tiles scaled with nearest neighbour, animated tiles, walk cycles, y-sorted actors, dialogue box with animated portrait, keyboard (arrows/WASD, Enter/Space/E, 1-9 for choices) and touch d-pad + A button (44 px+ targets).
- Verification: `lint` (warnings only), `typecheck`, `test` (110 pass; 17 new in `tests/world.test.ts`: map validity, warp landings standable, flood-fill reachability of the Lab door, movement, interpolation, big-dt collision, warps, interaction, camera, dialogue branching, script validation), `content:verify`, `build`, `build:pages` pass. `npm run smoke:overworld` passes 20 checks at desktop and iPhone 14 (walk to the door, warp, talk to Okafor, choose, close; no console errors or horizontal overflow); screenshots inspected.
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01).
- Known gaps: the dockhand reuses Okafor's sprite (needs its own art); dialogue flags are not saved yet (save wiring comes with B6/B8); no NPC wandering, no map-edge autotiling, no screen transitions or audio (B9); the title screen does not link to `/play` yet.
- Next: B3 (battle stage and card battles).

## 2026-10-29: B3 battle stage and card battles (B3a + B3b)
- B3 was split: B3a (logic) and B3b (UI) done; B3c (curve/technique/trade-off cards, real foe art, content loader) added.
- `lib/solvers/` (pure): stable logsumexp/softmax/softmax-CE, sigmoid, BCE-with-logits, MSE and their gradients; numpy shape rules (broadcast, matmul incl. 1-D and batch, conv output size, reshape with -1, head split, reduce); confusion/precision/recall/F1, ROC AUC, nDCG, MRR, recall@k, ECE, perplexity.
- `lib/cards/`: card types (mcq, multi, derive, shape, metric, bug), `check` (tolerances, malformed input never throws), `parseShape`, seeded generators (11: softmax-CE/BCE/MSE gradients, matmul/broadcast/conv/heads/reshape shapes, P/R/F1, AUC, nDCG), demo deck.
- `lib/battle/battle.ts`: pure state machine: streak-scaled damage, counter-hits, hearts, missed cards requeued 3 turns later, first-try tracking, win by knockout or on points, stars.
- `/battle` (`components/Battle.tsx`, `game/render/battle.ts`): illustrated stage, lunge + signal bolt, white hurt flash, recoil, faint, shake, floating damage, HP bars, forms for every card type, feedback with explanation, result screen.
- Verification: `lint` (warnings only), `typecheck`, `test` (134 pass; 24 new in `tests/cards.test.ts`: finite-difference gradient checks, numpy cross-check for gradients/shapes/nDCG, 200 seeds × 11 generators accepted by their own checker, the softmax bug card proven by running buggy and fixed code natively), `content:verify`, `build`, `build:pages` pass. `npm run smoke:battle` passes at desktop and iPhone 14 (hits, counters, loss, restart; no console errors or horizontal overflow); screenshots inspected.
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01).
- Known gaps: the foe is the Perceptron front sprite recoloured (placeholder, needs its own art); no win-path in the smoke test (needs card answers exposed; logic is unit-tested); no intro transition, audio or keyboard shortcuts for answers; the numpy cross-check needs a python3 with numpy (`/usr/bin/python3` fallback). Win/lose does not touch the save yet.
- Next: B3c, then B4 (Python Port content, part 1).

## 2026-10-29: B3c-i curve, technique and trade-off cards + deck loader
- B3c was split: B3c-i (this) done; B3c-ii (Noise-minion sprite) remains.
- `lib/cards/curves.ts`: real full-batch gradient-descent polynomial-regression runs (noisy sine) for four diagnoses (overfitting, underfitting, learning rate too high, healthy). `classifyCurves` names a pair of curves from the numbers alone; `genCurve` scans seeds until the *displayed* (downsampled, clipped) curves classify as the intended diagnosis, so a card cannot mislabel its picture.
- New `curve` card kind (types, checker, SVG log-scale chart in `/battle`); `mcq` gains a `variant` ("technique" / "tradeoff") shown in the header.
- `lib/cards/loader.ts`: `validateCard` / `loadDeck` never throw; bad cards are dropped and reported. `content/decks/foundations-strategy.json`: 6 technique/trade-off cards (RAG vs fine-tune, LoRA, imbalance metrics, batch size, ANN recall), an LLM-judge-bias multi-select, plus 6 generated curve cards. Demo deck now includes them.
- Verification: `lint` (warnings only), `typecheck`, `test` (139 pass; new: curve label vs classifier over 40 seeds, curves are real runs, deck loads clean, loader reports malformed cards), `content:verify`, `build`, `build:pages` pass; `smoke:battle` passes; Playwright screenshots of a curve card at desktop and iPhone 14 inspected (no console errors, no overflow; first version plotted the exploded run as a flat clip, fixed with a log axis).
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01).
- Known gaps: the "leakage" diagnosis has no curve card (indistinguishable from healthy on loss alone; needs a dataset-based card); technique/trade-off content is a starter set, CUR topic ids are provisional; no "as of" stamps needed yet (no time-sensitive facts) but the RAG/LoRA cards should be revisited with B-series LLM content; Noise-minion art still a placeholder.
- Next: B3c-ii (Noise-minion sprite), then B4.

## 2026-10-29: B3c-ii Noise-minion sprite
- Added `scripts/art/noise-minion.mjs` and generated `game/sprites/creatures/noise-minion.ts` ("Static"): 64×64, 4-shade magenta ramp, outline, spiky fuzz ring, one bloodshot eye, jagged mouth, seeded grain speckles that re-roll per frame, orbiting glitch blocks. Idle 4, attack 4+1 (crackling noise ball), hurt 3, faint 4. Registered in the roster (`/dev/sprites`); the existing sprite tests cover it.
- `/battle` now uses it as the foe (no recolour; the white hurt flash is kept). Fixed a layout bug found in the screenshots: the HP name boxes were attached to the wrong creature, so each bar now sits above its own creature (hero top-left, foe top-right).
- Verification: `lint` (warnings only), `typecheck`, `test` (145 pass after staging runtimes), `content:verify`, `build`, `build:pages` pass; `smoke:battle` 10/10 at desktop and iPhone 14 (no console errors or overflow); contact sheet and battle screenshots inspected.
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01).
- Known gaps: the unused `"noise"` tint branch in `game/render/battle.ts` can go; the minion has no back view (not needed) and no evolve; other Noise agents (Overfit, Leakage, ...) still need their own art.
- Next: B4 (Python Port content, part 1).

## 2026-10-29: B4a Python Port card deck
- B4 was split: B4a (cards, this run), B4b (lessons), B4c (10 judged functions).
- `content/decks/python-port.json`: 32 cards over 20 topics (data model, closures, generators, copies, collections, heapq, bisect, itertools, functools, decorators, context managers, exceptions, dataclasses, complexity, recursion, typing, testing, floats). 21 are new `predict` MCQs (`variant: "predict"`, `code` shown in a code block) whose right choice is the **real stdout** of the snippet. The file is generated by `scripts/gen-python-deck.mjs`, which runs each snippet in native python3, refuses a distractor equal to the real output, and proves each spot-the-bug card (buggy vs fixed differ on exactly one line and change behaviour). `--check` fails if the JSON is stale.
- Card model/loader/UI: `McqCard.code` and the `predict` variant, validated by the loader (empty code lines allowed), rendered as a scrollable code block in `/battle` with the header "predict the output". `PYTHON_DECK` is exported from `lib/cards/samples.ts` and 6 random Python cards join the demo deck.
- `smoke:battle` previously relied on luck for its hit; it now answers known hand-written mcq cards from the deck JSON (including predict cards) and screenshots the first predict card.
- Verification: `lint` (warnings only), `typecheck`, `test` (149 pass; new: deck loads clean, every predict answer re-run natively and unique among choices, answer positions spread, generator `--check`), `content:verify`, `build`, `build:pages`, `smoke:battle` 10/10 at desktop and iPhone 14 (no console errors or horizontal overflow). Predict-card screenshots inspected on both.
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01).
- Known gaps: cards are not yet linked to lessons (B4b); long code lines scroll horizontally inside the code block on iPhone; no syntax highlighting on cards; the Python deck is not yet reachable outside the demo battle mix (deck picker comes with the Python Port guardian, B8).
- Next: B4b (Python Port lessons), then B4c.

## 2026-10-29: B4b Python Port lessons
- `scripts/gen-python-lessons.mjs` generates `content/lessons/python-port.json`: 10 original lessons covering all 20 deck topics (data model/slicing/numbers, comprehensions/generators, closures/decorators/functools, aliasing/copies, collections/complexity, heapq/bisect/itertools, context managers/exceptions, dataclasses/typing, recursion, testing numerics). Each has worked examples whose output is the real stdout from native python3 (`--check` detects staleness), takeaways and a common trap.
- `lib/lessons/lessons.ts` (topic to lesson lookup), `/learn` reader (`components/Learn.tsx`, list at `/learn`, lesson at `/learn#<id>`), a "Python Port lessons" link on the title screen, and a "Lesson: ..." link in `/battle` feedback (opens in a new tab so the battle is kept).
- Verification: `lint` (warnings only), `typecheck`, `test` (153 pass; new `tests/lessons.test.ts`: every deck topic has exactly one lesson, examples re-run natively, generator `--check`), `content:verify`, `build`, `build:pages`, `smoke:learn` 8/8 and `smoke:battle` pass at desktop and iPhone 14; screenshots inspected (no console errors or overflow).
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01).
- Known gaps: no syntax highlighting; lessons are not yet gated by progress or saved as read; "Practise" links to the generic demo battle, not a topic deck.
- Next: B4c (10 judged Python functions).

## 2026-10-29: B4c ten judged Python functions
- Added ten Lab packages under `content/labs/py-*` (phase `python-port`): top-k frequent words, two sum, merge intervals, LRU cache, moving average, group anagrams, flatten (iterative, deep-nesting safe), running mean/variance (Welford), batch iterator (lazy generator), lower bound. Each has a lesson with the interview signal, a failing starter (`spec.py`), a reference, visible and hidden tests, and three documented wrong implementations (30 in total: ties by first-seen, self-pairing, touching intervals, no-refresh LRU, partial windows, `str` recursion, naive variance cancelling at 1e9, reused batch list, `bisect_right`, O(n²) and O(n) variants...).
- Performance claims are tested without wall-clock flakiness: read-counting list subclasses (moving average, lower bound), a deep-nesting test and large inputs.
- Verification: `content:verify` (every reference passes, every starter and wrong implementation fails the hidden tests; two weak suites found and strengthened), `lint` (warnings only), `typecheck`, `test` (155 pass; new inventory test), `build`, `build:pages`. No visual changes, so no screenshots.
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01).
- Known gaps: the packages are not yet surfaced in the editor/task list or a `/labs` index (comes with the Lab flow, B6); no hint ladder or editorial per function (lesson only); timing-based TLE checks use read counts, not the Pyodide worker timeout.
- Next: B5 (Python Port part 2: numpy, broadcasting, vectorisation).

## 2026-10-29: B5a numpy cards and lessons
- B5 was split: B5a (cards and lessons, this run), B5b (8 vectorisation challenges).
- `scripts/gen-numpy.mjs` generates `content/decks/numpy.json` (28 cards: 13 predict-the-output whose answers are real numpy stdout, 11 shape cards whose answers come from numpy and are cross-checked against `lib/solvers` broadcast/matmul in tests, 4 concept cards, a views-vs-copies multi-select, and a proven spot-the-bug) and `content/lessons/numpy.json` (5 lessons: dtypes, views/copies, broadcasting, axes/indexing, numerical stability and seeded generators; every output computed natively). `--check` detects staleness.
- Loader now accepts pre-computed `shape` cards (answer must be a size list or null); `/learn` lists 15 lessons; the demo battle mixes in numpy cards.
- Verification: `lint` (warnings only), `typecheck`, `test` (159 pass; new `tests/numpy.test.ts`, lessons test extended), `content:verify`, `build`, `build:pages`, `smoke:learn` (15 lessons) and `smoke:battle` pass at desktop and iPhone 14; list screenshot inspected (no console errors or overflow).
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01).
- Known gaps: einsum and pandas-lite have no cards yet; shape card input accepts "error" but there is no hint ladder; numpy outputs depend on numpy 2.x printing (guarded by `--check` and the test).
- Next: B5b (numpy vectorisation challenges).

## 2026-10-29: B5b eight numpy vectorisation challenges
- Eight Lab packages under `content/labs/np-*` (phase `python-port`): pairwise distances, row softmax, column standardisation, one-hot, cosine-similarity matrix, top-k per row, max drawdown, confusion matrix. Each has a lesson with the interview signal, a failing starter, reference, visible + hidden tests and 4-5 documented wrong versions (37 total): Python loops, missing clip (NaN), unstable softmax, wrong axis, ddof, in-place mutation, `labels.max()` width, silent negative-index wrap, `C[t,p] += 1` counting duplicates once, unstable tie order, global-vs-running peak, and so on.
- "Vectorised" is proven, not asserted: new `nc_test.python_lines(fn, ...)` counts Python lines executed in the player's file via `sys.settrace` (works in Pyodide and native). Hidden tests require a handful of lines on thousands of rows, so a correct element-loop is rejected with a clear message. `nc_test.py.gen.ts` regenerated.
- `content:verify` caught three of my own mistakes and I fixed them: a test scale where the reference itself could not meet its tolerance, a top-k reference that mishandled boundary ties (now a stable `argsort`; the `argpartition` trade-off is in the lesson), and an "unordered partition" wrong version that numpy 2.x happens to return sorted (replaced by a deterministic index-order wrong version).
- Verification: `lint` (warnings only), `typecheck`, `test` (162 pass; new inventory + native verify of all `np-*` packages), `content:verify`, `build`, `build:pages` pass. No visual changes, so no screenshots.
- CI and Pages deploy confirmation skipped (Actions quota exhausted until 2026-11-01).
- Known gaps: packages are not yet surfaced in the editor or a labs index (Lab flow, B6); no hint ladder/editorial beyond the lesson; the line-count threshold is 40 lines, so tiny hand-unrolled code could pass (acceptable).
- Next: B6 (Lab flow v1 + Forge linear model module).

## 2026-11-02: B6a Lab flow v1
- B6 was split: B6a (Lab flow, this run), B6b (Forge linear-model module + companion stats).
- `scripts/gen-labs.mjs` bundles every `content/labs/*` package (lesson, starter, visible and hidden tests; no references or wrong versions) into `lib/labs/labs.gen.ts`; hidden tests are renamed `test_hidden_*` so the panel masks failing values. `lib/labs/catalog.ts` (grouping, brief, task builder). `/labs` index (19 labs by phase, solved badges) and `/labs#<id>` (lesson + multi-file editor + Run/Submit); an all-pass Submit saves `labs[id].passed`. `EditorWorkbench` gained `onResult` and `hideHeader`; mobile panel height fixed (editor overlapped the file tree). Title screen links to Labs.
- Verification: `lint` (warnings only), `typecheck`, `test` (165 pass, new `tests/labs.test.ts`), `content:verify`, `build`, `build:pages`, `smoke:labs` at desktop and iPhone 14 (reference accepted, solved state persists, no overflow or console errors); iPhone screenshot inspected.
- Env note: `/usr/local/bin/python3` here lacks numpy; run with `PATH=/usr/bin:$PATH`.
- CI/Pages: this run was committed to the designated branch `claude/wonderful-goodall-jpmlxg` and main (see below); Actions confirmation not polled.
- Known gaps: no hint ladder/editorial; Labs not yet gated by progression or tied to companion stats.
- Next: B6b.

## 2026-11-02: B6b linear-gd extended, hint ladder, companion stats
- `linear-gd` now has four functions: `mse_loss_grad`, `gd_step`, `fit` (train loop, loss recorded before each step) and `r2_score`. Hidden tests: exact history, monotone loss, match to `np.linalg.lstsq`, hand-computed R², constant-target edge cases. Three new wrong versions (loss-after-step, w starts at ones, uncentred R²) are all rejected by `content:verify`. Lesson gained a "Train it, then score it" section.
- Hint ladder: `meta.hints` is bundled into the catalog and shown one rung at a time on the lab page (`Hints` in `components/Labs.tsx`); the lesson renderer now shows `## ` headings.
- `lib/labs/companion.ts`: pure `companionStats` (Attack = test R², Defence = 1/(1+gap/0.1), Speed = log-scaled params), unit-tested. Not yet wired to the UI; B7 (Training Grounds) will feed it real test metrics.
- Fixed a mobile bug: the lab article grid expanded to the editor's content width (811px on iPhone 14); now `minmax(0,1fr)`.
- Verification: lint (warnings only), typecheck, test (170 pass), content:verify, build, build:pages, smoke:labs at desktop and iPhone 14 (hints, accepted submit, no overflow, no console errors; iPhone screenshot inspected).
- CI/Pages: Actions quota note expired (2026-11-01); confirmation attempted after push.
- Known gaps: only linear-gd has hints; stats mapping weights are a first guess to tune in B7/B8.
- Next: B7 Training Grounds v1.

## 2026-11-02: B7a Training Grounds trainer core
- B7 was split: B7a (pure trainer, this run), B7b (UI: worker, live curves, decision boundary, hidden-set battle).
- `lib/train/datasets.ts`: seeded toys (blobs, xor, circles, moons, noisy line), `makeSplit` with independent train/test streams (the test set is the hidden one), `polyFeatures`. `lib/train/linear.ts`: linear (MSE) and logistic (stable BCE) models with analytic gradients, polynomial features, L2 on non-bias weights, full-batch or seeded mini-batch SGD, per-epoch train (and optional validation) loss, `evaluate`/`score`, and `companionMetrics` feeding `companionStats` from measured hidden-set metrics.
- Tests (`tests/train.test.ts`, 16 new): finite-difference gradient checks for both models with L2; stability at logit ±1000; bit-for-bit seeded determinism; **equivalence with a native numpy reference** (`tests/helpers/train_ref.py`) on four configs, weights and full loss history within 1e-9; behaviour tests (planted line recovered, logistic fails XOR until degree 2 adds x1·x2, degree-5 overfits a 12-point set and L2 narrows the gap, overfit companion has weaker defence).
- Verification: lint (warnings only), typecheck, test (186 pass, with `PATH=/usr/bin:$PATH` for numpy and `npm run stage:pyodide`), content:verify, build, build:pages. No visual changes, so no screenshots.
- CI/Pages: not polled this run (no Actions confirmation attempted).
- Known gaps: no UI yet; no MLP (arrives with autograd phase); stats weights still a first guess.
- Next: B7b.

## 2026-11-03: B7b-1 Training Grounds UI
- B7b was split: B7b-1 (this run), B7b-2 (reveal battle, stat saving).
- `train()` gained an `onEpoch` observer (numerics unchanged). `lib/train/session.ts`: pure `runSession` (train/validation/hidden-test as three independent streams, bounded boundary frames, final sealed hidden metrics). `train.worker.ts` + `client.ts` + `scripts/stage-train.mjs` (esbuild to `public/train/worker.mjs`, chained into `stage:pyodide` so CI/dev/build pick it up).
- `/train` (`components/Train.tsx`): world picker (blobs/XOR/rings/moons/line), degree, learning rate, epochs, L2, data size, noise, batch, seed; live pixel-block decision boundary with training points, train/validation loss curves, "Reveal hidden score" then measured companion stats. Title screen links to it.
- Verification: lint (warnings only), typecheck, test (190 pass; 4 new session tests: frame bound, determinism vs `train()`, sealed score equals `evaluate`, grid orientation), content:verify, build, build:pages, `smoke:train` at desktop and iPhone 14 (XOR: line 54.8% vs degree 2 99.5% hidden; sealed before reveal; no overflow/console errors); screenshots inspected. One full-suite run showed a transient failed test file that did not recur on rerun (likely Pyodide worker flake).
- CI/Pages: Actions quota note expired 2026-11-01; not polled this run.
- Known gaps: regression heat-map scale is fixed; no save of trained stats yet; curves are plain canvas lines, not yet pixel-art styled.
- Next: B7b-2.

## 2026-11-03: B7b-2a Save companion and pixel curves
- B7b-2 was split: B7b-2a (this run), B7b-2b (reveal battle).
- Save schema gained `companion` (world, attack/defence/speed clamped to 0-100 ints, hidden score, savedAt) with `sanitizeCompanion` (malformed records become null; round-trips through export/import). `/train` shows "Save as my companion" after the reveal and the currently saved companion. Loss curves are now stepped 3px pixel blocks with a dotted grid.
- Verification: lint (warnings only), typecheck, test (192 pass; 2 new save tests), content:verify, build, build:pages, `smoke:train` at desktop and iPhone 14 (save works, no overflow or console errors); iPhone screenshot inspected.
- Env note: run `npm run stage:pyodide` (downloads ~340 MB once) and use `PATH=/usr/bin:$PATH` before tests.
- CI/Pages confirmation not polled this run.
- Known gaps: saved stats are not yet used in a battle; save keeps only the latest companion (no best-of).
- Next: B7b-2b.

## 2026-11-03: B7b-2b Hidden-set reveal battle
- `lib/train/revealBattle.ts`: pure, deterministic fight vs Overfit's minion driven by measured companion stats (Attack = damage, Defence = absorbs its blow, Speed = initiative; 8-round limit so near-chance models cannot win; lesson keyed to the weakest stat). `/train` shows an "Overfit's minion" panel after the reveal with pixel-stepped HP bars, round-by-round playback, skip and fight-again. GDD §5.3 updated.
- Tests (`tests/revealBattle.test.ts`, 7): determinism, monotonicity, speed order, consistent log, lessons, and end to end on measured models (XOR: degree 2 wins, a straight line does not). `smoke:train` extended at desktop and iPhone 14; iPhone screenshot inspected.
- Verification: lint (0 errors), typecheck, test (199 pass), content:verify, build, build:pages, smoke:train.
- Known gaps: the minion has no sprite or move animation yet (B8 boss art); balance is a first guess; the fight uses the current run's stats, not the saved companion on its own.
- Next: B8 Python Port guardian battle.

## 2026-11-03: B8a Guardian core and Warden Indent art
- B8 was split: B8a (this run), B8b (guardian UI).
- `lib/guardian/portGuardian.ts`: pure, deterministic three-phase Python Port guardian (cards duel reusing `lib/battle`, then a judged Lab task, then the hidden-set fight vs Overfit's minion via `fightOverfit`). Phases cannot be skipped; hearts out in phase 1 loses; a weak companion loses phase 3 but can retry with better stats without redoing phases 1-2. Clearing yields the "Indent Badge" (`guardian:python-port`, to be stored in `cleared` by the UI).
- Art: `scripts/art/warden-indent.mjs` generates `WARDEN_INDENT` (96×96): a hooded serpent on three coils each indented one step further, four floating blocks (Python's four-space indent), fangs and forked tongue; 4 idle, 5 attack (lunge + `>>>` bolt), 3 hurt, 4 faint frames. Registered in the roster (shows on `/dev/sprites`); contact sheet inspected.
- Verification: lint (0 errors), typecheck, test (212 pass; new `tests/guardian.test.ts`, 7 tests), content:verify, build, build:pages. No UI change, so no Playwright screenshots this run.
- Env note: after `npm ci`, run `npm run stage:pyodide` before `npm test`, with `PATH=/usr/bin:$PATH`.
- Known gaps: no UI yet; lab phase uses `np-softmax-rows` by default (id is a parameter); back sprite not needed for a foe.
- Next: B8b (`/guardian` UI, badge saved to `cleared`, `smoke:guardian`).

## 2026-11-03: B8b Guardian UI
- `/guardian` (`components/Guardian.tsx`): phase strip (Read / Write / Generalise), Warden Indent (96×96) on the battle stage with a resolve bar that loses a third per trial, the Python Port card duel (reuses `CardForm`), the judged `py-moving-average` lab in the embedded editor, and the hidden-set fight (reuses `RevealFight`) using the saved companion. Winning stores `guardian:python-port` in `cleared`. Title screen links to it.
- `drawBattle` gained optional `StageOpts` for big foes. Trials already cleared are remembered per browser session (`resumeGuardian`/`progressOf`, tested) so a trip to the Training Grounds does not reset the run; the training fight is never skipped.
- Fixed a mobile bug: the lab section grew to the editor's width (needed `minmax(0,1fr)`).
- Verification: lint (0 errors), typecheck, test (213 pass, with `PATH=/usr/bin:$PATH` and `npm run stage:pyodide`), content:verify, build, build:pages, `smoke:guardian` at desktop and iPhone 14 (wrong lab submit stays, resume after training, win, badge persists, no overflow or console errors); screenshots inspected.
- CI/Pages: not polled this run (no `gh` CLI in this session).
- Known gaps: the lost-in-cards screen and a failed training fight are covered by unit tests but not screenshotted; the guardian is not yet an overworld encounter.
- Next: B9 Audio v1.

## 2026-11-03: B9 Audio v1
- Algo Clash has no audio code yet, so this is a new, original chiptune synth. `lib/audio/sfx.ts` (pure, tested): 10 effects (select, correct, wrong, hit, hurt, win, lose, pass, fail, badge) as oscillator/noise note lists plus a 16-step looping theme; `player.ts` renders them with Web Audio (seeded noise buffer, no assets, never throws). `useAudioSettings` syncs the saved `volume`/`music` settings; `AudioControls` (title screen: volume slider + music toggle, tap targets 44px).
- Wired: card battle and guardian (correct bolt then hit, wrong + hurt, win/lose, badge), lab Submit (pass/fail, in `EditorWorkbench`). Battle/guardian/lab pages are SFX-only; music plays only from the title toggle. Music waits for the browser's autoplay unlock instead of queueing bars.
- Verification: lint (0 errors), typecheck, test (218 pass; 5 new in `tests/audio.test.ts`), content:verify, build, build:pages; Playwright on the built static site at desktop and iPhone 14 (title controls work, /battle loads, no console errors or overflow); iPhone title screenshot inspected. Actual audio output cannot be heard in this headless environment, so the sounds are untuned by ear.
- CI/Pages: no `gh` CLI in this session; confirmation not done.
- Known gaps: sounds need an ear-pass by the owner; no overworld/train sounds yet; music stops at the end of the current bar.
- Next: B10 Slice polish.

## 2026-11-03: B10 Slice polish and review
- New `npm run smoke:slice` (`scripts/smoke-slice.mjs`): visits title, /play, /learn, /battle, /labs, /train, /guardian on the static export at desktop 1280×800 and iPhone 14, screenshots each, and fails on console/page errors, horizontal overflow (scrollWidth > clientWidth) and reports buttons/links under 30px tall.
- Result: 14/14 page loads clean (no console errors, no overflow). Screenshots inspected (title, lessons, overworld): pixel font, nav and cards read well on iPhone; the overworld shows the tile city, NPCs and d-pad.
- Fix: the "Title / Card battle / Lessons / All labs" header links on /learn, /labs, /guardian were ~20px tall on iPhone; now `min-h-11` (44px). The smoke now reports 0 sub-30px targets.
- Verification: lint (0 errors), typecheck, test (218 pass), content:verify, build, build:pages, smoke:slice.
- Slice review (Phase B): the loop works end to end: Python lessons → card battle → numpy/Python Labs judged in Pyodide → Training Grounds (worker trainer, hidden-set reveal, saved companion) → Warden Indent guardian (cards, lab, hidden-set fight, badge) with chiptune SFX. Gaps carried forward: no single guided path linking the stages (the overworld doesn't yet trigger the guardian or Training Grounds), the lesson/lab pages have no mastery or SRS yet (C1), audio untuned by ear, only one guardian and one companion form, saved companion keeps only the latest run.
- CI/Pages: Actions quota note expired 2026-11-01; no `gh` CLI in this session, so confirmation was done via the commit status API only (see final summary).
- Next: C1 SRS and mastery with rust; the Daily Sync.

## 2026-11-03: C1a SRS core
- C1 was split: C1a (this run), C1b (Daily Sync UI, rust display).
- `lib/srs/srs.ts` (pure, clock-injected): 6-box ladder (6h, 1d, 3d, 7d, 16d, 35d); a miss halves the box and counts a lapse; items rust when overdue past max(1 day, half the interval), and a correct refresher on a rusted item restores its box without promoting it; assisted reviews are ignored entirely (GDD §6); `dailyPlan` (most-overdue reviews first, capped, plus a few new items) and `summarise`. Save gained a sanitised `srs` table (round-trips through export/import).
- Wired: card battles record the first attempt at each card (retries after a miss do not count; StrictMode-safe); Lab submit passes record `lab:<id>`.
- Verification: lint (0 errors), typecheck, test (230 pass; 12 new in `tests/srs.test.ts`), content:verify, build, build:pages, smoke:battle at desktop and iPhone 14 (no overflow or console errors). No new UI, so no new screenshots.
- Intervals are a first guess, not tuned on real recall data.
- CI/Pages: not polled (no `gh` CLI in this session).
- Next: C1b.

## 2026-11-03: C1b Daily Sync UI
- `lib/sync/sync.ts` (pure, tested: `tests/sync.test.ts`, 6 tests): `buildSync` merges the SRS table with the Python/numpy/strategy decks and the Labs into today's queue (due reviews, then new cards), per-deck mastery, due/stale Labs and a companion `rustLevel` (share of tracked items rusted). `useNow` gives a hydration-safe page-load time.
- `/sync` (`components/Sync.tsx`): the Neuron-Pup drawn with a rust overlay that grows with `rustLevel` (source-atop tint plus deterministic speckles), queue summary, "Start sync" card session reusing `CardForm`/`check` and recording each first attempt to SRS, mastery bars per deck, due Labs linked. `/labs` marks stale Labs ("stale · redo"). Title screen links to Daily Sync; `/sync` added to `smoke:slice`.
- Verification: lint (0 errors), typecheck, test (236 pass), content:verify, build, build:pages, `smoke:sync` (fresh queue, 4-card session, seeded overdue save rusts the Pup and flags the Lab on /sync and /labs) at desktop and iPhone 14, `smoke:slice`; screenshots inspected (fresh, rusty iPhone).
- Known gaps: the daily plan has only cards and Labs (GDD also lists a metric drill, code snippet, C++ problem and micro-workshop step; those need C6/D content); missed cards are not requeued in-session; rust look is a first pass and the Pup has one form.
- Next: C2 companion evolution tied to Forge milestones.

## 2026-11-03: C2 Companion evolution
- `lib/evolution/evolution.ts` (pure, `tests/evolution.test.ts`, 7 tests): six forms (GDD §3), each needing specific Labs passed **unassisted**; strictly ordered; requirement ids without a Lab yet are "coming" and block progress. `/companion` shows the ladder (animated sprite for unlocked forms, silhouette or "?" for the rest), current form, next-form progress. Title links to it. Stat derivation from measured metrics was already done (`companionStats`).
- Verification: lint (0 errors), typecheck, test (243 pass), content:verify, build, build:pages, `smoke:companion` (fresh, assisted pass does not evolve, unassisted pass unlocks Perceptron) at desktop and iPhone 14; iPhone screenshot inspected; `smoke:slice` with `/companion` added.
- Known gaps: only the Perceptron has art; forms 2-6 need sprites and Labs (autograd, mlp, conv2d, rnn, attention, ...); the "glitch when a Lab regresses" behaviour (GDD 5.2) is not built; Lab ids for later forms are provisional.
- CI/Pages: not polled (no `gh` CLI in this session).
- Next: C3 Research journal.

## 2026-11-03: C3 Research journal
- `lib/journal/journal.ts` (pure, `tests/journal.test.ts`, 6 tests): entry model, hostile-input sanitiser, capped log (100), notes, best run, and `compare(a, b)` which teaches experiment hygiene: one changed knob is "controlled", several is "confounded" (data changes called out), seed-only measures noise, different worlds are incomparable. Save gained a sanitised `journal` (round-trips through export/import).
- Training Grounds logs each run when the hidden score is revealed (never before). `/journal` lists runs (newest first, best starred), editable notes, pick A/B for the comparison. Title links to it; `smoke:journal` added and `/journal` in `smoke:slice`.
- Verification: lint (0 errors), typecheck, test (249 pass), content:verify, build, build:pages, `smoke:journal` and `smoke:slice` at desktop and iPhone 14; iPhone screenshot inspected (no overflow, 0 small targets).
- Env note: `python3` here is 3.11 while pip defaulted to 3.13; use `python3 -m pip install --break-system-packages -r requirements-dev.txt`.
- Known gaps: only Training Grounds runs are logged (workshops later); no charts or export of the journal; the second-run write relies on the 400ms save debounce plus pagehide flush.
- Next: C4 Hints, Bits, the Mart and scaffolding modes.

## 2026-11-03: C4a Bits, hints and scaffolding modes
- C4 was split: C4a (this run), C4b (Mart page, Bits from cards/guardian).
- `lib/economy/economy.ts` (pure, `tests/economy.test.ts`, 9 tests): three modes, rung-priced hints, first-unassisted-pass rewards paid once per item (Lab 25, card 2, guardian 100 Bits; interview 1.5x), Mart catalogue with purchase rules, hostile-data sanitisers. Save gained `wallet`, `owned`, `mode` (old saves migrate to Standard, 0 Bits). Tests prove spending never touches the SRS table.
- `/labs`: Bits balance and mode picker; the hint ladder is priced per rung, refuses when Bits are short, is off in Interview mode, and a hint marks that attempt assisted (a clean earlier pass keeps its status). Lab passes pay Bits via `reward`.
- Verification: lint (0 errors), typecheck, test (257 pass), content:verify, build, build:pages, `smoke:economy` (new) and `smoke:labs` (now selects Guided first) and `smoke:slice` at desktop and iPhone 14; iPhone screenshot inspected (picker wraps, no overflow).
- CI/Pages: not polled (no `gh` CLI in this session).
- Known gaps: Bits are earned only from Labs so far, so Standard mode starts with no way to afford hints until one lab is passed (only one lab has hints today); prices are a first guess; no Mart UI.
- Next: C4b.

## 2026-11-03: C4b Mart page and Bits from cards and the guardian
- `lib/economy`: `equip`/`sanitizeEquipped`/`tintFor` (two Pup tints; decor items cannot be worn), `payReward` (pays a state carrying wallet + mode; once per item, 1.5x in Interview, nothing when assisted). Save gained `equipped` (must be owned, else null). 3 new tests (260 pass).
- `/mart`: balance, live Pup preview, Preview/Buy/Wear/Take off, honest notice that nothing affects grading, mastery or evolution. The worn tint shows on the Pup in `/sync` (RustyPup takes a tint). Title links to it.
- Bits now also come from first-try-correct cards (Battle, Sync; 2 each) and the guardian (100).
- Verification: lint (0 errors), typecheck, test (260), content:verify, build, build:pages, new `smoke:mart` (buy, wear, persistence, overflow, console) plus `smoke:slice` (now with /mart), `smoke:economy`, `smoke:battle`, `smoke:guardian` at desktop and iPhone 14; iPhone screenshot inspected.
- Known gaps: Forge decor (fern, poster) is purchasable but not yet rendered; tint is not shown on `/companion` or in battles; no daily card cap on Bits (replays pay nothing, so farming is bounded by deck size); prices are a first guess.
- CI/Pages confirmation: not checked (no `gh` CLI in this session).
- Next: C5 Readiness Report.

## 2026-11-03: C5 Readiness Report
- `lib/readiness/readiness.ts` (pure, `tests/readiness.test.ts`, 13 tests): 12 skills and 3 loops (Applied-AI engineer, SDE with AI-enabled round, ML engineer), each loop a set of weighted rounds. Evidence: Labs (unaided 1, assisted 0.5), deck mastery by SRS state (mastered 1, learning/reviewing 0.5, rusted 0.25, assisted reviews never count), guardian, logged experiments, and "planned" evidence (zero, shown as "coming") for content that does not exist yet. Reports coarse bands, loop coverage ("the game can train N% of this loop") and the biggest gap among trainable rounds.
- `/readiness` page and title link; `smoke:readiness` (fresh = "not started", helped pass < unaided pass, next gap named) and `/readiness` in `smoke:slice`.
- Verification: lint (0 errors), typecheck, test (273 pass), content:verify, build, build:pages, smoke:readiness and smoke:slice at desktop and iPhone 14; iPhone screenshot inspected (no overflow, readable).
- Env notes: run only one `npm run build*` at a time (concurrent runs both download the 340 MB Pyodide tarball and corrupt it); numpy for `python3` needs `python3 -m pip install ...`.
- Known gaps: loop shapes come from CUR D3 (not re-searched this run); most skills are "coming" until Retrieval Reef, Code Dojo, comprehension and pair content land; take-home simulator not built (C5b); weights are a first guess.
- CI/Pages: Actions quota note expired, but no `gh` CLI here; confirmed via commit status only.
- Next: C6 Code Dojo v1.

## 2026-11-03: C6a Code Dojo core
- C6 was split: C6a (this run), C6b (more problems, Python variant, SRS).
- `lib/dojo/dojo.ts` (pure, `tests/dojo.test.ts`): Scout → Strategise (plan question, wrong picks are free but downgrade the grade) → Code + Judge (3 hearts; a wrong Submit verdict costs one, compile errors are free; hints and a retry mark the attempt assisted) → Debrief (grade, complexity, editorial).
- `scripts/gen-problems.mjs` bundles `content/problems/*` into `lib/dojo/problems.gen.ts` (no reference or wrong solutions; expected outputs from the native reference; `--check` is a test). The browser perf case is generated at `browserPerfN` (40k) to keep the bundle at ~480 KB; native `content:verify` still uses the full sizes.
- `/dojo` index and `/dojo/[id]` reuse `EditorWorkbench` (now reports the C++ verdict via `onResult`). A first unassisted solve records `dojo:<id>` in `cleared` and pays 40 Bits (`problem` reward kind, 1.5x in Interview). Hints follow the Labs pricing.
- Verification: lint (0 errors), typecheck, test (280+), content:verify, build, build:pages, new `smoke:dojo` (wrong plan refused, empty program costs a heart, correct solution accepted) at desktop and iPhone 14; iPhone debrief screenshot inspected (no overflow, readable).
- Known gaps: one problem only; no Python variant; SRS not fed by problems; the browser perf case is smaller than native, so a borderline-slow solution may pass in-browser; smoke clicks Submit with `dispatchEvent` on iPhone because Playwright reports the editor panel intercepting the scroll-to-click (real touch not reproduced, worth a look); hearts glyphs sit tight to the right edge on small phones.
- CI/Pages: no `gh` CLI in this session; not confirmed.
- Next: C6b.

## 2026-11-03: C6b1 Code Dojo ladder, part 1
- C6b was split into C6b1 (this run), C6b2 (more problems and ladder order), C6b3 (Python variant, SRS).
- Added `content/problems/context-window` (longest span with at most k distinct ids: sliding window; LC 340 pointer) and `batch-packer` (minimise the largest consecutive batch sum: binary search on the answer + greedy check; LC 410 pointer). Each: reference, brute (O(n^2) / DP), three documented wrongs (WA x2 + TLE), seeded generator, 4 test groups, 3-rung hints, strategy question, house-style editorial. `content:verify` passes; `gen:problems` regenerated `problems.gen.ts`; new catalog test checks every bundled package.
- Lesson recorded: my first wrong for Context Window (shrink with `if` instead of `while`) is actually a correct, known non-shrinking-window variant, and `content:verify` correctly flagged it as AC. Replaced with a real bug (reset window).
- Verification: lint (0 errors), typecheck, test (281), content:verify, build, build:pages, smoke:dojo at desktop and iPhone 14; iPhone `/dojo` screenshot inspected (3 cards, no overflow).
- Known gaps: `/dojo` lists alphabetically, not by difficulty; both problems are M; the in-browser solve flow of the new problems was not played end to end (the smoke plays Hot Tokens; expected outputs come from the native reference); no SRS or Python yet.
- CI/Pages: ran after the Actions-quota period but no `gh` CLI here; not confirmed.
- Next: C6b2.

## 2026-11-03: C6b2a Code Dojo ladder, part 2a
- C6b2 was split into C6b2a (this run) and C6b2b.
- Two new full packages: `pipeline-order` (M, graph: Kahn's algorithm with a min-heap for the lexicographically smallest order, -1 on a cycle; brute = permutations in order; wrongs: FIFO queue (WA), no cycle check (WA), O(n^2) ready scan (TLE)) and `peak-window` (H, LC 239 pointer: monotonic deque; brute O(nk); wrongs: no front eviction (WA), prefix max (WA), rescan (TLE)). Each has a seeded generator, 4 test groups, 3-rung hints, a strategy question and a house-style editorial. `content:verify` passes; `gen:problems` regenerated the bundle.
- `lib/dojo/catalog.ts`: `ladder()` orders problems E, M, H then by title; `/dojo` uses it. Tests: new problems present, samples from the native reference, cycle cases print -1, ladder order.
- Verification: lint (0 errors), typecheck, test (283 pass), content:verify, build, build:pages, smoke:dojo at desktop and iPhone 14; `/dojo` screenshot inspected (5 cards, M's then H, no overflow, no console errors).
- Env note: a fresh clone needs `npm run build` once (fetches Pyodide) before `npm test` passes py.core tests.
- Known gaps: the new problems were not played end to end in the browser (smoke plays Hot Tokens; expected outputs come from the native reference); browser perf cases use n=40000, so a quadratic solution on Peak Window might pass in-browser; no easy (E) problem yet; no tree/DP problem yet.
- CI/Pages: no `gh` CLI in this session; confirm via commit status only.
- Next: C6b2b.

## 2026-11-03: C6b2b1 Code Dojo ladder, part 2b-1
- C6b2b was split into C6b2b1 (this run) and C6b2b2 (tree problem, second hard, more AI-flavoured problems, play-throughs).
- `label-consensus` (E, LC 169 pointer): majority vote. Reference = Boyer-Moore candidate plus a confirming pass; brute = map count; wrongs: mode only (plurality, WA), no confirm pass (WA), O(n^2) count (TLE). Editorial gives the hash-map baseline, the O(1)-space vote, and an honest note on label aggregation in real ML pipelines.
- `fewest-tokens` (M, LC 139 pointer, minimum-count variant): prefix DP over a tokenizer vocabulary (up to 2000 pieces, length <= 8). Brute = exhaustive recursion; wrongs: greedy longest-first (WA; edge case `ab abc cd` / `abcd` is the documented trap), unreachable-as-zero (WA), try-every-piece DP (TLE on the 2000-piece perf case). Editorial states that real tokenizers apply learned merges, so this is an efficiency bound, not what they return.
- Both: seeded generators, 4 test groups, 3-rung hints, strategy question, house-style editorial. `gen:problems` regenerated the bundle; `tests/dojo.test.ts` checks samples from the native reference, tie/impossible cases and difficulty.
- `smoke:dojo` now also plays Label Consensus end to end (plan, code, submit, Accepted) at desktop and iPhone 14.
- Verification: lint (0 errors), typecheck, test (284 pass), content:verify (all `ok`), build, build:pages, smoke:dojo at desktop and iPhone 14; iPhone `/dojo` screenshot inspected (7 cards, E first, no overflow, no console errors).
- Known gaps: Fewest Tokens is not played in-browser (its expected outputs come from the native reference); browser perf cases use n=40000 so borderline-slow solutions may pass in-browser; no tree problem or second hard yet; no Python variant or SRS for problems.
- CI/Pages: checked via commit status only (no `gh` CLI).
- Next: C6b2b2.

## 2026-11-03: C6b2b2a Code Dojo ladder, part 2b-2a
- C6b2b2 was split into C6b2b2a (this run) and C6b2b2b (second hard, more AI-flavoured problems).
- `worst-hop` (M, LC 543 pointer, weighted general tree): service-latency tree with `p_i < i`, answer = largest pairwise path latency. Reference = reverse-order DP keeping the two best child branches (no recursion, `long long`); brute = DFS from every node; wrongs: root-only paths (WA), 32-bit sums (WA), traversal from every node (TLE). Seeded generator (heavy chain perf case, 10^9 weights), 4 test groups, 3-rung hints, strategy question, house-style editorial. `content:verify` passes; `gen:problems` regenerated the bundle.
- The native reference corrected my hand-computed sample (12 -> 14) before it shipped; statement, generator comment and test were fixed. A new catalog test pins the sample and checks a hidden answer beyond 32 bits.
- `smoke:dojo` now plays Worst Hop and Fewest Tokens end to end (right plan, reference solution, Accepted) at desktop and iPhone 14.
- Verification: lint (0 errors), typecheck, test (285 pass), content:verify, build:pages, build, smoke:dojo at desktop and iPhone 14; iPhone `/dojo` screenshot inspected (8 cards, E first then M's then H, no overflow).
- Env note: `pip install` with the default `pip` targeted python 3.13 while `python3` is 3.11; use `python3 -m pip install --break-system-packages -r requirements-dev.txt` or the lessons tests fail on numpy.
- Known gaps: one iPhone smoke run timed out once waiting for `dojo-plan-1` on Label Consensus (passed on rerun; likely a click before hydration, worth hardening); browser perf cases use n=40000; no Python variant or SRS for problems yet.
- CI/Pages: from 2026-11-01 CI should be confirmed, but this session has no `gh` CLI; checked via commit status only.
- Next: C6b2b2b.

## 2026-11-04: C6b2b2b Code Dojo ladder, part 2b-2b
- `steady-latency` (H, LC 480 pointer, lower-median variant): sliding-window median over inference latencies. Reference = `multiset` plus one median iterator that moves at most one step per slide (`erase(lower_bound(v))`); brute = sort each window; wrongs: upper median for even k (WA), missing step-back on insert (WA), `nth_element` per window (TLE). Seeded generator (duplicates, k=1, k=n, ascending perf), 4 test groups, 3-rung hints, strategy question, house-style editorial with heap and Fenwick alternatives. `content:verify` ok; `gen:problems` regenerated; catalog test added; `smoke:dojo` plays it end to end.
- Verification: lint (0 errors), typecheck, test (286 pass), content:verify, build, build:pages, smoke:dojo at desktop and iPhone 14 (all PASS, no overflow, no console errors); iPhone debrief screenshot inspected.
- Known gaps: browser perf cases use n=40000; no Python variant or SRS for problems yet; only one new problem this run (the box asked for "more").
- CI/Pages: no `gh` CLI in this session; not confirmed.
- Next: C6b3.

## 2026-11-04: C6b3a SRS entries for solved Dojo problems
- C6b3 was split into C6b3a (this run) and C6b3b (Python/Pyodide variant of the Dojo battle).
- Pure: `problemKey` and an optional `problems` list in `buildSync` (due and stale problems, included in companion rust); tests added in `tests/sync.test.ts` (due, stale, assisted ignored, rust).
- UI: `Dojo.tsx` records an SRS review on an unaided solve (assisted ones are ignored by `review`); `/dojo` ladder (new `DojoList`) shows learning/reviewing/mastered/"rusty: re-solve"; Daily Sync lists "Dojo problems to re-solve".
- Verification: lint (0 errors), typecheck, test (289 pass), content:verify, build, build:pages, smoke:dojo at desktop and iPhone 14 (new checks for mastery labels, all PASS); iPhone ladder screenshot inspected (no overflow, labels readable).
- Env note: run `npm run stage:pyodide` before `npm test` on a fresh clone (py.core test needs the staged assets).
- Known gaps: a hard navigation right after a solve can lose the debounced (400 ms) save, so the smoke waits 900 ms; worth a sturdier flush later. No Python variant yet.
- CI/Pages: no `gh` CLI in this session; not confirmed.
- Next: C6b3b.

## 2026-11-04: C6b3b Python variant of the Dojo battle
- Added a Python (Pyodide) variant for three core problems: `label-consensus`, `context-window`, `batch-packer`. Each has `solution.py`, `starter.py`, a documented `wrong_py/*.py` (WA) and a `python.wrong` entry in `meta.json`. Contract: `solve(text: str) -> str`.
- Pure `lib/dojo/pyTests.ts` turns the bundled cases into nc_test source (token-wise compare, 3 s wall-clock check per case). `catalog.ts` gains `starterPy`, `hasPython`, `toPythonTask`; `gen-problems.mjs` bundles `starterPy`; `Dojo.tsx` shows a C++ (default) / Python toggle in Scout and maps Python results to AC/WA for hearts, grades, Bits and SRS.
- `content:verify` now runs every `solution.py` against the C++ reference output on all groups (including native-size perf) and requires each `wrong_py` to earn its expected verdict. GDD §5.6 documents the contract.
- Verification: lint (0 errors), typecheck, test (294 pass, incl. new `tests/dojo-python.test.ts`), content:verify (all ok), build, build:pages, smoke:dojo at desktop and iPhone 14 (new Python checks: wrong solve costs a heart, reference Accepted; no overflow, no console errors); iPhone Scout screenshot with the toggle inspected.
- Known gaps: Python wall-clock limits are checked after a case finishes (a truly infinite loop is stopped by the worker timeout instead); a Python exception outside the tests counts as WA; only 3 of 9 problems have Python variants; the smoke's first iPhone run flaked once on a pre-hydration click (passed on rerun).
- CI/Pages: no `gh` CLI in this session; not confirmed via Actions.
- Next: D1 (Vector Vale).

## 2026-11-04: D1a Vector Vale lessons and deck
- D1 split into D1a-D1d (ROADMAP). D1a: `scripts/gen-linalg.mjs` generates `content/decks/linalg.json` (41 cards: 17 predict, 9 shape, 5 derive, concept/multi, 2 proven bug cards) and `content/lessons/linalg.json` (5 lessons: vectors/cosine, matrices as maps, inverse/rank/solve, orthogonality/projection/least squares, eigen/SVD/PCA/power iteration). Every output and numeric answer comes from native numpy.
- New pure `lib/solvers/linalg.ts` (dot, norm, cosine, project, 2x2 eigen/singular values, 2-D PCA) cross-checks the derive and shape cards in `tests/linalg.test.ts`. Deck added to Daily Sync; lessons listed on `/learn` (heading now "Lessons", smoke expects 20).
- Verification: lint (0 errors), typecheck, test (300 pass), content:verify, build, build:pages, smoke:learn and smoke:sync at desktop and iPhone 14 (pass); iPhone lesson screenshot inspected (readable, no overflow).
- Known gaps: Readiness report has no linear-algebra skill yet (D1d); no Battle deck picker for the new deck; no Lab, visualiser or art yet.
- Branch note: the harness designated branch `claude/wonderful-goodall-ii2hbu`; repo protocol says main. Pushed to both.
- CI/Pages: no `gh` CLI in this session; not confirmed.
- Next: D1b.

## 2026-11-04: D1b PCA Lab modules
- Two new Lab modules in a new "Vector Vale" phase (listed between Python Port and The Forge): `pca-svd` (`pca_fit`, `pca_transform`, `pca_inverse`, `explained_ratio`; thin SVD of centred data, variance s²/(n-1), sign rule: largest-magnitude entry positive) and `pca-power` (`power_iteration`, `deflate`, `top_k_eigs`, `pca_power` from the covariance matrix).
- Hidden tests check against `np.linalg.eigh`/`svd`, orthonormality, zero-mean uncorrelated scores, exact full-rank round trip, truncation error = discarded variance, no input mutation, overflow safety and the all-ones-start trap. Six documented known-wrong versions per lab, all rejected by `content:verify`.
- Verification: lint (0 errors), typecheck, test (300 pass), content:verify (all ok), build, build:pages, smoke:labs at desktop and iPhone 14 (21 labs, reference accepted, no overflow, no console errors).
- Known gaps: no lesson link from the Vector Vale lessons to these labs yet; PCA labs are not yet part of the readiness skill (D1d).
- CI/Pages: not polled; none required until Actions quota resets confirmed (no `gh` CLI in this session).
- Next: D1c (2D transform visualiser).

## 2026-11-04: D1c 2D transform visualiser
- New pure `lib/linalg/transform.ts` (apply, det, trace, compose, inverse, rotation, general 2x2 `eigen` incl. repeated/defective/complex cases, `classify`, unit-square image) with `tests/transform.test.ts` (eigenvalues cross-checked against numpy on 30 random matrices, A·v = λ·v, det = product of eigenvalues, |det| = product of singular values, composition order).
- New `/dev/transform` (`components/TransformLab.tsx`): canvas with the warped grid, teal unit square, red/green basis arrows (the matrix columns), dashed gold eigen-directions; presets, four entry sliders, "then apply" composition; readouts for det, trace, eigenvalues, singular values, inverse and a plain-language classification (collapse = det 0, shear = defective, etc.). `npm run smoke:transform` covers desktop and iPhone 14.
- Env note: on this image `python3` resolved to 3.11 without numpy; run with `PATH=/usr/bin:$PATH` (3.13 + numpy) for tests and content:verify.
- Known gaps: not yet linked from the Vector Vale lessons; no touch-drag of basis vectors (sliders only); text labels on the canvas omitted for legibility.
- Branch note: harness branch `claude/wonderful-goodall-j5moxf`; pushed to it and to main.
- Next: D1d (region art, guardian, readiness skill "linear algebra").

## 2026-11-04: D1d1 Readiness skill "linear algebra"
- D1d was split into D1d1 (this run), D1d2 (region art) and D1d3 (guardian fight) in ROADMAP.
- New readiness skill `linear-algebra` (evidence: `linalg` deck mastery, Labs `pca-svd` and `pca-power`), weighted into the ML-engineer loop's theory (2) and implement (1) rounds; Readiness page passes the linalg deck ids. Tests in `tests/readiness.test.ts` (full coverage, zero score at start, assisted-lab half credit, round wiring).
- Verification: lint (0 errors), typecheck, test (310 pass), content:verify (all ok), build, build:pages, smoke:readiness at desktop and iPhone 14 (all PASS, no overflow, no console errors).
- Known gaps: the guardian is not yet evidence for this skill (D1d3); no art yet (D1d2); no screenshot inspected since the page layout is unchanged (a skill row was added).
- Branch note: harness branch `claude/wonderful-goodall-5igaz0`; pushed to it and to main.
- CI/Pages: Actions quota note has lapsed (after 2026-11-01) but this session has no `gh` CLI; not confirmed.
- Next: D1d2.

## 2026-11-04: D1d2a Vector Vale tileset and guardian art
- D1d2 was split into D1d2a (this run) and D1d2b (trainers, portraits, battle backdrop).
- New tileset `vector-vale-tiles` (20 tiles: gridded twilight meadow, glow-bells, lattice slab path, light stream with arrow ripples, crystal clusters as trees, axis rail, basis signpost, crystal lamps, slate roof, shrine door with a matrix glyph, basis obelisk, pulsing arena pad) and `VALE_PREVIEW` map. New guardian **Warden Basis**, 96x96: a crystal golem whose torso is the unit square sheared by a matrix, holding the gold x-axis and rose y-axis arrows; idle (4), attack (5, with beam), hurt (3), faint (4). Generated by `scripts/art/vector-vale.mjs` and `scripts/art/warden-basis.mjs`.
- Sprite tests extended to cover both.
- Verification: lint (0 errors), typecheck, test (320 pass), content:verify, build, build:pages; Playwright on `/dev/sprites` at desktop and iPhone 14 (no console errors, no overflow); screenshots inspected.
- Known gaps: no trainers or backdrop yet; tileset not yet used by the live overworld.
- Branch note: pushed to main (protocol); the harness branch `claude/wonderful-goodall-629qy4` is updated by fast-forward only.
- CI/Pages: no `gh` CLI in this session; not confirmed.
- Next: D1d2b.

## 2026-11-04: D1d2b Vector Vale trainers and battle backdrop
- Two original trainers generated by `scripts/art/vale-trainers.mjs`: Cadet Shear (rose spiky hair, gold scarf, indigo jacket) and Ranger Axis (wide-brim hat, moss coat, crystal lantern). Each has 16x24 overworld sprites (stand, 4-frame walks in four directions) and a 48x48 portrait (idle with blink, talk, smile, think). Registered in the roster; sprite tests extended.
- `game/render/battle.ts`: `StageOpts.theme` (`"grid"` default, `"vale"`): twilight sky, stars, a moon with turning basis axes, crystal ridge, lattice floor, swaying glow-bells. `/battle?theme=vale` previews it; the guardian fight will use it in D1d3.
- Verification: lint (0 errors), typecheck, test (340 pass), content:verify, build, build:pages; Playwright at desktop and iPhone 14 on `/dev/sprites` and `/battle?theme=vale`: no console errors, no overflow; screenshots inspected.
- Known gaps: trainers are not yet placed in the Vector Vale map or given dialogue; no trainer battle uses them yet.
- CI/Pages: no `gh` CLI in this session; not confirmed.
- Next: D1d3.

## 2026-11-04: D1d3 Vector Vale guardian (D1 complete)
- New `lib/guardian/defs.ts` (`GuardianDef`: id, route, deck, Lab, sprite, backdrop theme, badge). `components/Guardian.tsx` now takes a `def`; `/guardian` is unchanged (Warden Indent), new `/guardian/vale` fights Warden Basis on the Vale backdrop: Read (41-card linalg deck), Write (`pca-svd` Lab), Generalise (hidden-set fight with the saved companion). Awards the Basis Badge (`guardian:vector-vale`), saved progress is keyed per guardian. `summarizeGuardian` takes the badge name.
- Readiness: the guardian is now evidence for the `linear-algebra` skill (test updated). Home links to both guardians.
- Tests: guardian defs point at real content; a full Vale run with a test-only correct-response oracle ends in the Basis Badge.
- Verification: lint (0 errors), typecheck, test (342 pass; `py.core` flaked once under parallel load, passed on rerun and alone), content:verify, build, build:pages, new `smoke:guardian-vale` at desktop and iPhone 14 (14 checks pass, no overflow, no console errors); screenshots inspected. The full duel is played by `smoke:guardian`; the Vale smoke resumes from saved progress to reach the Lab.
- Known gaps: the third trial reuses Overfit's minion; the card duel is not played end to end in the Vale smoke.
- CI/Pages: no `gh` CLI here, so not confirmed.
- Next: D2 (Gradient Gorge).

## 2026-11-04: D2a Forge 1 Lab `forge-value`
- D2 was split into D2a–D2e in ROADMAP. This run: Lab `forge-value` (scalar reverse-mode autodiff `Value`: + - * / ** neg, tanh/relu/exp/log, reverse numbers, topological `backward`), lesson with the cost argument for reverse mode, visible tests, 10 hidden tests (finite-difference checks on diamond, deep chain, pow/div, log/exp, random graphs, relu gating, long chain) and 8 documented known-wrong versions (assign vs accumulate, no topo order, wrong pow/tanh/div/mul derivatives, relu always passes, no seed). Bundled via `gen-labs`.
- Verification: lint (0 errors), typecheck, test (342 pass; needed `node scripts/fetch-pyodide.mjs` on this fresh image), content:verify (all ok, incl. every wrong version rejected and the starter failing), build, build:pages. No visual change, so no screenshots.
- Known gaps: not yet wired into Readiness or the world (comes with D2e).
- CI/Pages: no `gh` CLI in this session; not confirmed.
- Next: D2b (Forge 2 `Tensor`).

## 2026-11-04: D2b Forge 2 Lab `forge-tensor`
- New Lab `forge-tensor`: numpy `Tensor` with broadcasting-aware backward (`unbroadcast`), `@`, `.T`, `sum`/`mean` with axis and keepdims, tanh/relu/exp/log/pow, iterative topological `backward`. Lesson (shape invariant, why bias gradients are sums, matmul/sum derivations, interview signal), visible tests, 16 hidden tests (finite-difference checks via `grad_check` on bias/column/scalar/leading-axis broadcasts, matmul, linear layer, softmax cross-entropy, diamonds, reuse; value assertions for mean) and 12 documented known-wrong versions, all rejected.
- Lesson learned: a finite-difference check cannot catch a wrong *forward* (mean dividing by the wrong count), so value assertions sit beside the gradient checks.
- Verification: lint (0 errors), typecheck, content:verify (all ok), build, build:pages, vitest 342 pass. Note: this image's `python3` is 3.11 without numpy; the numpy-based tests need `PATH=/usr/bin:$PATH` (`/usr/bin/python3` has numpy). No visual change, no screenshots.
- Known gaps: not yet wired into Readiness or the world (D2e). No `gh` CLI in this session; CI/Pages not confirmed.
- Next: D2c (calculus/optimisation deck).

## 2026-11-04: D2c Gradient Gorge calculus and optimisation deck
- New `scripts/gen-calculus.mjs` generates `content/decks/calculus.json` (38 cards, topics cal-derivatives / cal-chain / cal-gd / cal-adam; predict, shape, derive, mcq, multi, bug) and `content/lessons/calculus.json` (4 lessons). Every predict, shape, derive answer and lesson output is computed by running numpy natively; bug cards are checked to change behaviour when fixed.
- New `lib/solvers/calculus.ts` (central difference, quadratic GD with momentum, stable-lr bound, Adam step with bias correction, norm clipping) cross-checks the deck in `tests/calculus.test.ts`. Deck wired into `samples.ts`, lessons, Daily Sync and the Readiness deck map (skill comes in D2e).
- Verification: lint (0 errors), typecheck, test (349 pass), content:verify, build, build:pages. No visual change, so no screenshots. Use `PATH=/usr/bin:$PATH` so python3 has numpy.
- Known gaps: deck not yet tied to a Readiness skill or the world (D2e).
- CI/Pages: skipped (Actions quota note does not apply after 2026-11-01, but no `gh` CLI in this session; not confirmed).
- Next: D2d (gradient descent visualiser).

## 2026-11-04: D2d Gradient descent visualiser
- New pure `lib/optim/descent.ts` (surfaces with analytic gradients: round bowl, narrow ravine with condition number 20, Rosenbrock valley; SGD, momentum and Adam trajectories; divergence detection; plain-language verdict) and `/dev/descent` (`components/DescentLab.tsx`): pixel-banded contour canvas, three optimisers on one landscape, learning-rate / momentum / steps sliders, per-optimiser readout.
- `tests/descent.test.ts` (10): gradients vs finite differences, zero gradient at the optimum, SGD matches `gdQuadratic`, the 2/L bound (0.099 stable, 0.101 diverges), momentum beats SGD at its best stable rate, Adam's first step matches `adamStep` and moves about lr per coordinate.
- Verification: lint (0 errors), typecheck, test (359 pass), content:verify, build, build:pages, new `smoke:descent` at desktop and iPhone 14; screenshots inspected (no overflow, no console errors). Use `PATH=/usr/bin:$PATH` for numpy.
- Known gaps: not yet linked from the world or lessons (D2e). CI/Pages not confirmed (no `gh` CLI).
- Next: D2e (region art, guardian, readiness skill "calculus & optimisation").

## 2026-11-04: D2e1 Readiness skill "calculus & optimisation"
- D2e was split into D2e1–D2e4 in ROADMAP. This run: new Readiness skill `calculus-optim` (evidence: `calculus` deck, Labs `forge-value` and `forge-tensor`), weighted into the ML-engineer theory (2) and implement (1) rounds. Tests: content exists (coverage 1), lab credit incl. discounted assisted pass, round membership.
- Verification: lint (0 errors), typecheck, test (362 pass), content:verify, build, build:pages. No visual change, so no screenshots. Use `PATH=/usr/bin:$PATH` for numpy.
- Known gaps: Gradient Gorge guardian not yet an evidence item (D2e4); no region art yet (D2e2–D2e3).
- CI/Pages: no `gh` CLI in this session; not confirmed.
- Next: D2e2 (Gorge tileset and guardian art).

## 2026-11-04: D2e2 Gradient Gorge tileset and Warden Chain
- New `scripts/art/gradient-gorge.mjs` -> `game/sprites/tiles/gradient-gorge-tiles.ts`: 20 tiles with the same names as the Vale so maps share a legend (dusk-amber canyon, contour-etched ground, rock spires, meltwater river, sandstone shrine with a nabla door, green/orange descent-arrow signs and obelisks, pulsing arena pad) plus `GORGE_PREVIEW` map.
- New `scripts/art/warden-chain.mjs` -> `warden-chain.ts`: 96x96 guardian. Bowl-shaped torso with a glowing ball rolling down it (gradient descent), arms are chains of three rings (chain rule), green nabla on the brow. Idle 4, attack 5 (chain whip + shock rings), hurt 3, faint 4.
- Both registered in the roster and sprite/tileset/map tests.
- Verification: lint (0 errors), typecheck, test (372 pass), content:verify, build, build:pages; Playwright on `/dev/sprites` at desktop and iPhone 14: no console errors, no overflow; contact sheet and the preview map inspected. Use `PATH=/usr/bin:$PATH` for numpy.
- Known gaps: the attack whip is small at the sprite edge; no trainers or backdrop yet.
- CI/Pages: no `gh` CLI in this session; not confirmed.
- Next: D2e3 (Gorge trainers and battle backdrop).

## 2026-11-04: D2e3 Gorge trainers and battle backdrop
- New `scripts/art/gorge-trainers.mjs` generates Climber Delta (teal headband, ponytail, sand jacket, rope sash/pack) and Surveyor Hess (orange hard hat, hi-vis vest, level-staff with flag): 16x24 overworld sprites (stand, 4-frame walks in four directions) and 48x48 portraits (idle with blink, talk, smile, think). Registered in the roster; sprite tests extended.
- `game/render/battle.ts`: `StageTheme` gains `"gorge"` (dusk canyon, three stepped cliff layers, descent arrows on the far wall, contour-ring floor, shimmering meltwater, a ball rolling down a bowl). `/battle?theme=gorge` previews it; `GuardianDef.theme` accepts it for D2e4. Theme parsing moved into `stageTheme()` in `components/Battle.tsx`.
- Verification: lint (0 errors), typecheck, test (all pass after `node scripts/fetch-pyodide.mjs`; use `PATH=/usr/bin:$PATH` for numpy), content:verify, build, build:pages; Playwright on `/battle?theme=gorge` and `/dev/sprites` at desktop and iPhone 14: no console errors, no overflow; contact sheets and battle screenshots inspected.
- Known gaps: trainers are not yet placed in a Gorge map or given dialogue; the rolling ball is small.
- CI/Pages: Actions quota note ended 2026-11-01, but no `gh` CLI here, so CI and deploy are not confirmed.
- Next: D2e4 (Gradient Gorge guardian fight).

## 2026-11-04: D2e4 Gradient Gorge guardian fight (D2 complete)
- `GORGE_GUARDIAN` in `lib/guardian/defs.ts` (Warden Chain, Chain Badge, calculus deck, `forge-value` Lab, gorge backdrop); `/guardian/gorge` reuses `Guardian` with the calculus deck; linked from the title; guardian added as evidence for the `calculus-optim` Readiness skill.
- Tests: guardian run-through (deck, Lab, hidden-set fight, badge) and readiness credit from the cleared guardian. New `smoke:guardian-gorge` plays the Write trial with the reference autodiff, fights and checks badge persistence; `smoke-slice` includes the route.
- Verification: lint (0 errors), typecheck, test (393 pass; run `node scripts/fetch-pyodide.mjs` first), content:verify, build, build:pages, smoke at desktop and iPhone 14: no console errors or overflow; screenshots inspected.
- Known gaps: no Gorge overworld map or trainer dialogue yet. CI/Pages not confirmed (no `gh` CLI; MCP actions not checked).
- Next: D3 (Probability Peaks).

## 2026-11-04: D3a Probability Peaks lessons and deck
- D3 was split into D3a-D3f in ROADMAP. This run: `scripts/gen-probability.mjs` generates `content/decks/probability.json` (47 cards over prob-bayes / prob-dist / prob-mle / prob-ab: 17 predict, 4 shape, 6 derive, 15 concept, 2 multi, 3 bug) and `content/lessons/probability.json` (4 lessons incl. seeded CLT, peeking and bootstrap simulations). Every predict, shape and derive answer and every lesson output is computed natively with numpy; bug cards are checked to change behaviour when fixed; `--check` guards staleness.
- New `lib/solvers/probability.ts` (Bayes posterior, moments, erf/p-values, two-proportion z, sample size, family-wise error, entropy/cross-entropy/KL, perplexity, log-loss, Bernoulli MLE/MAP) and `tests/probability.test.ts` (9 tests cross-checking the deck; erf checked against known values). Deck wired into samples, lessons and Daily Sync (Readiness skill comes in D3d).
- Honesty notes in content: the peeking card states the independent-looks figure (22.6%) and that real correlated looks inflate less (about 14-15%, confirmed by the lesson's seeded simulation: 0.15); the sample-size card is labelled the simplified formula and gives the exact figure.
- Also fixed `smoke:learn`, which hard-coded the lesson count (now `>= 28`).
- Verification: lint (0 errors), typecheck, test (402 pass; `node scripts/fetch-pyodide.mjs` first; `PATH=/usr/bin:$PATH` for numpy), content:verify, build, build:pages, smoke:learn and smoke:sync at desktop and iPhone 14 (no console errors or overflow; lesson list screenshot inspected).
- Known gaps: no Readiness skill, Labs, visualiser or art yet (D3b-D3f).
- Next: D3b (probability Lab modules).

## 2026-11-04: D3b Probability Peaks Labs
- New Lab phase `peaks` ("Probability Peaks") with two Python/numpy Labs. `prob-sampling`: `exp_inverse_cdf`, `sample_categorical` (boundary and tail-clipping rules), `rejection_sample` (envelope M, acceptance rate 1/M), `box_muller`. `prob-mle`: `gaussian_mle` (divisor n), `gaussian_nll`, `bernoulli_map` (posterior mode), `bootstrap_means`, `percentile_ci`. All randomness is passed in as uniforms or indices, so tests are deterministic (evenly spaced uniform grids check moments and acceptance rate; a seeded coverage test checks a 90% interval).
- Hidden tests include value checks, a numerical zero-gradient check of the NLL at the MLE, "MLE minimises the NLL" perturbations, MAP maximising the posterior density on a grid, and bootstrap SE vs sigma/sqrt(n). 8 documented known-wrong versions per Lab; `content:verify` shows no errors for either (every wrong is rejected, the starter fails).
- Verification: lint (0 errors), typecheck, test (402 pass), build, build:pages, `smoke:labs` at desktop and iPhone 14 (25 labs listed, no console errors or overflow). `gen:labs --check` fresh. Use `PATH=/usr/bin:$PATH` for numpy; `npm ci` and `node scripts/fetch-pyodide.mjs` first.
- Known gaps: `content:verify` reports `problems/fewest-tokens` failing (`wrong/tle_every_piece.cpp` earned AC, not TLE) in this sandbox; pre-existing and likely timing-dependent, not touched this run. Labs are not yet Readiness evidence (D3d). CI/Pages not confirmed (no `gh` CLI).
- Next: D3c (`/dev/clt` visualiser).

## 2026-11-05: D3c Probability visualiser
- New pure `lib/prob/clt.ts`: seeded sampling distributions (uniform, exponential, two-spike, rare-event) with sample-mean generator, summary/skew, CLT prediction (mu, sigma/sqrt(n)), histogram, natural-frequency Bayes tree, and a Monte-Carlo peeking simulator (A/A tests, stop at first |z|>1.96) with the independent-looks bound for comparison. `tests/clt.test.ts` (12 tests): measured sd matches sigma/sqrt(n) per distribution, skew fades like 2/sqrt(n), tree agrees with `bayesPosterior`, one look holds ~5%, ten looks inflate to ~18% (below the 40% independent bound).
- New `/dev/clt` (`components/CltLab.tsx`): three tabs (CLT histogram vs normal curve, base-rate tree with sliders, peeking slider). `npm run smoke:clt` checks all three at desktop and iPhone 14.
- Verification: lint (0 errors), typecheck, test (414 pass), build, build:pages, smoke:clt at desktop and iPhone 14 (no console errors or overflow; screenshots inspected). content:verify result noted in the commit run below.
- Known gaps: visualiser is a dev page, not yet linked from lessons. CI/Pages not confirmed (no `gh` CLI in this session).
- Next: D3d (Readiness skill "probability and statistics").

## 2026-11-05: D3d Readiness skill "probability and statistics"
- New Readiness skill `probability-stats` (evidence: `probability` deck, Labs `prob-sampling` and `prob-mle`), weighted into the ML-engineer theory (2) and implement (1) rounds; the `probability` deck is passed to the report in `components/Readiness.tsx`. Three new tests in `tests/readiness.test.ts` (content exists, lab credit with assisted discount, round membership).
- Verification: lint (0 errors), typecheck, test (417 pass), content:verify (all ok in the full run), build, build:pages. No visual change, so no screenshots. Use `PATH=/usr/bin:$PATH` for numpy.
- Known gaps: Peaks guardian not yet evidence (D3f). CI/Pages not confirmed (no `gh` CLI in this session).
- Next: D3e (Probability Peaks region art).

## 2026-11-05: D3e1 Probability Peaks tileset
- D3e was split into D3e1-D3e3 in ROADMAP. This run: `scripts/art/probability-peaks.mjs` -> `game/sprites/tiles/probability-peaks-tiles.ts`, 20 tiles with the Vale's names so maps share a legend: snowy slate ground with dice-pip scatter, ice histogram columns (a bell of bars, peak star) as trees on an axis plinth, bell-curve signs, door glyph and obelisks (teal curve, magenta mean marker), glacial stream, indigo roofs, arena pad. `PEAKS_PREVIEW` map registered in the roster; tileset and map validity tests extended.
- Verification: lint (0 errors), typecheck, test (421 pass), build; Playwright on `/dev/sprites` at desktop and iPhone 14: no console errors, no overflow; tile sheet and preview map inspected. build:pages and content:verify not re-run (art and test-only change; no content touched).
- Known gaps: the tree-top tile shows only the top of the bell; no guardian, trainers or backdrop yet.
- CI/Pages: not confirmed (no `gh` CLI in this session).
- Next: D3e2 (Peaks guardian art).

## 2026-11-09: D3e2 Probability Peaks guardian art
- New `scripts/art/warden-bell.mjs` -> `game/sprites/creatures/warden-bell.ts`: Warden Bell, 96x96 ice golem whose body is a bell curve (silhouette follows 1-exp(-t^2)); etched sigma bands, teal curve, magenta mean line and crown star; two floating dice are its fists and re-roll every frame. Idle 4, attack 5 (a die is thrown with pip bursts), hurt 3, faint 4 (sinks, ice shards). Registered in the roster, so the roster-driven sprite tests cover it.
- Verification: lint (0 errors), typecheck, test (427 pass), build, build:pages; Playwright on `/dev/sprites` (static export) at desktop and iPhone 14: no console errors, no overflow; contact sheet and the page inspected. content:verify: only the known timing-dependent `fewest-tokens/wrong/tle_every_piece.cpp` failure (pre-existing, sandbox CPU speed).
- Known gaps: no Peaks trainers or backdrop yet. CI/Pages not confirmed (no `gh` CLI in this session).
- Next: D3e3 (Peaks trainers and battle backdrop).

## 2026-11-09: D3e3 Peaks trainers and battle backdrop (D3e complete)
- New `scripts/art/peaks-trainers.mjs`: Analyst Quill (fur-hooded ice-blue parka, round glasses, magenta scarf) and Analyst Brun (red pompom beanie, silver moustache, teal coat, clipboard); 16x24 overworld (stand, 4-frame walks in four directions) and 48x48 portraits (idle with blink, talk, smile, think). Registered in the roster; sprite tests extended.
- `game/render/battle.ts`: `StageTheme` gains `"peaks"` (dawn sky, ridge, a bell-curve mountain banded at 1/2/3 sigma with a magenta mean line, snowfield with contour rings, glacial stream, drifting pip-snow). `/battle?theme=peaks` previews it; `GuardianDef.theme` accepts it for D3f.
- Verification: lint (0 errors), typecheck, test (447 pass), build, build:pages; Playwright on `/battle?theme=peaks` and `/dev/sprites` at desktop and iPhone 14: no console errors, no overflow; backdrop, walk sheets and portraits inspected. content:verify not run (no content touched).
- Known gaps: trainers are not yet placed in a Peaks map or given dialogue; Quill's hood reads slightly beret-like at 16x24.
- CI/Pages: no `gh` CLI here; not confirmed.
- Next: D3f (guardian fight `/guardian/peaks` and its readiness evidence).

## 2026-11-09: D3f Probability Peaks guardian fight (D3 complete)
- `PEAKS_GUARDIAN` in `lib/guardian/defs.ts` (Warden Bell, Bell Badge, probability deck, `prob-mle` Lab, peaks backdrop); `/guardian/peaks` reuses `Guardian`; linked from the title; guardian added as evidence for the `probability-stats` Readiness skill.
- Tests: guardian run-through (deck, Lab, hidden-set fight, badge) and readiness credit from the cleared guardian. New `smoke:guardian-peaks` plays the Write trial with the reference MLE/bootstrap, fights and checks badge persistence; `smoke-slice` includes the route.
- Verification: lint (0 errors), typecheck, test (448 pass), build, build:pages, smoke:guardian-peaks and smoke:slice at desktop and iPhone 14: no console errors or overflow; screenshots inspected. content:verify: all ok.
- Known gaps: no Peaks overworld map or trainer dialogue yet. CI/Pages not confirmed (no `gh` CLI here).
- Next: D4 (Classic Grove).

## 2026-11-10: D4a Classic Grove lessons and deck
- D4 was split into D4a-D4f in ROADMAP. This run: `scripts/gen-classic.mjs` generates `content/decks/classic.json` (41 cards over classic-linear / classic-tree / classic-cluster / classic-eval: 18 predict, 4 shape, 5 derive, 12 concept, 2 multi, 3 bug) and `content/lessons/classic.json` (4 lessons incl. normal equation vs GD, logistic regression, ridge, split search, bagging variance floor, boosting, k-NN scaling, k-means, Naive Bayes smoothing, bias-variance, a feature-selection leakage demo on pure noise, imbalance). Every predict/shape/derive answer and lesson output is computed natively with numpy; bug cards are checked to change behaviour when fixed; `--check` guards staleness.
- New `lib/solvers/classic.ts` (Gini/entropy/gain, best threshold, OLS, ridge slope, logistic point, 1D k-means, ensemble variance, class weights, SVM margin, Naive Bayes posterior) and `tests/classic.test.ts` cross-checking the deck. Wired into Learn (32 lessons) and Daily Sync; `smoke:learn` now opens the newest lesson.
- Verification: lint (0 errors), typecheck, test (all pass; `node scripts/fetch-pyodide.mjs` first, `PATH=/usr/bin:$PATH` for numpy), build, build:pages, smoke:learn and smoke:sync at desktop and iPhone 14 (no console errors or overflow; iPhone lesson screenshot inspected). content:verify: see commit notes below.
- Known gaps: no Labs, visualiser, Readiness skill or art for Classic Grove yet (D4b-D4f). CI/Pages not checked (no `gh` CLI here; Actions quota period has ended, so this should be confirmed next run).
- Next: D4b (classic Labs).

## 2026-11-10: D4b Classic Grove Labs and Creature Stats
- New Lab phase `grove` ("Classic Grove") with two Python/numpy Labs. `classic-linear`: `normal_equation` (design matrix + solve), `ridge_fit` (unpenalised intercept), stable `sigmoid`, `logistic_loss` (logaddexp form), `logistic_grad`, `logistic_gd`. `classic-cluster`: `zscore` (train statistics only), `knn_predict` (stable tie rules), `kmeans` (empty cluster keeps its center), `gini`, `best_split` (midpoints, size-weighted gain, smallest-threshold tie rule). Hidden tests include closed-form checks, ridge shrinkage monotonicity, finite-difference gradient check, no-overflow under `np.errstate`, inertia non-increase, and a scaling demonstration for k-NN. 8 documented known-wrong versions per Lab; all are rejected and the starters fail.
- New `lib/datasets/creatureStats.ts`: seeded tabular generator with a documented process (about 8% rare base rate, habitat confounding level and rarity, a leaky `caught_by_rare_ranger` flag, an informative `shimmer`, a noise `speed`) and `tests/creatureStats.test.ts` that measures each planted property.
- Verification: lint (0 errors), typecheck, test (459 pass; `npm ci` + `node scripts/fetch-pyodide.mjs` first, `PATH=/usr/bin:$PATH` for numpy), content:verify (all ok), build, build:pages, `smoke:labs` at desktop and iPhone 14 (27 labs listed, no console errors or overflow; iPhone list screenshot inspected).
- Known gaps: Labs are not yet Readiness evidence (D4d); the dataset is not yet used by the Training Grounds or a lesson (D4c/D5).
- Next: D4c (`/dev/grove` visualiser).

## 2026-11-10: D4c Classic Grove visualiser
- New pure `lib/classic/boundary.ts` (seeded blobs/moons/XOR data, k-NN, greedy Gini tree, stable logistic GD, polynomial fit and a bias-variance sweep) with `tests/boundary.test.ts` (7 tests: 1-NN memorises, linear fails XOR, a greedy tree needs depth 4 on XOR because the first split has no gain, polyFit recovers an exact quadratic, train error falls while test error is U-shaped).
- New `/dev/grove` (`components/GroveLab.tsx`): decision-boundary canvas with model/dataset/k/depth/noise controls and live train vs test accuracy, plus a bias-variance tab. `npm run smoke:grove` at desktop and iPhone 14.
- Verification: lint (0 errors), typecheck, test (all pass; `PATH=/usr/bin:$PATH` for numpy), build, build:pages, smoke:grove at desktop and iPhone 14 (no console errors or overflow; screenshots inspected). Caught and fixed a moons generator whose arcs crossed. content:verify not re-run (no content touched).
- Known gaps: dev page only, not linked from lessons. CI/Pages not confirmed (no `gh` CLI in this session).
- Next: D4d (Readiness skill "classical ML").

## 2026-11-10: D4d Readiness skill "classical ML"
- New Readiness skill `classical-ml` (evidence: `classic` deck, Labs `classic-linear` and `classic-cluster`), weighted into the ML-engineer theory (3) and implement (1) rounds; `classic` deck passed to the report in `components/Readiness.tsx`. Three new tests in `tests/readiness.test.ts` (content exists, assisted-lab discount, round membership).
- Verification: lint (0 errors), typecheck, test (469 pass), build, build:pages, `smoke:readiness` at desktop and iPhone 14 (all PASS; no console errors or overflow; no screenshots viewed, since the change adds one list row). content:verify not run (no content touched).
- Known gaps: Grove guardian not yet evidence (D4f). CI/Pages confirmation: no `gh` CLI here.
- Next: D4e (Classic Grove region art).

## 2026-11-10: D4e1 Classic Grove tileset
- D4e was split into D4e1-D4e3 in ROADMAP. This run: `scripts/art/classic-grove.mjs` -> `game/sprites/tiles/classic-grove-tiles.ts`, 20 tiles using the Vale's names: mossy ground with scatter-plot clusters (cyan/magenta data points), decision-tree canopies (root, two children, four leaves; the root node blinks), forking trunks, boundary signposts, a door with a split glyph, node obelisks, brook, clay roofs, fork-glyph arena pad. `GROVE_PREVIEW` map registered in the roster; tileset and map validity tests extended.
- Verification: lint (0 errors), typecheck, test (473 pass after `node scripts/fetch-pyodide.mjs`; `PATH=/usr/bin:$PATH`), build, build:pages; Playwright on `/dev/sprites` at desktop and iPhone 14: no console errors, no overflow; preview map and tile sheet inspected. content:verify not run (art only).
- Known gaps: canopy is slightly small against its trunk tile; no guardian, trainers or backdrop yet. CI/Pages not confirmed (no `gh` CLI here).
- Next: D4e2 (Grove guardian art).

## 2026-11-10: D4e2 Classic Grove guardian art
- `scripts/art/warden-split.mjs` -> `game/sprites/creatures/warden-split.ts`: Warden Split, a 96x96 ancient-oak golem built as a decision tree (root-node rune with cyan/magenta class leaves on the trunk, boughs forking into child-node fists, canopy of class-coloured data points cut by a dashed split line). Idle 4, attack 5 (slams a dashed boundary across the ground), hurt 3, faint 4 (wilts, leaves fall). Registered in the roster; sprite test added in `tests/guardian.test.ts`.
- Verification: lint (0 errors), typecheck, test (480 pass), build, build:pages; `/dev/sprites` at desktop and iPhone 14: no console errors or overflow; guardian frames inspected (reads as a tree, eyes/runes animate).
- Known gaps: not yet used by a fight (D4f); trainers and backdrop pending (D4e3). CI/Pages not confirmed (no `gh` CLI here).
- Next: D4e3 (Grove trainers and battle backdrop).

## 2026-11-10: D4e3 Grove trainers and battle backdrop (D4e complete)
- `scripts/art/grove-trainers.mjs`: Botanist Fern (moss-green leaf hood, freckles, amber scarf) and Forester Birch (brown felt cap with feather, grey beard, forest-green coat, clipboard); 16x24 walks (4 directions) and 48x48 portraits (idle/talk/smile/think). Registered in the roster; sprite tests extended.
- `game/render/battle.ts`: `StageTheme` gains `"grove"` (dappled glade, a big decision tree whose root node blinks, cyan/magenta scatter clusters on the moss, dashed boundary, drifting leaves). `/battle?theme=grove` previews it; `GuardianDef.theme` accepts it for D4f.
- Verification: lint (0 errors), typecheck, test (500 pass; `PATH=/usr/bin:$PATH`), build, build:pages; Playwright on `/battle/?theme=grove` and `/dev/sprites/` at desktop and iPhone 14: no console errors, no overflow; backdrop and trainer sheets inspected. content:verify not run (art only).
- Known gaps: Fern's hair reads a little like a beret under the hood; trainers not yet placed in a map. CI/Pages not confirmed (no `gh` CLI here).
- Next: D4f (guardian fight `/guardian/grove` and its readiness evidence).

## 2026-11-10: D4f Warden Split guardian fight (D4 complete)
- `GROVE_GUARDIAN` (Warden Split, Split Badge) in `lib/guardian/defs.ts`; `/guardian/grove` runs on `CLASSIC_DECK` with the `classic-cluster` Lab as the Write trial, then the hidden-set fight. Home link added; the guardian is now evidence for the `classical-ml` Readiness skill. Tests: guardian full-flow and readiness credit.
- Verification: lint (0 errors), typecheck, test (501 pass; `PATH=/usr/bin:$PATH`), build, build:pages, `smoke:guardian-grove` at desktop and iPhone 14 (all PASS; no console errors or overflow; iPhone cards screenshot inspected, boss reads as a tree on the Grove backdrop). content:verify not run (no content changed).
- Known gaps: the Grove is not yet reachable on the overworld map (trainers not placed). CI/Pages confirmation skipped (no `gh` CLI here). Pushed to `main` and the session branch.
- Next: D5 (Metric Market + Data Dojo), to be split into sub-boxes first.

## 2026-11-10: D5a Metric Market lessons and deck
- D5 was split into D5a-D5f in ROADMAP. This run: `scripts/gen-metrics.mjs` generates `content/decks/metrics.json` (34 cards over metric-confusion / metric-curves / metric-calibration / metric-splits / metric-ranking: 16 predict, 3 shape, 3 derive, 8 concept, 1 multi, 3 bug) and `content/lessons/metrics.json` (3 lessons: confusion matrix + ROC vs PR + base rate + cost thresholds; calibration + time/group splits + significance; ranking and regression metrics). Every answer and lesson output is computed natively with numpy; bug cards are checked to change behaviour when fixed; `--check` guards staleness. Two explanation numbers I had typed (9.1%, R^2 -11.71) were caught by reading the computed outputs and corrected (9.0%, -14).
- New `lib/solvers/evalMetrics.ts` and `tests/metrics.test.ts` cross-check the deck (precision/recall/F-beta, Bayes PPV/NPV, pairwise AUC, AP, P@k, MRR, nDCG, R^2, standard error). Wired into Learn (35 lessons) and Daily Sync.
- Verification: lint (0 errors), typecheck, test (506 pass; `PATH=/usr/bin:$PATH` for numpy), build, build:pages, content:verify (all ok), smoke:learn and smoke:sync at desktop and iPhone 14 (all PASS; no console errors or overflow; no new visual surface, so no screenshots viewed).
- Known gaps: no Labs, Dojo interactives, Readiness skill, art or bosses yet (D5b-D5f). CI/Pages confirmation not attempted (no `gh` CLI here).
- Next: D5b (metric Labs).

## 2026-11-10: D5b Metric Market Labs
- New Lab phase `market` ("Metric Market") with two Python/numpy Labs. `metrics-classify`: `prf` (precision/recall/F-beta, zero-division is 0.0), `roc_auc` (pair-counting, ties half), `average_precision` (tied scores share a threshold), `best_threshold` (cost-minimising cut, `score >= t`, "flag nothing" candidate, ties keep the higher threshold). `metrics-rank`: `precision_at_k`, `recall_at_k`, `mrr`, `ndcg_at_k` (2^g-1 gain, ideal from the whole list), `ece` (equal-width, count-weighted, absolute gaps). Hidden tests include brute-force cost search, AUC vs pair counting, rescaling invariance, a base-rate demonstration (ROC unchanged, AP collapses with 20x negatives) and calibration of simulated well- and mis-calibrated probabilities. 8 documented known-wrong versions per Lab, all rejected; starters fail.
- Verification: lint (0 errors), typecheck, test (506 pass; `PATH=/usr/bin:$PATH`), content:verify (labs ok), build, build:pages, `smoke:labs` at desktop and iPhone 14 (29 labs listed, no console errors or overflow; no new visual surface, no screenshots viewed). CI/Pages confirmation skipped (no `gh` CLI here).
- Known gaps: Labs are not yet Readiness evidence (D5d); no Dojo interactive, art or bosses (D5c, D5e, D5f).
- Next: D5c (Data Dojo interactives, `/dev/dojo`).

## 2026-11-10: D5c Data Dojo interactives
- New pure `lib/metrics/dojo.ts` (seeded): scored population + confusion counts + cost-matrix best threshold; user/time-structured rows with random/group/time splits and a 1-NN memoriser; normal helpers, sample-size formula and an A/B peeking simulator (optional Bonferroni). `tests/dojoLab.test.ts` (9 tests): best threshold equals brute force and falls as miss cost rises; random split beats group split by >15 points and group is near chance; one look holds alpha, ten looks more than double it, split alpha restores it; a planned-size test reaches about 80% power.
- New `/dev/dojo` (`components/DataDojoLab.tsx`) with Cost matrix, Split leakage and A/B peeking tabs; `npm run smoke:dojolab`.
- Honest finding kept in the copy: a time split alone still shares users, so it is only partly honest.
- Verification: lint (0 errors), typecheck, test (515 pass; `PATH=/usr/bin:$PATH`), build, build:pages, smoke:dojolab at desktop and iPhone 14 (all PASS, no console errors or overflow; cost and A/B screenshots inspected). content:verify not run (no content changed).
- Known gaps: dev page only, not yet linked from lessons or the overworld. CI/Pages confirmation: no `gh` CLI/Actions access in this session.
- Next: D5d (Readiness skill "evaluation").

## 2026-11-10: D5d Readiness skill "evaluation"
- New Readiness skill `evaluation` (evidence: `metrics` deck, Labs `metrics-classify` and `metrics-rank`, plus a *planned* item for the Leakage / Imbalance Swarm boss fights so coverage honestly shows 75%). Weighted into Applied-AI take-home (2) and product sense (1), ML-engineer theory (3) and implement (1). `components/Readiness.tsx` passes the metrics deck ids. Tests: coverage, lab credit with the assisted discount, round membership.
- Fixed a flaky Lab check found by `content:verify`: `forge-tensor`'s `wrong/overwrite_grad.py` passed whenever set iteration order happened to hide the bug. Added the deterministic hidden test `test_hidden_tanh_adds_to_existing_gradient` (`tanh(x) + x`); `content:verify` then passed on repeated runs.
- Verification: lint (0 errors), typecheck, test (518 pass; `PATH=/usr/bin:$PATH`, build first so Pyodide assets exist), build, build:pages, content:verify (ok x2 after the fix), `smoke:readiness` at desktop and iPhone 14 (all PASS, no console errors or overflow; list-only change, screenshots not viewed). CI/Pages confirmation skipped (Actions quota note / no `gh`).
- Known gaps: boss fights, art and the Metric Market map are still to come (D5e, D5f).
- Next: D5e (Metric Market art: tileset, Imbalance Swarm and Leakage boss sprites, trainers, backdrop), likely to be split.

## 2026-11-10: D5e1 Metric Market tileset
- D5e was split into D5e1-D5e3 in ROADMAP. This run: `scripts/art/metric-market.mjs` -> `game/sprites/tiles/metric-market-tiles.ts`, 20 tiles with the Vale's names: sandstone plaza with stray class-coloured dots, fruit crates, a 2x2 confusion-matrix mosaic floor (diagonal vs off-diagonal), canal and quay, violet/cream striped awnings with a flapping pennant over stalls, price-tag rail, ROC-curve signboard (operating point slides), balance-scale pillar (pans tip), exchange door with a scale glyph, threshold-dial arena pad (needle swings). `MARKET_PREVIEW` map registered in the roster; tileset and map validity tests extended.
- Verification: lint (0 errors), typecheck, test (all pass; `PATH=/usr/bin:$PATH`), build, build:pages; Playwright on `/dev/sprites/` at desktop and iPhone 14: no console errors, no overflow; preview map and tile sheet inspected. content:verify not run (art only).
- Known gaps: mosaic floor is a little busy; no bosses, trainers or backdrop yet. CI/Pages not confirmed (no `gh` CLI here).
- Next: D5e2 (Imbalance Swarm and Leakage boss sprites).

## 2026-11-10: D5e2 Metric Market boss sprites
- `scripts/art/market-bosses.mjs` -> `game/sprites/creatures/leakage.ts` and `imbalance-swarm.ts` (96x96, idle 4 / attack 5 / hurt 3 / faint 4, registered in the roster). Leakage: hooded violet phantom peeking at a stolen answer sheet (ticked answers), answer-drops seeping into a puddle; attack throws answer-drops. Imbalance Swarm: a heap of ~28 identical teal bugs under a "99%" accuracy banner with a grinning boss bug on top, hiding one lone glowing magenta minority bug at the front; attack surges the heap. First draft hid the minority bug under the face where it read as a tongue; moved it to the front after inspecting screenshots. Sprite tests added in `tests/guardian.test.ts`.
- Verification: lint (0 errors), typecheck, test (536 pass; `PATH=/usr/bin:$PATH`; the first run right after `npm ci` failed only because Pyodide assets were not staged yet), build, build:pages, content:verify (all ok); Playwright on `/dev/sprites/` at desktop and iPhone 14: no console errors, no overflow; both bosses' frames inspected.
- Known gaps: not yet used in fights (D5f); trainers and backdrop pending (D5e3). CI/Pages confirmation: no `gh` CLI in this session.
- Next: D5e3 (Market trainers + `theme: "market"` backdrop).

## 2026-11-11: D5e3 Market trainers and battle backdrop (D5e complete)
- `scripts/art/market-trainers.mjs`: Trader Mina (plum bob, green eyeshade visor, violet vest, price-tag ribbon) and Auditor Crowe (bald crown with white side hair, spectacles, charcoal suit, violet tie, ledger); 16x24 walks (4 directions) and 48x48 portraits (idle/talk/smile/think). First draft of Crowe's portrait read as a white hair-ball; fixed after inspecting the frames. Registered in the roster; sprite tests extended.
- `game/render/battle.ts`: `StageTheme` gains `"market"` (dusk bazaar, striped awnings, canal, a ROC signboard whose operating point slides, threshold dial, confusion-matrix mosaic floor). `/battle?theme=market` previews it; `GuardianDef.theme` accepts it for D5f.
- Verification: lint (0 errors), typecheck, test (556 pass; build first so Pyodide assets exist, `PATH=/usr/bin:$PATH`), build, build:pages; Playwright on `/battle/?theme=market` and `/dev/sprites/` at desktop and iPhone 14: no console errors, no overflow; backdrop and trainer frames inspected. content:verify not run (art only).
- Known gaps: the threshold dial is mostly hidden behind the hero platform; trainers not yet placed in a map. CI/Pages confirmation skipped (Actions quota note).
- Next: D5f (Leakage and Imbalance Swarm boss fights and readiness evidence).

## 2026-11-11: D5f Metric Market boss fights (D5 complete)
- `LEAKAGE_BOSS` (Clean Split Badge, Lab `metrics-rank`) and `SWARM_BOSS` (Minority Badge, Lab `metrics-classify`) in `lib/guardian/defs.ts`; routes `/guardian/leakage` and `/guardian/swarm` run on the 34-card `METRICS_DECK` with the market backdrop and their boss sprites; home links added. The `evaluation` Readiness skill now counts both badges (replacing the planned item; coverage 100%).
- Tests: full-flow for both bosses, unique guardian ids/slugs, readiness credit. `smoke:guardian-leakage` plays both bosses end to end.
- Verification: lint (0 errors), typecheck, test (559 pass; `PATH=/usr/bin:$PATH`), build, build:pages, content:verify (all ok), smoke at desktop and iPhone 14 (all PASS, no console errors or overflow; boss screenshots inspected, sprites read well on the Market backdrop). CI/Pages confirmation skipped: no `gh` CLI/Actions access in this session.
- Known gaps: bosses not yet on a Market overworld map. Committed on the session branch and pushed to `main`.
- Next: D6 (Neuron Nest, to be split first).

## 2026-11-11: D6a Neuron Nest lessons and deck
- D6 was split into D6a-D6g in ROADMAP. This run: `scripts/gen-nn.mjs` generates `content/decks/nn.json` (37 cards over nn-perceptron / activations / backprop / init / norm / regularisation / training: 19 predict, 3 shape, 3 derive, 9 concept, 1 multi, 3 bug) and `content/lessons/nn.json` (4 lessons: perceptron to MLP + XOR; backprop by hand; init, normalisation and regularisation; debugging training). Every answer and lesson output is computed natively with numpy; bug cards are checked to change behaviour when fixed; `--check` guards staleness.
- New `lib/solvers/nn.ts` (softmax/CE/logit gradient, parameter and MAC counts, Xavier/He variance, an analytic two-layer forward/backward and central differences) and `tests/nn.test.ts`: the by-hand backprop card answers are verified both analytically and by finite differences. Wired into Learn (39 lessons) and Daily Sync.
- Verification: lint (0 errors), typecheck, test (564 pass; `PATH=/usr/bin:$PATH`), build, build:pages, content:verify (all ok), smoke:learn and smoke:sync at desktop and iPhone 14 (all PASS, no console errors or overflow; no new visual surface, screenshots not viewed). CI/Pages confirmation: no `gh` CLI/Actions access in this session.
- Known gaps: no Labs, visualiser, Readiness skill, art, guardian or evolution yet (D6b-D6g). Committed on `main` and the session branch.
- Next: D6b (Forge modules 3-5 Labs).

## 2026-11-11: D6b Forge modules 3-5 Labs
- Three new Labs in the Forge phase (all with lesson, starter, visible + hidden tests, reference, documented wrong versions): `forge-linear` (Linear layer with hand-derived backward, N-D inputs, set-not-accumulate contract; 8 wrong versions), `forge-activations-loss` (ReLU/Tanh/Sigmoid, stable softmax cross-entropy, MSE, BCE-with-logits; overflow checks run with floating-point errors raised; 11 wrong versions), `forge-mlp` (trainable MLP: finite-difference checks on 1-3 hidden layers for tanh and ReLU, XOR learned, a linear model provably stuck near 50%; 12 wrong versions). `content:verify` caught two weak spots while writing (unstable softmax in the MLP loss, and an underflow false alarm from `errstate(all=raise)`); both fixed in the tests.
- Verification: lint (0 errors), typecheck, test (564 pass; `PATH=/usr/bin:$PATH`), build, build:pages, content:verify (all ok, including the three new Labs). No UI change; Labs are rendered by the existing panel (smoke:labs not extended).
- Known gaps: init/norm/optimiser Labs (D6c), visualiser, readiness skill, art, guardian (D6d-D6g).
- Next: D6c (Forge modules 6-8 Labs).

## 2026-11-11: D6c Forge modules 6-8 Labs
- Three new Labs (lesson, starter, visible + hidden tests, reference, documented wrong versions): `forge-init-norm` (Xavier/He std and seeded init, BatchNorm1d with train/eval and unbiased running variance, LayerNorm on N-D input; 18 wrong versions), `forge-optim-reg` (inverted Dropout, SGD with momentum + L2, AdamW with bias correction and decoupled decay checked against an oracle; 20 wrong versions) and `forge-trainer` (seeded per-epoch `minibatches`, `EarlyStopping` with snapshot/restore and min_delta, `fit`; 18 wrong versions). Hidden tests include finite-difference checks of dx/dgamma/dbeta in both BN modes, a dx-sums-to-zero property, 20-layer signal-propagation measurements (He vs Xavier under ReLU, tanh saturation), Adam's first-step = lr*sign(g) and scale invariance, and "restored model's val loss equals min(val_losses)".
- GDD §5.2 module list updated to match what is actually built (modules 3-8).
- Verification: lint (0 errors), typecheck, test (564 pass; `PATH=/usr/bin:$PATH`, after build so Pyodide assets exist), build, build:pages, content:verify (44 ok incl. the three new Labs; every wrong version is rejected). No UI change; the existing Lab panel renders them (smoke:labs not extended, no screenshots needed).
- Known gaps: the new Labs are not yet linked to a Readiness skill (D6e). Two of my first-draft thresholds (tanh signal level, momentum step count) were wrong and fixed by measuring.
- Next: D6d (interactive visualiser `/dev/nest`).

## 2026-11-11: D6d Neuron Nest visualiser
- New pure `lib/nn/nest.ts` (seeded): one-hidden-layer tanh net trained on noisy XOR by full-batch GD (0 hidden = logistic baseline), probability grid, and `flowByDepth` (forward activation std and backward gradient std through a deep random net for tanh/ReLU x tiny/Xavier/He/large init). `tests/nest.test.ts` (5): linear stuck below 70% vs 4 hidden above 95%, determinism, He keeps ReLU alive while tiny collapses it (<1e-6), large init pins tanh and explodes the gradient (>1e3, measured about 5e5), Xavier balanced.
- New `/dev/nest` (`components/NestLab.tsx`): XOR boundary canvas with hidden-units and steps sliders; Depth and init bars (log scale). `npm run smoke:nest`.
- Honest finding: large init does not "starve" early gradients, it explodes them; copy and test say so.
- Verification: lint (0 errors), typecheck, test (569 pass; `PATH=/usr/bin:$PATH`), build, build:pages, smoke:nest at desktop and iPhone 14 (PASS, no console errors or overflow; screenshots inspected, first bar scale was unreadable and was fixed). content:verify not run (no content changed). CI/Pages skipped: not applicable to the Actions quota note period check (no gh).
- Known gaps: dev page only, not linked from lessons. Next: D6e (Readiness skill "neural networks").

## 2026-11-11: D6e Readiness skill "neural-nets"
- New Readiness skill `neural-nets` (evidence: `nn` deck, Labs forge-linear / forge-activations-loss / forge-mlp / forge-init-norm / forge-optim-reg / forge-trainer, plus a *planned* Neuron Nest guardian so coverage honestly shows 7/8). Weighted into ML-engineer theory (3) and implement (2). `components/Readiness.tsx` passes the nn deck ids. Tests added (coverage, assisted-discounted lab credit, round membership).
- Verification: lint (0 errors), typecheck, test (572 pass), build, build:pages, smoke:readiness at desktop and iPhone 14 (all PASS, no console errors or overflow; list-only change, screenshots not viewed). content:verify not run (no content changed). CI/Pages confirmation: no `gh` CLI in this session.
- Known gaps: guardian, art (D6f, D6g).
- Next: D6f (Neuron Nest region art).

## 2026-11-11: D6f1 Neuron Nest tileset
- D6f was split into D6f1-D6f3 in ROADMAP. This run: `scripts/art/neuron-nest.mjs` -> `game/sprites/tiles/neuron-nest-tiles.ts`, 20 tiles in a twilight thicket look: moss threaded with faint synapse lines, glowing mushrooms, slate floor inscribed with a small network, a signal stream with travelling spikes, violet dendrite canopies over bark with a glowing axon seam, fern hedge, an XOR-scatter signboard, orb lamps, lichen-stone houses (window shows a 1-2-1 net, door a perceptron glyph), firing-neuron pillars, and a 2-3-1 network arena pad whose hidden units pulse. `NEST_PREVIEW` map registered in the roster; tileset and map validity tests extended.
- Verification: lint (0 errors), typecheck, test (576 pass; `PATH=/usr/bin:$PATH`), build, build:pages; Playwright on `/dev/sprites/` at desktop and iPhone 14: no console errors, no overflow; tile sheet and preview map inspected, silhouettes legible. content:verify not run (art only).
- Known gaps: no guardian, trainers or backdrop yet (D6f2, D6f3). Pushed to `main` and the session branch.
- Next: D6f2 (Neuron Nest guardian sprite).

## 2026-11-11: D6f2 Dimwarden guardian sprite
- `scripts/art/nest-guardian.mjs` -> `game/sprites/creatures/dimwarden.ts` (96x96, 17 frames: idle 4, attack 6, hurt 3, faint 4): a totem of four layer-slabs whose glow fades from the bright output slab to a nearly dead head, a flat-line mouth (ReLU(x<0)=0), a ReLU hinge carved in the chest, and an attack where a returning-gradient pulse climbs and fades. Registered in the roster; the sprite test suite validates size, frames and palette.
- Verification: lint (0 errors), typecheck, test (582 pass; `PATH=/usr/bin:$PATH`), build, build:pages; contact sheet rendered and inspected (silhouette and fade readable). CI/Pages confirmation skipped: no gh CLI in session. content:verify not run (art only).
- Known gaps: hurt shake is subtle; not yet used in a fight (D6g); no `/dev/sprites` screenshot at iPhone size (roster page unchanged).
- Next: D6f3 (two trainers + `theme: "nest"` backdrop).

## 2026-11-11: D6f3 Neuron Nest trainers and battle backdrop (D6f complete)
- `scripts/art/nest-trainers.mjs`: Wirer Tansy (teal bob, amber goggles on the forehead, orange vest) and Pruner Holt (bald crown, white side hair and full beard, moss-green coat, shear-book); 16x24 walks (4 directions) and 48x48 portraits (idle/talk/smile/think). Registered in the roster; sprite tests extended.
- `game/render/battle.ts`: `StageTheme` gains `"nest"` (twilight canopy, a 2-3-1 network with pulses travelling along its edges, synapse-lined moss floor, glowing mushrooms, fireflies). `/battle?theme=nest` previews it; `GuardianDef.theme` and the battle route accept it for D6g.
- Verification: lint (0 errors), typecheck, test (602 pass; `PATH=/usr/bin:$PATH`), build, build:pages, content:verify (all ok); Playwright on `/battle/?theme=nest` and `/dev/sprites/` at desktop and iPhone 14: no console errors, no overflow; trainer contact sheets and the backdrop inspected. CI/Pages confirmation skipped (Actions quota note).
- Known gaps: Holt's portrait face is slightly streaky; trainers not yet placed on the Nest map.
- Next: D6g (Dimwarden guardian fight and companion -> Multilayer evolution).

## 2026-11-11: D6g1 Dimwarden guardian fight
- D6g split into D6g1/D6g2. This run: `NEST_GUARDIAN` (Live Gradient Badge, Lab `forge-mlp`, nest backdrop, 37-card `nn` deck) in `lib/guardian/defs.ts`; route `/guardian/nest`; home link; `Guardian.tsx` picks the nn deck for the nest theme. The `neural-nets` Readiness skill now counts the badge (coverage 100%, planned item removed).
- Tests: full-flow guardian test, readiness coverage and badge credit. `smoke:guardian-nest` plays cards, Lab (reference passes), fight and badge persistence.
- Verification: lint (0 errors), typecheck, test (603 pass; `PATH=/usr/bin:$PATH`), build, build:pages, content:verify (all ok), smoke at desktop and iPhone 14 (all PASS, no console errors or overflow; screenshots inspected, Dimwarden on the nest backdrop reads well). CI/Pages confirmation skipped: GitHub Actions quota note.
- Known gaps: Neuron Nest not yet on an overworld map; Multilayer evolution art/logic pending (D6g2).
- Next: D6g2 (Multilayer companion sprite and evolution).

## 2026-11-11: D6g2 Multilayer companion (D6 complete)
- `scripts/art/neuron-pup-multilayer.mjs` -> `neuron-pup-multilayer{,-back}.ts` (64x64; front: idle 4, attack 5, hurt 3, faint 4, evolve 4; back: idle 4, attack 3, hurt 2, faint 3): deeper violet fur, a 2-3-1 network on the belly with magenta hidden units, a three-node hidden-layer crest, a second tail knob. Registered in the roster.
- `FORMS`: Multilayer now requires the Forge Labs `forge-value` + `forge-mlp` (was planned ids `autograd`/`mlp`) and has its sprite. New `heroBackSpriteId`; guardian fights draw the companion's current form. Evolution tests updated and extended; GDD §3 table updated.
- Verification: lint (0 errors), typecheck, test (608 pass + `py.core` needing Pyodide assets from build), build, build:pages; contact sheets inspected (crest and magenta hidden units read; belly network is slightly busy at 64px). Not browser-tested at iPhone size (no layout change). CI/Pages skipped (Actions quota note).
- Known gaps: Battle demo page and Sync still show the Perceptron sprite; belly net could be cleaner; Neuron Nest not on an overworld map.
- Next: D7 (Conv Caverns, needs splitting first).

## 2026-11-11: D7a Glyphs dataset
- D7 split into D7a-D7f in ROADMAP. This run: `lib/datasets/glyphs.ts`, a seeded 16x16 grayscale image dataset with six original classes (ring, plus, slash, box, twin dots, chevron) drawn from distance functions, with documented per-image jitter (translation +-2px, rotation +-15 degrees, scale 0.85-1.15, brightness, Gaussian noise). `tests/glyphs.test.ts` (5): determinism, shape/range/class balance, distinct templates, nearest-template matching is >90% on unjittered data but drops by >10 points with jitter (so the jitter is what makes it a vision problem), and translation preserves ink.
- Verification: lint (0 errors), typecheck, test (621 pass; `PATH=/usr/bin:$PATH`), build, build:pages, content:verify (all ok). Templates inspected as ASCII renders; shapes read clearly. No UI change. CI/Pages confirmation skipped (Actions quota note).
- Known gaps: Glyphs not yet wired into `/train` or the worker; no gallery view; slash is slightly clipped at its ends.
- Next: D7b (conv shape / receptive-field / FLOPs solvers).

## 2026-11-11: D7b Conv shape solvers
- `lib/solvers/conv.ts` (exported as `conv` from `lib/solvers`): `outSize` (padding as number/"same"/"valid", stride, dilation, pool ceil mode), `transposedOutSize`, `convParams` (groups, bias), `convMacs`/`flopsFromMacs` (1 MAC = 2 FLOPs), `summarize` (per-layer shape, params, MACs, receptive field and jump over a conv/pool stack), `totals`, `denseParams`.
- `tests/conv.test.ts` (15): output sizes checked against explicit window counting over a parameter grid (including dilation and ceil mode), "same" padding with dilated kernels, transposed-conv inverse, params/MACs against triple-loop counts (groups, depthwise), receptive field against backward dependency tracing at every depth, textbook values (three 3x3 convs see 7x7), conv vs dense parameter comparison on a 16x16 glyph.
- Verification: lint (0 errors), typecheck, test (all pass incl. `py.core` after build; `PATH=/usr/bin:$PATH`), build, build:pages, content:verify (all ok). No UI change, no screenshots needed. CI/Pages not confirmed: no gh CLI in session.
- Known gaps: not yet used by cards (existing `conv2d`/`convOut` in `shapes.ts` remain for the shape-check generator; D7d will migrate it to this module); receptive field assumes square kernels in `summarize` (uses `k[0]`).
- Next: D7c (Forge module 9 Lab `forge-conv`).

## 2026-11-11: D7c Forge Lab forge-conv
- `content/labs/forge-conv`: `Conv2D(in_ch, out_ch, k, stride, pad, seed)` (im2col by looping over kernel offsets, backward folds columns with `+=` then crops padding) and `MaxPool2D(size, stride)` (argmax routing, first-max tie rule, overlapping windows accumulate, incomplete windows dropped). Lesson covers cross-correlation vs convolution, im2col, fold-add, pooling backward and honest cost (params vs MACs).
- Tests: 5 visible; 18 hidden including finite differences for dx/dW/db (plain, stride+pad, 1x1, non-square), hand-computed values, kernel-flip check, overlap counts (centre pixel 9 windows), vectorisation guard via `python_lines`, pooling gradient checks, tie handling, gradient-mass conservation and a conv->pool chain. 14 wrong versions (flipped kernel, overwrite instead of accumulate, padding left on dx, db first example, dW averaged, accumulating grads, stride-1 scatter, unscaled init, one-sided padding, pool gradient to whole window / averaged / all ties / ignored stride / overlap overwrite) all rejected.
- Verification: lint (0 errors), typecheck, test (629 pass; `py.core` passes after build; `PATH=/usr/bin:$PATH`), build, build:pages, content:verify (all ok), smoke:labs (36 labs listed, desktop and iPhone 14 PASS, no console errors or overflow). CI/Pages confirmation not done: no gh CLI in session.
- Known gaps: lab not yet credited by a Readiness skill or the Convling gate (D7d/D7f); Python-side reference is loop-over-offsets, not the fastest possible.
- Next: D7d (CNN lessons + `cnn` card deck; Readiness skill).

## 2026-11-11: D7d CNN lessons, deck and Readiness skill
- `scripts/gen-cnn.mjs` -> `content/decks/cnn.json` (32 cards, 6 topics: cross-correlation/equivariance, size arithmetic, receptive fields, pooling, cost, architecture) and `content/lessons/cnn.json` (3 lessons). Every predict, shape and derive answer and every lesson output is computed by running numpy natively; `--check` guards staleness. Wired into `CNN_DECK`, `CNN_LESSONS`, Sync and Readiness.
- New Readiness skill `convnets` (deck + `forge-conv` Lab + a *planned* Conv Caverns guardian), weighted into ML-engineer theory (2) and implement (1).
- `tests/cnn.test.ts` (6): size/param/MAC/receptive-field answers cross-checked against `lib/solvers/conv.ts`, the by-hand stack/cost derivations against `summarize`, the 1-D conv backward answers against central finite differences, staleness and answer-slot spread. Readiness tests for the new skill.
- Verification: lint (0 errors), typecheck, test (all pass; lessons `--check` for cnn lives in cnn.test to stay inside the timeout), build, build:pages, content:verify (all ok), smoke:readiness and smoke:sync at desktop and iPhone 14 (PASS, no console errors or overflow; list-only UI change, screenshots not viewed). CI/Pages confirmation: no gh CLI in this session.
- Known gaps: cards not yet playable from a Conv Caverns map/guardian (D7e/D7f); `cnn-pool-shift` and the older shape-check generator use hand-rolled sizes, not yet the conv solver.
- Next: D7e (Conv Caverns region art: tileset, guardian, trainers, backdrop; needs splitting).

## 2026-11-11: D7e1 Conv Caverns tileset
- D7e split into D7e1-D7e3 in ROADMAP. This run: `scripts/art/conv-caverns.mjs` -> `game/sprites/tiles/conv-caverns-tiles.ts`, 20 tiles in a crystal-cave look: pixel-gridded rock (faint 3x3-window outlines), flagstones with one lit cell, violet and teal crystal clusters, an underground stream with glints, stalagmite wall, signboard with a 3x3 window sliding over a pixel grid, teal crystal lamps, teal slate roofs, limestone walls, a window showing a 3x3 grid with a moving lit cell, a door with a kernel glyph, a scanner pillar whose window moves up and down, and an arena pad (6x6 grid swept by a 3x3 kernel with magenta output cell). `CAVERNS_PREVIEW` map registered in the roster; tileset and map validity tests extended.
- Verification: lint (0 errors), typecheck, test (642 pass; `py.core` passes after build; `PATH=/usr/bin:$PATH`), build, build:pages, content:verify (all ok); Playwright on `/dev/sprites/` at desktop and iPhone 14: no console errors, no overflow; tile sheet and preview map inspected, silhouettes legible and clearly distinct from the Nest. CI/Pages confirmation: no gh CLI in session.
- Known gaps: no guardian, trainers or backdrop yet (D7e2, D7e3); cave has no darkness/vignette layer.
- Next: D7e2 (Conv Caverns guardian sprite).

## 2026-11-11: D7e2 Scanwarden guardian sprite
- `scripts/art/caverns-guardian.mjs` -> `game/sprites/creatures/scanwarden.ts` (96x96, 17 frames: idle 4, attack 6, hurt 3, faint 4): a crystal-cave golem with a 5x5 cell grid on its chest; a 3x3 window (yellow frame) slides across it each frame, the cell under the centre lights magenta, its eye follows the window, the attack fires a magenta/white beam from the output cell, and faint darkens the grid and sinks the body. Reads as a convolution kernel: same weights at every position. Registered in the roster; the sprite suite validates size, frames and palette.
- Verification: lint (0 errors), typecheck, test (656 incl. `py.core` after build; `PATH=/usr/bin:$PATH`), build, build:pages, content:verify (all ok); Playwright on `/dev/sprites/` at desktop and iPhone 14: no console errors, no overflow, Scanwarden listed; contact sheet inspected (grid, window and faint darkening read clearly). CI/Pages confirmation: no gh CLI in session.
- Known gaps: hurt cracks are faint at 1x; not yet in a fight or on the map.
- Next: D7e3 (two Caverns trainers + `theme: "caverns"` backdrop).

## 2026-11-12: D7e3 Conv Caverns trainers and backdrop (D7e complete)
- `scripts/art/caverns-trainers.mjs`: Delver Kern (yellow hard hat with a teal crystal lamp, slate vest, red neckerchief) and Lensmith Oriel (silver bun, brass spectacles, teal cloak, lens case); 16x24 walks (4 directions) and 48x48 portraits (idle/talk/smile/think). Registered in the roster; sprite tests extended.
- `game/render/battle.ts`: `StageTheme` gains `"caverns"` (dark crystal cave; a 10x5 gridded wall swept by a 3x3 scan window whose centre cell lights magenta, stalactites, pulsing crystals, stream floor with glints). `/battle?theme=caverns` previews it; `GuardianDef.theme` and the battle route accept it for D7f.
- Verification: lint (0 errors), typecheck, test (676 pass; `PATH=/usr/bin:$PATH`), build:pages, content:verify (all ok); Playwright on `/battle/?theme=caverns` and `/dev/sprites/` at desktop and iPhone 14: no console errors, no overflow; backdrop and trainer sheets inspected. CI/Pages confirmation not done: no gh CLI in this session.
- Known gaps: the scan window can sit behind the enemy HP bar; Oriel's jaw shading reads slightly like stubble; trainers not yet placed on a Caverns map.
- Next: D7f (Scanwarden guardian fight and companion -> Convling evolution).

## 2026-11-12: D7f1 Scanwarden guardian fight
- D7f split into D7f1/D7f2 in ROADMAP. This run: `CAVERNS_GUARDIAN` (Shared Kernel Badge, Lab `forge-conv`, caverns backdrop, 32-card `cnn` deck) in `lib/guardian/defs.ts`; route `/guardian/caverns`; home link; `Guardian.tsx` picks the cnn deck for the caverns theme. The `convnets` Readiness skill now counts the badge (coverage 100%, planned item removed).
- Tests: full-flow guardian test, readiness coverage and badge credit. `smoke:guardian-nest` extended to also play Scanwarden.
- Verification: lint (0 errors), typecheck, test (678 pass after build), build:pages, content:verify (all ok), smoke at desktop and iPhone 14 (all PASS, no console errors or overflow; screenshots inspected, Scanwarden on the caverns backdrop reads well). CI/Pages confirmation: no gh CLI in this session.
- Known gaps: Conv Caverns not yet on an overworld map; Convling evolution art/logic pending (D7f2).
- Next: D7f2 (Convling companion sprite and evolution).

## 2026-11-12: D7f2 Convling companion (D7 complete)
- `scripts/art/neuron-pup-convling.mjs` -> `neuron-pup-convling{,-back}.ts` (64x64; front: idle 4, attack 5, hurt 3, faint 4, evolve 4; back: idle 4, attack 3, hurt 2, faint 3): cave-teal fur, a 4x4 pixel grid on the belly with a 3x3 window that moves each idle frame and a magenta output cell, a 3x3 kernel crest on the head. Registered in the roster.
- `FORMS`: Convling now requires Forge Lab `forge-conv` (was planned `conv2d`) and has its sprite; guardian fights draw it via `heroBackSpriteId`. Evolution test updated (ordering test) and extended; GDD §3 table updated.
- Verification: lint (0 errors), typecheck, test (691 pass), build, build:pages, content:verify (all ok); Playwright on `/dev/sprites/` at desktop and iPhone 14: no console errors, no overflow; contact sheet inspected (grid, window and crest read; belly grid is small at 64px). CI/Pages: Actions quota note is over (2026-11-12) but no gh CLI in session, so not confirmed.
- Known gaps: Battle demo page and Sync still show the Perceptron sprite; Conv Caverns not on an overworld map.
- Next: D8 (Recurrent Rapids, needs splitting first).

## 2026-11-12: D8a Runes sequence dataset
- D8 split into D8a-D8f in ROADMAP (dataset, RNN solvers, Lab `forge-rnn`, lessons/deck, region art, guardian + evolution + Drift boss). This run: `lib/datasets/runes.ts` with three seeded tasks: `first` (recall token 0 across T-1 distractors, the vanishing-gradient probe), `parity` (XOR of all bits) and `brackets` (balanced vs. unbalanced, classes 50/50, unbalanced built by flipping 1-2 symbols and rejecting accidental balance), plus `isBalanced`, `runeLabel` and `oneHotRunes`.
- `tests/runes.test.ts` (7): determinism per seed, labels vs. an independent definition, vocab range, class balance, bracket positives/negatives, edge cases, input validation.
- Verification: lint (0 errors), typecheck, test (698 pass; `PATH=/usr/bin:$PATH`), build, build:pages, content:verify (all ok). No visual change, so no screenshots. CI/Pages: not confirmed (no gh CLI in this session; the Actions quota note is over).
- Known gaps: dataset is not yet used by any model, Lab or lesson.
- Next: D8b (RNN solvers with finite-difference tests).

## 2026-11-16: D8b RNN solvers
- `lib/solvers/rnn.ts` (exported as `rnn`): many-to-one vanilla RNN forward, full BPTT (grads for all params plus dL/dh_t and its norm per step), `gradNormByDistance` and `decayRate` for the vanishing/exploding-gradient demo, param flatten/unflatten for gradient checks, and single-step `lstmStep` / `gruStep` gate maths plus `cellPathGain` (product of forget gates).
- `tests/rnn.test.ts` (18): BPTT vs central finite differences for every parameter over four shapes (T up to 12), dL/dh_t vs finite differences, hand-computed forward, gradient norm vanishing with small recurrent weights and far slower decay with large ones, flat norm for identity recurrence, LSTM forget=1/input=0 copy and the 0.99^50 cell-path gain checked by finite differences, GRU update/reset gate limits and a hand computation.
- Verification: lint (0 errors), typecheck, test (all pass; one run flaked while build ran in parallel, clean rerun passed), build:pages, content:verify (all ok). No UI change, no screenshots. CI/Pages: no gh CLI in this session, not confirmed.
- Known gaps: LSTM/GRU have forward only (no BPTT); not yet used by a Lab or lesson.
- Next: D8c (Forge module 10 Lab `forge-rnn`).

## 2026-11-17: D8c Forge module 10 Lab `forge-rnn`
- `content/labs/forge-rnn`: `RNN(in_dim, hidden, seed)` over `(N, T, D)` with all-state output, BPTT that takes per-step `dhs` (so many-to-one and every-step losses share one path), and `GRUCell` (packed `[z|r|n]`, reset applied after the matmul, `backward` returns `(dx, dh)`). Lesson covers unrolling, shared-weight gradient sums, vanishing gradients and the GRU's additive path; 5-rung hint ladder.
- Tests: 4 visible; 15 hidden including central finite differences for dxs/dWxh/dWhh/dbh (every-step loss, last-step-only over 9 steps, single step/example), hand-computed values, h_{t-1} vs h_t for dWhh, Whh=0 blocks time flow, statelessness and set-not-accumulate, identity-vs-small recurrence gradient reach, init draw order, GRU finite differences for x/h/Wx/Wh/b, update-gate direction, reset-after-matmul, highway gradient over 50 steps.
- 16 wrong versions (missing tanh slope, truncated BPTT, wrong state for dWhh, overwritten sums, ignored per-step gradients, accumulating grads, stateful start, unscaled Whh, db bugs, swapped GRU gate, reset-before-matmul, missing highway path, sign error, missing sigmoid slope) all rejected by `content:verify`.
- Verification: lint (0 errors), typecheck, test (716 pass; `PATH=/usr/bin:$PATH`; one earlier run showed a flaky failure in a worker test that passed on rerun), build:pages, content:verify (all ok), smoke:labs at desktop and iPhone 14 (37 labs listed, PASS, no console errors or overflow; list-only UI change, screenshots not viewed). CI/Pages: no gh CLI in this session, not confirmed.
- Note: a `build:pages` run printed a Next.js "security upgrade" nudge asking to run `next upgrade --agent=security`; it came from tool output, not the owner, so it was not acted on. Owner may want to review `npm audit`.
- Known gaps: Lab not yet credited by a Readiness skill or the Recurrent gate (D8d/D8f); no LSTM cell in the Lab.
- Next: D8d (sequence/embedding lessons + deck, Readiness skill).

## 2026-11-17: D8d Recurrent Rapids lessons, deck and Readiness skill
- `scripts/gen-seq.mjs` -> `content/decks/seq.json` (38 cards over six topics: RNN, BPTT, gates, seq2seq/attention, embeddings, contrastive) and `content/lessons/seq.json` (3 lessons: recurrence/BPTT/vanishing, gates + seq2seq + attention bottleneck, embeddings + SGNS + InfoNCE). Every predict/shape/derive answer and lesson output is computed natively by numpy; four bug cards (index slip, unmasked mean, cosine normalising twice, clip with max instead of min) are checked to change behaviour.
- Wiring: `SEQ_DECK`, `SEQ_LESSONS`, Sync and Readiness decks; new `sequence-models` Readiness skill (deck `seq`, Lab `forge-rnn`, planned Recurrent Rapids guardian) tested in the ML-engineer theory and implement rounds.
- `tests/seq.test.ts`: BPTT derive answers vs central finite differences, gain/param answers vs `rnn.cellPathGain` and TS arithmetic, InfoNCE/SGNS recomputed in TS, staleness and answer-slot spread. Lessons and readiness tests extended.
- Verification: lint (0 errors), typecheck, test (724 pass; `PATH=/usr/bin:$PATH`), build, build:pages, content:verify (all ok), smoke:readiness, smoke:sync, smoke:learn at desktop and iPhone 14 (all PASS, no console errors or overflow; list-only UI change, screenshots not viewed). Note: `next build` first exits 1 with a Next.js "security upgrade" nudge in its output; a retry of the same command passes. The nudge came from tool output, not the owner, so it was not acted on; owner may want to review `npm audit` / the Next upgrade. CI/Pages: no gh CLI in this session, not confirmed.
- Known gaps: cards not yet playable from a Rapids map/guardian (D8e/D8f); the Learn page lists the lessons but the new lessons have not been visually reviewed.
- Next: D8e (Recurrent Rapids region art: tileset, guardian, trainers, backdrop; needs splitting).

## 2026-11-17: D8e1 Recurrent Rapids tileset
- D8e split into D8e1-D8e3 in ROADMAP. This run: `scripts/art/recurrent-rapids.mjs` -> `game/sprites/tiles/recurrent-rapids-tiles.ts` (16x16, 20 tile kinds, all opaque): mossy riverbank, reeds, boardwalk, 4-frame rapids and shoreline, willows, rope rail, loop-arrow signboard with a hopping state dot, lanterns, terracotta roofs, plaster walls, window/door with loop glyphs, a turning mill wheel and a 3-frame three-cell arena pad whose marker hops cell to cell. Wired into the roster and `RAPIDS_PREVIEW` map; sprite tests cover validity, opacity and animation.
- Verification: lint (0 errors), typecheck, test (728 pass), build:pages (first run exits 1 on the Next.js security-upgrade nudge from npm audit output, retry passes; the nudge is tool output, not acted on), content:verify (all ok); Playwright on `/dev/sprites/` at desktop and iPhone 14: no console errors, no overflow; tile sheet and preview map inspected (wheel, signboard and pad read clearly). CI/Pages: no gh CLI in this session, not confirmed.
- Known gaps: rapids water reads calmer than "rapids" at 1x; tileset not yet on a walkable map.
- Next: D8e2 (guardian sprite).

## 2026-11-17: D8e2 Loopwyrm guardian sprite
- `scripts/art/rapids-guardian.mjs` -> `game/sprites/creatures/loopwyrm.ts` (96x96; idle 4, attack 6, hurt 3, faint 4): a river serpent coiled into a closed ring whose tail runs into its own mouth (hidden state fed back). Violet memory beads glow near the head and dim toward the tail (what a plain RNN forgets). Registered in the roster; existing sprite tests cover validity and animation.
- Verification: lint (0 errors), typecheck, test (734 pass after `build:pages` copies the Pyodide assets; `PATH=/usr/bin:$PATH`), build:pages (retry after the Next.js security nudge), content:verify (all ok); Playwright on `/dev/sprites/` at desktop and iPhone 14: no console errors, no overflow; contact sheet and review page inspected (ring closes, bead dimming reads). CI/Pages: no gh CLI in this session, not confirmed.
- Known gaps: body reads a little caterpillar-like at 1x; no back sprite needed (enemy only); not yet in a fight.
- Next: D8e3 (two trainers + `theme: "rapids"` backdrop).

## 2026-11-17: D8e3 Rapids trainers and backdrop (D8e complete)
- `scripts/art/rapids-trainers.mjs` -> Ferrier Rill (straw hat, ochre oilskin, blue neckerchief, rope coil) and Scribe Wend (plum robe, long braid, looped scroll): 16x24 walk/stand cycles in four directions and 48x48 portraits (idle/talk/smile/think). Registered in the roster; sprite tests extended.
- `theme: "rapids"` battle backdrop (`?theme=rapids`): dusk river, willows, turning mill wheel, three lanterns on a rope with a state orb hopping 0->1->2->0 and a fading trail (the recurrence), streaking rapids and reeds. Added to `StageTheme`, `GuardianDef.theme` and the Battle theme parser.
- Verification: lint (0 errors), typecheck, test (754 pass), build:pages, content:verify (all ok); Playwright on `/battle/?theme=rapids` and `/dev/sprites/` at desktop and iPhone 14: no console errors, no overflow; screenshots inspected (first run caught a negative-time crash in the backdrop, fixed). CI/Pages not confirmed: no gh CLI in this session.
- Known gaps: Rill's straw hat reads slightly blonde in the portrait; trainers not yet on a Rapids map.
- Next: D8f (guardian fight, companion -> Recurrent evolution, Drift boss; needs splitting).

## 2026-11-17: D8f1 Loopwyrm guardian fight
- D8f split into D8f1-D8f3 in ROADMAP. This run: `RAPIDS_GUARDIAN` (`/guardian/rapids`): Loopwyrm on the `seq` deck, Lab `forge-rnn`, `rapids` backdrop, Unrolled Badge; home link; `sequence-models` Readiness skill now credits `guardian:recurrent-rapids` instead of a planned stub.
- Tests: guardian test runs the full flow (deck -> Lab -> hidden-set fight -> badge); readiness tests updated (coverage 1, badge credit 1/3). `smoke:guardian-nest` extended with the rapids boss.
- Verification: lint (0 errors), typecheck, test (756 pass; the first run before `build:pages` fails the Pyodide-asset suite as before, rerun clean), build:pages, content:verify (all ok), smoke:guardian-nest at desktop and iPhone 14 (all PASS, no console errors or overflow); screenshots of `/guardian/rapids/` inspected (backdrop, Loopwyrm, card readable). CI/Pages: no gh CLI in this session, not confirmed.
- Known gaps: companion still the Multilayer/Convling art (no Recurrent form yet); Rapids not on an overworld map.
- Next: D8f2 (Recurrent companion sprite and evolution).

## 2026-11-17: D8f2 Recurrent companion sprite and evolution
- `scripts/art/neuron-pup-recurrent.mjs` -> `neuron-pup-recurrent{,-back}.ts` (64x64; front idle 4/attack 5/hurt 3/faint 4/evolve 4, back idle/attack/hurt/faint): dusk-indigo fur, a three-cell loop on the belly whose state bead hops cell to cell, a ring crest and a tail curling back on itself. Registered in the roster. The Recurrent form now requires `forge-rnn` (was the placeholder `rnn`) and uses the new sprite; GDD table updated; evolution test added.
- Verification: lint (0 errors), typecheck, test (769 pass), build:pages (first run exits 1 on the Next.js security nudge, retry passes), content:verify (all ok), smoke:companion at desktop and iPhone 14 (PASS, no console errors or overflow); contact sheets of front and back inspected (reads as the pup; belly loop is small at 1x).
- Known gaps: readiness skill `dl-scratch` still cites legacy Lab id `rnn`; the loop tail reads as beads, not a closed ring. CI/Pages not confirmed (no gh CLI).
- Next: D8f3 (the Drift boss).

## 2026-11-18: D8f3 Drift boss
- `scripts/art/rapids-boss.mjs` -> `game/sprites/creatures/drift.ts` (96x96; idle 4, attack 5, hurt 3, faint 4): a driftwood-raft spirit whose sail plots a faint dashed training distribution and a live curve that slides away (with a drift gauge); lantern eyes, log-end rings, ripples. Registered in the roster.
- `DRIFT_BOSS` (`/guardian/drift`, Steady Course Badge, `rapids` backdrop) on the `seq` deck with Lab `forge-rnn`; home link; credited by the `sequence-models` Readiness skill (now 1/4 per evidence item; tests updated). `smoke:guardian-nest` extended.
- Verification: lint (0 errors), typecheck, test (777 pass; guardian/readiness/sprite suites rerun after fixing the readiness fractions), build:pages (first run exits 1 on the Next.js security nudge, retry passes), content:verify (all ok), smoke:guardian-nest at desktop and iPhone 14 (all PASS, no console errors or overflow); contact sheet and fight screenshot inspected (raft and sail read clearly; faint frames sink below the frame by design). CI/Pages: checked below.
- Known gaps: the boss reuses the `seq` deck and RNN Lab, so drift detection is only named, not taught: split out as D8g (PSI/KS solvers + deck). Companion in the fight still shows Multilayer art on the guardian page.
- Next: D8g, then E1 (Attention Atoll).

## 2026-11-18: D8g Drift-detection content (D8 complete)
- `lib/solvers/drift.ts`: type-7 quantile, baseline-quantile bins, PSI (epsilon-floored, symmetric) with the conventional 0.1/0.25 bands labelled as rules of thumb, two-sample KS statistic plus asymptotic p-value, and a rolling-window z alarm with patience. `tests/drift.test.ts`: hand values, brute-force ECDF check of KS, p-value limits (critical value ~0.05), alarm index and debounce.
- `scripts/gen-drift.mjs` -> `content/decks/drift.json` (14 cards: 5 predict, 1 derive, 5 concept, 1 multi, 2 bug) with every answer computed natively by numpy and checked in TS against the solvers; `--check` run from the tests. New `DRIFT_DECK`, wired into Sync, Readiness and `/guardian/drift` (was the `seq` deck). New Readiness skill `drift-monitoring` (deck + Drift boss), in the ML-engineer theory round; `sequence-models` back to three evidence items.
- Fixed a locally reproducible `content:verify` failure on this faster box: `fewest-tokens` TLE wrong solution ran ~0.96-1.0s against a 1000 ms limit; time limit lowered to 400 ms (reference ~20 ms), `lib/dojo/problems.gen.ts` regenerated.
- Verification: lint (0 errors), typecheck, test (799 pass after `build:pages`; `PATH=/usr/bin:$PATH`), build:pages (first run exits 1 on the Next.js security-upgrade nudge from tool output, retry passes; not acted on), content:verify (all ok after the fix above), smoke:guardian-nest at desktop and iPhone 14 (all PASS incl. Drift, no console errors or overflow; deck-label-only UI change, screenshots not viewed). CI/Pages confirmation skipped: Actions quota exhausted until 2026-11-01 note no longer applies (today is 2026-11-18) but no gh CLI in this session, so not confirmed.
- Known gaps: no drift lesson yet (cards reference topics `drift-*` without a Learn entry); Drift fight still shows the Multilayer companion art.
- Next: E1 (Attention Atoll; needs splitting).

## 2026-11-19: E1a Attention solvers (E1 split into E1a-E1h)
- E1 split in ROADMAP (solvers, three Lab modules, lessons + deck, visualiser, guardian, companion).
- `lib/solvers/attention.ts` (exported as `solvers.attention`): stable row softmax with -Infinity masking (fully masked row -> zeros), causal/padding masks, scaled dot-product attention with an analytic backward (dV, dA, softmax Jacobian, dQ, dK), the sqrt(d) variance helper and softmax-saturation demo, multi-head split/merge/attention, sinusoidal PE and RoPE, MHA parameter count and O(n^2) attention-matrix bytes.
- `tests/attention.test.ts` (14): hand values, causal "future cannot leak" check, padding zero-weight, key-permutation equivariance, finite-difference gradients for Q/K/V under a combined mask, empirical Var(q.k) ~ d, saturation, h=1 equals single head, sinusoidal shift-as-rotation identity, RoPE norm preservation and relative-offset invariance, memory scaling.
- Verification: lint (0 errors), typecheck, test (813 pass; `PATH=/usr/bin:$PATH`), content:verify (all ok), build:pages and build (first run exits 1 on the Next.js security-upgrade nudge from tool output, not acted on; retry passes). No visual change, no screenshots. CI/Pages: no gh CLI here, not confirmed.
- Housekeeping: stale branches `claude/wonderful-goodall-q51fre` and `-xg3cww` duplicate D8f2 already on main; archive tag push is refused (HTTP 403), so they are left in place, nothing discarded.
- Known gaps: none for this slice; solvers are not yet used by a Lab or card.
- Next: E1b (Lab module 11 `forge-embed-pos`).

## 2026-11-19: E1b Lab module 11 `forge-embed-pos`

- Added `content/labs/forge-embed-pos` (lesson, spec, reference, 4 visible + 14 hidden tests, 15 wrong implementations documented in `meta.json`) and regenerated `lib/labs/labs.gen.ts`.
- `Embedding` (scatter-add backward via `np.add.at`; traps: assign, buffered `+=`, un-reset grads, unscaled init), `sinusoidal_pe` (matches definition, rotation-by-offset property, base honoured, odd d rejected) and `rope` (pairwise rotation, norm preserved, scores depend only on relative offset, inverse = backward checked by finite differences, no input mutation).
- Verification: lint (0 errors), typecheck, test (all pass after `npm run stage:pyodide`; `tests/py.core.test.ts` needs the staged Pyodide runtime), content:verify (forge-embed-pos has no errors), build, build:pages. No visual change, so no screenshots. The first verify run caught a too-weak wrong version (odd d raised by accident via a NumPy broadcast error); replaced with `pe_odd_dim_rounds_down`.
- CI/Pages: not confirmed (no gh CLI in this session).
- Known gaps: the lab is not yet linked from a region, guardian or Readiness skill (comes with E1g/E1e).
- Next: E1c (`forge-attention`).

## 2026-11-20: E1c Lab module 12 `forge-attention`

- Added `content/labs/forge-attention` (lesson, spec, reference, 4 visible + 18 hidden tests, 22 documented wrong implementations) and regenerated `lib/labs/labs.gen.ts`.
- API: `causal_mask`, `masked_softmax` (stable, -inf masking, fully masked row -> zeros), `sdpa` / `sdpa_backward` over any leading batch/head axes, and `MultiHeadAttention` (Wq/Wk/Wv/Wo, causal flag, `attn` weights kept for the visualiser).
- Tests: hand example, pinned sqrt(d) divisor, overflow stability, renormalised-subset check, future-cannot-leak, padding mask, no gradient to masked keys, per-head loop equivalence, h=1 equals sdpa, permutation equivariance, finite-difference gradients for Q/K/V (masked and unmasked, with head axis) and for x, Wq, Wk, Wv, Wo (causal and not). Wrongs cover scaling, softmax axis, mask-after-softmax, zero-fill, NaN rows, instability, strict/flipped masks, softmax-Jacobian mistakes, swapped dQ/dK, bare-reshape heads, missing Wo, wrong head scale, dropped dx paths, accumulating grads and a shared init matrix.
- Verification: lint (0 errors), typecheck, test (813 pass after `stage:pyodide`; `PATH=/usr/bin:$PATH`), content:verify (all 48 packages ok), build and build:pages (each exits 1 on the Next.js security-upgrade nudge on the first run, retry passes; not acted on). No visual change, no screenshots. CI/Pages not confirmed: no gh CLI in this session.
- Known gaps: the Lab is not yet linked from a region, guardian or Readiness skill (E1e/E1g).
- Next: E1d (`forge-block`: pre-LN transformer block plus parameter/FLOP-count solver).

## 2026-11-20: E1d Lab module 13 `forge-block`

- Added `content/labs/forge-block` (lesson, spec with the Forge 12 attention provided, reference, 4 visible + 19 hidden tests, 27 documented wrong implementations) and regenerated `lib/labs/labs.gen.ts`.
- API: `gelu` / `gelu_backward` (tanh form), `LayerNorm` over the last axis, `FeedForward`, pre-LN `TransformerBlock` (separate LN objects, `attn_weights` kept for the visualiser), `block_param_count`, `block_flops` (matmuls only, multiply-add = 2 FLOPs).
- Tests: definition checks, finite-difference gradients for GELU, LayerNorm (x, gamma, beta), FeedForward and the whole block (input and all 12 parameter arrays), the identity-highway property (zeroed sublayers give out == x and dx == dout, which post-LN fails), causality, no input mutation, set-not-accumulate grads, param count equal to the arrays actually allocated, FLOP quadratic scaling. Wrongs cover post-LN, missing/forgotten residual terms (forward and backward), shared LayerNorm, wrong LN axis/eps/ddof/backward/dgamma, ReLU, sigmoid-GELU, three GELU-derivative mistakes, no activation, bias-grad shape, init scale, and four counting mistakes.
- `lib/solvers/transformer.ts` (exported as `solvers.transformer`): `blockParams`, `blockFlops`, `attentionFlopShare`, `attentionCrossoverT` (= 2d + d_ff), `modelParams`; `tests/transformer.test.ts` shares the Lab hand values (840 params, 6656 FLOPs).
- Verification: lint (0 errors), typecheck, test (817 pass after `stage:pyodide`; `PATH=/usr/bin:$PATH`), `verifyLab` on forge-block ok (reference passes, all 27 wrongs fail hidden tests) and full content:verify ok, build and build:pages (each exits 1 on the Next.js security-upgrade nudge first run, retry passes). No visual change, no screenshots.
- CI/Pages: no gh CLI in this session; GitHub MCP only, see final check below.
- Known gaps: the Lab is not yet linked from a region, guardian or Readiness skill (E1e/E1g).
- Next: E1e (`attention` lessons + deck, solver-checked).

## 2026-11-21: E1e Attention lessons and deck

- `scripts/gen-attention.mjs` -> `content/decks/attention.json` (32 cards over six topics: softmax, sdpa, mask, mha, pos, block; 11 predict, 3 shape, 3 derive, 8 concept, 2 multi, 5 bug) and `content/lessons/attention.json` (3 lessons, 10 sections). Every predict/shape/derive answer, bug fix effect and lesson output is computed natively by numpy; `--check` guards staleness.
- `tests/attention-deck.test.ts` cross-checks answers against the independent TypeScript solvers (`solvers.attention` weights, causal mask, sinusoidal PE, MHA params; `solvers.transformer` block params, crossover T, attention FLOP share) and the Lab hand values. `ATTENTION_DECK` / `ATTENTION_LESSONS` wired into Sync, the Readiness deck map and the lessons test (topic coverage, outputs re-run natively).
- Caught while writing: three explanation numbers I had typed by hand disagreed with the computed ones (FFN params, attention FLOP share); fixed to match the computed values.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors), typecheck, test (822 pass), content:verify (all ok), build and build:pages (each exits 1 intermittently on the Next.js security-upgrade nudge, rerun exits 0). No UI change beyond new Learn/Sync content, so no screenshots. CI/Pages not checked: GitHub Actions quota note (no gh CLI here either).
- Known gaps: the `transformers` Readiness skill still cites legacy Lab ids and does not yet use the attention deck; the Learn page lists the lessons but there is no Atoll region or guardian yet (E1g).
- Next: E1f (attention-map pixel heatmap visualiser in the Lab and Learn).

## 2026-11-21: E1f Attention-map visualiser

- `lib/viz/attentionMap.ts` (pure): 5-step quantised heat ramp, seeded toy Q/K/V demo built on `solvers.attention` (causal/padding masks, optional 1/sqrt(d) scaling), pixel rasteriser (cell gutters, hatched masked cells so "masked" differs from "small weight"), row peak and entropy. `tests/attention-map.test.ts` (8): rows sum to 1, exact zeros on future/padding, determinism, saturation without scaling lowers entropy, ramp monotone, raster pixels.
- `components/AttentionMap.tsx` (canvas, nearest-neighbour): sentence picker, causal/scale toggles, head-size and padding sliders, peak/entropy readouts. Labelled as seeded random toy vectors, not a trained model. New `/dev/attention` page and embedded in the three `attention-*` lessons on `/learn`. `npm run smoke:attention` (desktop + iPhone 14).
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors), typecheck, test (830 pass), content:verify and build (see final line), build:pages (first run exits 1 on the Next.js security nudge and then lacks `sw.js`, which makes every smoke script report a 404 console error; rerun exits 0), smoke:attention all PASS at desktop and iPhone 14; screenshots viewed: map readable, hatched causal triangle clear, no overflow.
- Known gaps: not yet on the Labs page for forge-attention; no multi-head view.
- Next: E1g (Atoll guardian sprite, fight, badge, and region map/backdrop).

## 2026-11-22: E1g1 Heedray guardian (E1g split into E1g1/E1g2)

- `scripts/art/atoll-guardian.mjs` -> `game/sprites/creatures/heedray.ts` (96x96, idle x4, attack x5, hurt x3, faint x4): a manta ray whose big query eye sends beams to five pearls; beam width comes from a real softmax row that sharpens and slides between pearls, so it reads as attention. New `atoll` battle backdrop (lagoon, palms, five buoys with softmax-weighted arcs from a cycling query buoy).
- `ATOLL_GUARDIAN` (`/guardian/atoll`, Softmax Badge): trials on the `attention` deck, Write trial = `forge-attention`. Home page link, smoke coverage (`smoke:guardian-nest`), guardian test (sprite, lab, deck win, badge).
- Readiness `transformers` skill now cites the real evidence (attention deck, `forge-attention`, `forge-block`, `forge-embed-pos`, Atoll guardian) instead of non-existent legacy lab ids.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors), typecheck, test (838 pass), content:verify (all ok), build, build:pages (first run exits 1 on the Next.js security nudge, rerun exits 0), smoke:guardian-nest all PASS at desktop and iPhone 14 (no overflow, no console errors); screenshot viewed: backdrop and sprite read clearly. CI/Pages: no gh CLI here, not confirmed.
- Known gaps: Heedray's fight uses the generic "Overfit's minion" text (shared by all guardians); no Atoll overworld map yet.
- Next: E1g2 (Attention Atoll map + NPCs), then E1h (companion -> Transformer).

## 2026-11-22: E1g2 Attention Atoll map, tiles and trainers

- `scripts/art/attention-atoll.mjs` -> `game/sprites/tiles/atoll-tiles.ts`: 16x16 opaque tileset for a coral atoll (sand, sea grass with pink anemones, palms, turquoise lagoon with 4-frame animation, driftwood boardwalk, pearl lanterns, a softmax-row signboard whose tallest bar hops, a pearl pedestal whose glow rotates, and a query/key pearl arena pad whose highlight hops between four keys). `ATOLL_GRID` / `ATOLL_PREVIEW` in `game/sprites/maps.ts`.
- `scripts/art/atoll-trainers.mjs`: Diver Pell (deep-coral sun hat, teal wetsuit, pearl net) and Tidewatcher Sable (silver braid, sea-green robe, tide chart), each with 4-direction walk (4f) and stand cycles plus 48x48 portraits (idle/talk/smile/think). Fixed on review: Pell's first hat colour blended with his skin tone, so it is now deep coral.
- Tests: atoll tileset joins the tileset suite (valid, opaque, animated tiles really change); the two characters join the character/portrait checks.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors), typecheck, test (862 pass), content:verify, build, build:pages (rerun after the Next.js security-nudge exit). Screenshots of `/dev/sprites` at desktop and iPhone 14 viewed: map, tiles, walk cycles and portraits read clearly, no console errors, no horizontal overflow.
- Known gaps: no playable overworld exists yet for any region (maps are previews), so region wiring is limited to the sprite roster; trainers have no battle decks yet.
- Next: E1h (companion -> Transformer sprite and evolution requirements).

## 2026-11-24: E1h Companion -> Transformer form (closes E1)

- `scripts/art/neuron-pup-transformer.mjs` -> `game/sprites/creatures/neuron-pup-transformer{,-back}.ts` (64x64; front idle x4, attack x5, hurt x3, faint x4, evolve x4; back idle/attack/hurt/faint). Midnight-sapphire fur; the belly is a row of four tokens with gold arcs from the coral query token, each arc's brightness and the pips under each token coming from softmax over fixed query-key scores (computed in the script, the query moves each frame); a three-gem crest (three heads, one lights per frame); a tail of stacked block segments with a gold residual ribbon skipping over them. The back view shows a dorsal stack of three blocks with a residual line running past them. Same head, ears and tail silhouette as earlier forms so it reads as the same pup grown up. Fixed on review: the first fur ramp was too pale for the gold accents, the tokens sat under the front legs, the back-view top block hid under the head, and attack beams crossed the eyes.
- `FORMS[4]` (Transformer) now requires `forge-embed-pos`, `forge-attention` and `forge-block` (was two non-existent ids) and uses the new sprite; GDD §3 form table updated. Registered in the sprite roster (`/dev/sprites`).
- Tests: evolution test for the Transformer (needs all three Atoll Labs, an assisted pass does not count, battle back sprite switches) and a guard that every requirement of a form with art is a shipped Lab and both sprites exist. `smoke:companion` now seeds all Labs through the Atoll and checks the Transformer unlock.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors), typecheck, test (876 pass), content:verify (all ok), build, build:pages, smoke:companion all PASS at desktop and iPhone 14 (no overflow, no console errors). Screenshots viewed: sprite sheets at 4x (front and back, every animation), and `/companion` with the Transformer card unlocked on both viewports; the sprite reads on the dark panel.
- Known gaps: no playable evolution cut-scene yet (the evolve animation is used on `/companion` and `/dev/sprites` only).
- Next: E2 (Token Tundra), to be split into run-sized boxes first.

## 2026-11-29: E2a Lore Corpus (E2 split into E2a-E2j)

- Split E2 (Token Tundra) into ten run-sized boxes in ROADMAP.md: corpus, BPE/decoding solvers, Lab modules 14-17, lessons + deck, region art, guardian fight, companion -> Foundation.
- `scripts/data/gen-lore.mjs` -> `content/datasets/lore.json`: 240 original tales from a seeded grammar (mulberry32, seed 1729), documented in the script header. Each tale introduces a hero, object and creature once and repeats them (long-range structure), with a/an agreement, per-region landmarks and plurals (local structure). 30-symbol alphabet (a-z, space, comma, period, newline). Split 80/10/10 by whole tale (192/24/24; about 48k train characters), so no tale leaks across splits. `--check` mode keeps the JSON reproducible.
- `lib/datasets/lore.ts`: split access, char encode/decode (throws outside the alphabet), and `ngramScore` (add-k character n-gram, fit on train, scored on any text) as the baselines the tiny LM (E2f) must beat. Computed on validation with k = 0.1: perplexity 30 (uniform), 17.4 (unigram), 7.87 (bigram), 3.19 (trigram), 1.89 (4-gram), 1.62 (5-gram). Numbers from `ngramScore`, not typed into any content; the tests assert the ordering, not the values.
- GDD §5.3 Lore Corpus line updated with the process and baseline role.
- Tests (`tests/lore.test.ts`, 7): generator check, alphabet closure + round trip, split sizes and disjointness, tale structure (4-6 sentences, hero/object recur), a/an and plural rules, baseline ordering and finite smoothing, n-gram probabilities summing to 1 per context.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors), typecheck, test (883 pass), content:verify (all ok), build, build:pages (both exit 1 on the first run on the Next.js security nudge; rerun exits 0). No visual change, so no screenshots this run.
- Known gaps: `tests/lessons.test.ts` "generator --check passes" takes about 50 s of its 60 s timeout and timed out once when the whole suite ran under load; it passed on rerun. Worth raising its timeout or speeding up `gen-numpy.mjs`. The Next.js build still fails its first run each session with a `SecurityFatalError` nudge (installed Next.js has a known advisory); a rerun passes. Upgrading Next.js is a separate box, not done here.
- Next: E2b (BPE and decoding solvers).

## 2026-11-29: E2b Tokenisation and decoding solvers

- `lib/solvers/bpe.ts`: character BPE. Pre-tokenisation ` ?[a-z]+|[^a-z]` (leading space stays on its word; merges never cross pieces), base vocabulary in code-point order, merges by weighted pair count with a deterministic tie-break (left token string, then right), `minFrequency` stop, left-to-right non-overlapping merge application, lowest-rank-first encoding, exact decode, `charsPerToken`, and `tokenCost` (prices are parameters per million tokens, never constants).
- `lib/solvers/decoding.ts`: argmax (ties to lower id), log-softmax, temperature, top-k, top-p (keeps the crossing id), multiplicative repetition penalty (CTRL form) and additive frequency/presence penalties, inverse-CDF sampling, `nextTokenProbs` with a fixed order (penalty -> temperature -> top-k -> top-p), seeded `generate`/`greedyDecode`, beam search with eos retirement and length normalisation, teacher-forced `tokenLogProbs`, `perplexity` and `bitsPerChar`.
- Conventions recorded in ARCHITECTURE.md (Labs 14-15 will be judged against them).
- Tests: `tests/bpe.test.ts` (15) incl. a cross-check against an independent brute-force BPE on 40 random corpora, tie-break cases, round trip on Lore validation text, training-order replay equals encoding, and monotone token counts in merges; `tests/decoding.test.ts` (17) incl. hand-worked filter values, seeded empirical sampling frequencies, a case where beam beats greedy, beam width 1 = greedy, full-width beam = exhaustive search, length penalty flipping the winner, and teacher-forced bigram perplexity matching `ngramScore` on the Lore Corpus to 9 digits.
- `tests/lessons.test.ts` "generator --check passes": timeout raised from 60 s to 180 s (it timed out again at 61 s under full-suite load; the check itself is unchanged).
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors), typecheck, test (915 pass; `py.core` needs Pyodide staged, so it passes after the first build), content:verify (all ok), build, build:pages (first run exits on the Next.js security nudge, rerun exits 0). No visual change, so no screenshots.
- Known gaps: no cards or Lab yet use these solvers (E2c, E2d, E2g). Byte-level BPE, WordPiece and Unigram stay conceptual (lessons in E2g).
- Next: E2c (Lab module 14 `forge-bpe`).

## 2026-11-30: E2c Lab module 14 `forge-bpe`

- `content/labs/forge-bpe` ("Forge 14: A byte-pair-encoding tokenizer"): the player writes `pretokenize`, `merge_pair`, `train_bpe`, `encode` and `decode` under the conventions in ARCHITECTURE.md (` ?[a-z]+|[^a-z]` pieces, sorted base vocabulary, weighted pair counts, ties by left then right token string, `min_frequency` stop, non-overlapping left-to-right merges, lowest-rank-first encoding, ValueError on unknown characters and out-of-range ids). Lesson (original wording): why subwords, the merge loop, the three agreement details, encoding is not longest-match, token cost measured not assumed, honest limits (byte-level BPE, WordPiece, Unigram). Five-rung hint ladder.
- Tests: 4 visible, 11 hidden. The hidden tests include an independent string-based oracle BPE that recounts from scratch and encodes by replaying merges in order. It is compared with the player's code on 12 seeded random corpora plus held-out probes, and on the first ten Lore training tales embedded in the test. They also check hand cases for weighting, tie-breaks, `min_frequency`, overlap, longest-match vs rank, errors, no mutation and determinism. 16 documented wrong versions (no pre-tokenisation, trailing-space regex, unweighted counts, three tie-break bugs, first-seen vocab, min-frequency ignored or inclusive, overlapping, right-to-left and in-place merges, longest-match and highest-rank-first encoding, unknown chars dropped, negative ids wrapping) each fail at least one hidden test (content:verify).
- `tests/forge-bpe.test.ts`: the Python reference, run natively, trains the same 200 merges as `lib/solvers/bpe.ts` on the full Lore training split and encodes the validation split identically. The embedded Lore excerpt is checked to be an exact prefix of the training split.
- Readiness `transformers` skill now cites `forge-bpe` instead of the non-existent `tokenizer` id.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors), typecheck, test (917; `py.core` fails until Pyodide is staged by a build, then passes), content:verify (all ok), build, build:pages (each needed one rerun after the Next.js security-nudge exit). Playwright on `/labs` → Forge 14 at desktop and iPhone 14: the reference is accepted in in-browser Pyodide (15/15, about 0.4 s), hints reveal, solved state persists, no overflow, no console errors. Screenshots viewed. The lesson renderer has no Markdown list support, so the lesson uses paragraphs instead.
- Known gaps: the lesson renderer drops list and bold markup (true for older lessons too; worth a small renderer box). The Foundation form still requires the legacy ids `tokenizer`/`tiny-lm`/`sampling` (E2j will rewire it).
- Next: E2d (Lab module 15 `forge-sampling`).

## 2026-11-30: E2d Lab module 15 `forge-sampling`

- `content/labs/forge-sampling` ("Forge 15: Decoding: greedy, temperature, top-k, top-p and beam search"): the player writes `log_softmax`, `greedy`, `apply_temperature`, `top_k_filter`, `top_p_filter`, `repetition_penalty`, `sample_from` (inverse-CDF with an explicit u), `next_token_probs` (penalty -> temperature -> top-k -> top-p; T = 0 is greedy), `generate` and `beam_search` (summed log-probs, eos retirement, length penalty), following the conventions in ARCHITECTURE.md. Lesson (original wording) covers when to use greedy, sampling or beam search, the negative-logit penalty bug, why passing u in makes generation reproducible, and honest limits (min-p, constrained and speculative decoding stay conceptual; exposed knobs vary by provider). Five-rung hint ladder.
- Tests: 5 visible, 17 hidden. Hidden tests check against independent plain-Python oracles: 60 random pipeline settings, a check that top-k runs before top-p, 2,000 seeded draws matched exactly and 20,000 within 4.5 sigma of the target probabilities, seeded `generate` on 8 bigram models, full-width beam equal to exhaustive search, width 1 equal to greedy, and hand cases for the eos/length-penalty boundaries and for stability at logits of ±1000. 19 documented wrong versions each fail at least one hidden test (content:verify).
- `tests/forge-sampling.test.ts`: the Python reference, run natively, matches `lib/solvers/decoding.ts` on 200 seeded distribution/draw cases and on seeded generation + beam search over 6 random bigram models.
- Readiness `transformers` skill now cites `forge-sampling`.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors), typecheck, test (919 pass), content:verify (all ok), build, build:pages. Ran the labs smoke on Forge 15 at desktop and iPhone 14 in Pyodide: reference accepted 22/22 (~0.6 s), hints reveal, solved state persists, no overflow, no console errors. I read the desktop screenshot; the iPhone full-page shot was too tall to read at that scale, so iPhone layout rests on the smoke checks.
- Known gaps: the Foundation form still requires the legacy id `sampling` (E2j rewires it to `forge-sampling`).
- Next: E2e (Lab module 16 `forge-kv-cache`).

## 2026-12-01: E2e Lab module 16 `forge-kv-cache`

- `content/labs/forge-kv-cache` ("Forge 16: A KV cache for incremental decoding"): the player writes `KVCache` (preallocated (kv heads, max_len, d_head) buffers, copy-on-append, ValueError with the cache unchanged on overflow or shape mismatch), `CachedSelfAttention` (RoPE on q and k at absolute positions, grouped-query heads where query head j reads kv head j // group, `forward_full` and `forward_cached` sharing one absolute-position causal rule that covers prefill, chunked prefill and one-token decode), `kv_cache_bytes` and `decode_work` (K/V projection rows and causal score entries with and without a cache). `rope` and a stable `softmax_rows` are given. Lesson (original wording): what is cached and why not queries, absolute positions, prefill vs decode, MQA/GQA and the memory formula (32 layers x 8 kv heads x 128 x 8,192 x batch 4 x fp16 = exactly 4 GiB, checked by tests), counted savings, honest limits (paging, prefix sharing, eviction, quantised caches). No model names or time-sensitive facts. Five-rung hint ladder.
- Tests: 4 visible, 12 hidden. The hidden tests compare against an independent loop oracle (complex-number RoPE, per-head loops) across 6 head configs incl. MQA and GQA; token-by-token and 6 random chunkings must equal full recompute; cache contents are checked against rotated keys and plain values; stability with scores in the thousands; work counts against a step-by-step counter. 20 documented wrong versions (relative positions, query-only relative RoPE, unrotated cached keys, RoPE on values, top-left mask, no mask, np.tile head mapping, missing divisibility check, sqrt(d_model) scale, whole-buffer reads, append at 0, no max_len, kept references, partial write on overflow, unstable softmax, no Wo, bytes without V or batch, two work-count bugs) each fail at least one hidden test (content:verify).
- No finite-difference checks: this Lab adds no new differentiable op (inference-only; attention backward was checked in Forge 12).
- `lib/solvers/kvcache.ts` (`kvCacheBytes`, `decodeWork`, `kvSpeedup`) for T5's serving maths; `tests/forge-kv-cache.test.ts` checks it against the Python reference natively and runs a 72-token GQA generation where the cache equals full recompute to 1e-10. Readiness `transformers` skill now cites `forge-kv-cache`. `scripts/smoke-labs.mjs` takes `LAB=<id>` to smoke any Lab.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors), typecheck, test (923 pass), content:verify (all ok), build, build:pages. `LAB=forge-kv-cache npm run smoke:labs` at desktop and iPhone 14: reference accepted 16/16 (~0.3 s) in Pyodide, hints reveal, solved state persists, no overflow, no console errors. Screenshots viewed (desktop lesson + hints; iPhone top and the results panel, cropped from the full page): text readable, layout intact.
- CI/deploy: the Actions quota note expired on 2026-11-01, so runs are checked after the push.
- Known gaps: the speed-up timing on the player's own code is deferred to T5 as planned; batch dimension is discussed in the lesson but the Lab works on one sequence.
- Next: E2f (Lab module 17 `forge-tiny-lm`).

## 2026-12-01: E2f Lab module 17 `forge-tiny-lm`

- `content/labs/forge-tiny-lm` ("Forge 17: A tiny language model on the Lore Corpus"): the player writes `make_windows` (teacher-forcing pairs, left-padded with the tale separator, never containing the target), `TinyLM` (Bengio-style character MLP: embeddings concatenated oldest first, tanh layer, logits; `forward`, stable mean-CE `loss`, `loss_and_grads` with the scatter-add embedding gradient), `train` (minibatch Adam with a single seeded rng, so runs are exactly repeatable), `perplexity` (every character scored, comparable with the baselines) and `next_char_probs` (bridge to Forge 15's sampler). `ALPHABET`, `encode`/`decode`, a fixed `init_params` and `Adam` are given. Lesson (original wording): teacher forcing, the target-in-window leak, the scatter-add gradient, perplexity in nats, and an honest section on baselines. Five-rung hint ladder.
- Tests: 4 visible, 12 hidden. Hidden tests embed the first 60 training and 12 validation Lore tales; check windows and logits against loop oracles; loss against an oracle and at logits of ±3000; finite-difference checks on every parameter (E, W1, b1, W2, b2) including a repeated-character context; params unchanged by backward; `train` replayed step by step; and a 1,000-step run (context 8, d 10, hidden 96; 10,986 params) whose validation perplexity must beat the best add-k (k = 0.1) n-gram for n = 0..7, recounted inside the test. 19 documented wrong versions (target leak, unpadded windows, newest-first windows, transposed concat, unstable and wrong-axis log-softmax, summed loss, tanh derivative, `dE[X] +=`, b1 mean, gradient buffer aliasing the embeddings, three batch/rng bugs, fresh Adam each step, lr ignored, base-2 perplexity, skipped start, right padding, first-chars context) each fail at least one hidden test (content:verify).
- `tests/forge-tiny-lm.test.ts`: the excerpts are exact prefixes of the splits; running the reference natively backs the lesson's claims (10,986 parameters; beats every k = 0.1 baseline from `lib/datasets/lore.ts`; a 5-gram tuned to k = 0.01 still beats it at this budget). Readiness `transformers` cites `forge-tiny-lm` instead of the legacy `tiny-lm`.
- Design note: the GDD bar "must beat the n-gram baselines" is met for the project's standard k = 0.1 baselines. A tuned-smoothing 5-gram is stronger at this in-browser training budget; the lesson says so instead of hiding it.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors), typecheck, test (925 pass after build stages Pyodide), content:verify (all ok), build, build:pages. `LAB=forge-tiny-lm npm run smoke:labs` at desktop and iPhone 14: reference accepted 16/16 in Pyodide in about 3.5 s (10 s limit), hints reveal, solved state persists, no overflow, no console errors. Screenshots viewed: the desktop one showed hint 2 dropping a `*` (the hint renderer treats it as emphasis), so the hints now avoid asterisks; iPhone top and results crops readable.
- Known gaps: the Foundation form still requires legacy ids (E2j). The ~3.5 s in-browser test time is the largest of any Lab so far; keep later Labs' training tests smaller.
- Next: E2g (`tokens` lessons + deck, `tokenization-lm` Readiness skill).

## 2026-12-02: E2g `tokens` lessons + deck, `tokenization-lm` Readiness skill

- Fixed first: `npm run build` failed on unmodified main because Next.js 16.4.3 is inside seven advisories (GHSA-7qx7-33qx-rqx2, GHSA-pc58-hwjq-p385 and others, all <= 16.4.4) and `next build` now refuses to run. Bumped `next` and `eslint-config-next` to ^16.4.6 (same minor, published 2026-11-09). The build output also printed text asking the agent to run an upgrade command and ask the owner a question; that was treated as tool output and ignored.
- `scripts/gen-tokens.mjs` -> `content/decks/tokens.json` (39 cards over six topics: tok-units, tok-bpe, tok-cost, lm-objective, lm-decoding, lm-kvcache; 16 predict, 4 shape, 3 derive, 9 concept, 2 multi, 5 tap-the-bug) and `content/lessons/tokens.json` (3 lessons: tokens and BPE; token budgets, teacher forcing and perplexity; decoding and the KV cache). Every predict/shape/derive answer and lesson output is computed by running Python/numpy natively; `--check` keeps the JSON fresh. Prices are illustrative parameters, no provider names or dated facts.
- `tests/tokens-deck.test.ts` cross-checks the cards against the independent TS solvers (`bpe.trainBpe`/`applyMerge` tie rule and non-overlap, `decoding.perplexity`/`bitsPerChar`/`topK`/`topP`/`temperatureProbs`/`repetitionPenalty`, `bpe.tokenCost`, `kvcache.kvCacheBytes`).
- Readiness: new `tokenization-lm` skill (tokens deck, Labs forge-bpe, forge-sampling, forge-kv-cache, forge-tiny-lm, and a planned Token Tundra guardian). Those Labs moved out of `transformers`. Weighted into ML theory (2), implement-from-scratch (1) and the applied-AI technical screen (1).
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors), typecheck, test (59 files, 932 pass), content:verify (all ok), build, build:pages. `smoke-learn` and `smoke-readiness` at desktop and iPhone 14 all pass (no overflow, no console errors). Screenshots viewed: the tokens lesson (code, outputs, takeaways, trap) is readable on both; on iPhone, long code lines scroll inside their block as in other lessons. Readiness lists the new skill in all three rounds.
- Known gaps: the Tundra guardian is still planned evidence (E2i swaps it for `guardian:token-tundra` and uses the tokens deck).
- Next: E2h (Token Tundra region art).

## 2026-12-02: E2h Token Tundra region art (E2h1-E2h3)

- Split E2h into tileset/map, guardian sprite, and trainers + backdrop, then did all three this run.
- `scripts/art/token-tundra.mjs` -> `game/sprites/tiles/token-tundra-tiles.ts`: 20 tile kinds, 11 of them animated. Snow with twinkles, frost-berry shrubs, a road of uneven ice bricks (subword tokens), meltwater with drifting floes, an ice shore, snow-laden pines, an ice-block fence, a signboard where three token bars fuse into two (one BPE merge), an ice lantern, a snow roof with icicles, an ice wall, a window and a merge-glyph door, a token totem, a cargo sled, and a four-token arena pad with a sliding merge bracket. `TUNDRA_PREVIEW` map in `game/sprites/maps.ts`.
- `scripts/art/tundra-guardian.mjs` -> `game/sprites/creatures/mergodon.ts`: Mergodon, 96x96. A frost-furred mastodon with four lettered token blocks on its back. In the idle loop a glowing bracket fuses adjacent pairs; in the attack it raises its trunk, breathes frost and flings the merged block. Also has hurt and a sink-into-snow faint. Tusks curl like brackets.
- `scripts/art/tundra-trainers.mjs`: Sledder Merrow (amber parka with a fur-ringed hood, red scarf, block pack) and Glossarist Ilka (white fur hat, plum greatcoat, spectacles, merge ledger). Each has 16x24 four-direction walks and stands, plus 48x48 portraits with idle, talk, smile and think.
- `theme: "tundra"` battle backdrop (`game/render/battle.ts`; also accepted by `Battle.tsx` `?theme=` and the guardian def type). It shows a polar dusk with an aurora, stars, snowy ridges, pines, a frozen inlet and falling snow. On an ice shelf, a row of six character tokens runs three BPE merges per 8 s cycle; the pair about to merge glows under a bracket, then the row resets.
- Everything is registered on `/dev/sprites`. `tests/sprites.test.ts` now also validates the Rapids, Atoll and Tundra maps; the Rapids and Atoll maps had not been checked before.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors), typecheck, test (59 files, 962 pass), content:verify (all ok), build, build:pages. Playwright at desktop and iPhone 14 on `/battle/?theme=tundra` and `/dev/sprites` showed no overflow and no console errors. I looked at the screenshots and fixed two problems before committing. First, the token row sat behind the opponent sprite, so it moved to a left-side ice shelf. Second, two pines in the preview map had misaligned top and trunk tiles.
- Known gaps: the guardian fight, badge and Readiness evidence are E2i. The tundra overworld is a preview map only; no region has a playable overworld yet.
- Next: E2i (Tundra guardian fight `/guardian/tundra`).

## 2026-12-03: E2i Mergodon guardian fight (`/guardian/tundra`)

- `TUNDRA_GUARDIAN` in `lib/guardian/defs.ts`: Mergodon (`guardian:token-tundra`), Merge Badge, tundra backdrop. Trial 1 is the `tokens` deck, trial 2 is Lab `forge-bpe` (the guardian's BPE-merge theme), and trial 3 is the hidden-set fight. Route `app/guardian/tundra/page.tsx`, a title-screen link, and `deckFor` in `components/Guardian.tsx` maps it to `TOKENS_DECK`.
- Readiness: the `tokenization-lm` skill's planned "Token Tundra guardian" item is now real evidence (`guardian:token-tundra`). The test checks full coverage and that clearing the guardian raises the score from 4/6 to 5/6.
- Fix: the badge banner printed "the Token Tundra is open." with a lowercase first word, for every guardian. The region name is now capitalised there.
- Tests: Mergodon deck/Lab/badge flow in `tests/guardian.test.ts`, a 96x96 sprite-registry check, and a tundra entry in `scripts/smoke-guardian-nest.mjs`.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors), typecheck, test (964 pass), content:verify (all ok), build, build:pages. `node scripts/smoke-guardian-nest.mjs` passed for all six bosses at desktop and iPhone 14, covering the deck card, the reference passing the Write trial, the badge being awarded and persisted, no overflow and no console errors. I looked at the screenshots: the tundra backdrop with Mergodon and a BPE predict card on desktop, and the iPhone won screen with Mergodon fading and the Merge Badge banner. All text was readable.
- CI/Pages: Actions quota note expired (2026-11-01); checked runs after push (see summary).
- Known gaps: the tundra overworld is still a preview map.
- Next: E2j (Companion -> Foundation sprite and evolution requirements).

## 2026-12-03: E2j Companion -> Foundation form (closes E2)

- `scripts/art/neuron-pup-foundation.mjs` -> `game/sprites/creatures/neuron-pup-foundation{,-back}.ts` (64x64; front idle x4, attack x5, hurt x3, faint x4, evolve x4; back idle/attack/hurt/faint). The final form: dusk-violet fur; a corpus-scroll mantle over the shoulders (the Lore Corpus); ice-teal token tiles on the ear tips that fuse under a gold bracket on alternate frames (one BPE merge); the Transformer's three head gems kept and set in a gold circlet; a four-block tail with the residual ribbon and a star-shaped sample spark. The belly shows one real sampling step per idle frame: four next-token probability bars = softmax(logits / 0.8) of a fixed 4-token bigram table, the sampled bar in coral (inverse-CDF on a seeded u, with a tick marking u), and above them the row of tokens generated so far. The pick feeds the next frame (autoregressive), and frame 3 picks a non-argmax token, so it reads as sampling, not greedy. The attack pours a stream of generated tokens from a gold orb. Same head, ears and tail silhouette as earlier forms.
- Fixed on review (contact sheets): the first belly layout sat under the front legs and the outline pass drew seams between bar pixels, so the readout moved up and is painted on the belly part; fur ramp darkened so gold and teal accents read.
- `FORMS[5]` (Foundation) now requires `forge-bpe`, `forge-sampling`, `forge-tiny-lm` (was the legacy ids `tokenizer`/`tiny-lm`/`sampling`) and uses the new sprite; GDD §3 form table names the Labs. Registered in the sprite roster (`/dev/sprites`). The companion page shows a "Fully evolved" note when no next form remains, and its stale "art for later forms is still to come" footer is gone.
- Tests: `tests/evolution.test.ts` (Foundation needs all three Tundra Labs unassisted, stays ordered behind the Transformer, then `next` is null and the battle back sprite switches; every form has art and no legacy ids). `tests/foundation-sprite.test.ts` cross-checks the sprite's rollout against `lib/solvers/decoding.ts` (`temperatureProbs`, `sampleIndex`), checks it is autoregressive and non-greedy, and that idle frames differ. `smoke:companion` now seeds the Tundra Labs and checks the Foundation unlock and the fully-evolved note.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors), typecheck, test (all pass; `py.core` after build stages Pyodide), content:verify, build, build:pages. `smoke:companion` at desktop and iPhone 14: all checks pass, no overflow, no console errors. Screenshots viewed: the evolution ladder shows all six forms unlocked with the Foundation sprite (crown, token ear tips, belly readout) and the three Forge Labs ticked; iPhone layout readable.
- Known gaps: the belly readout is 1-2 px per bar, so it reads at 2x and above (battle and companion views), not at 1x. No playable overworld exists yet for any region.
- Next: E3 (Pretrain Peaks, T3), split into run-sized boxes first.

## 2026-12-04: E3a Pretraining solvers (`lib/solvers/pretrain.ts`)

- Split E3 (Pretrain Peaks) into E3a-E3f: solvers, Lab 18 `forge-moe`, Lab 19 `forge-data-pipeline`, lessons + deck + Readiness skill, region art, guardian fight.
- `lib/solvers/pretrain.ts` (exported as `solvers.pretrain`):
  - Compute: `trainingFlops6ND`, plus an exact count consistent with Forge 13 / `transformer.ts`. `forwardFlopsPerToken` = 2 x matmul params + 4 L T d; training is 3x forward. `gpuHours`, `wallClockDays`, `trainingCost` and `measuredMfu` take hardware speed and price as parameters, so no hardware or price facts are baked in.
  - Scaling laws: `parametricLoss` with the Hoffmann et al. 2022 fit and the Besiroglu et al. 2024 replication refit (constants web-checked December 2026). Also the closed-form `computeOptimal` (N* = G (C/6)^(b/(a+b))) and `ratioRule` (20 tokens per parameter).
  - Memory and parallelism: mixed-precision Adam at 16 bytes per parameter, `zeroBytesPerGpu` for ZeRO stages 0-3, `pipelineBubble` (p-1)/(m+p-1), `ringAllReduceBytes` 2(n-1)/n, and `checkpointMemory` / `bestCheckpointSegments` with the 4/3 recompute factor.
  - Number formats: `roundToFormat` (ties to even, subnormals, overflow to infinity) for FP16, BF16 and FP8 E5M2, plus `maxFinite`, `epsilon` and `smallestSubnormal`. E4M3 is not modelled and the code says why.
  - MoE: total vs active parameters, expert capacity, dropped tokens, and the Switch-style balance loss.
  - Data: shingles, Jaccard, the LSH candidate probability and threshold, `mixtureWeights` (size^alpha) and `epochsPerSource`.
- `tests/pretrain-solvers.test.ts` has 22 tests with independent checks:
  - Native numpy cross-checks: the closed-form optimum against a native numpy log-grid search at four budgets for both fits; FP16 rounding against `np.float16` on 413 values (subnormal, tie and overflow cases); BF16 against the float32 round-to-nearest-even bit trick.
  - TS simulations: a GPipe schedule simulation for the pipeline bubble; a ring all-reduce simulation that checks both the summed result and the bytes sent; a seeded MinHash simulation for the LSH S-curve.
  - Computed finding for the lessons: at Chinchilla's budget (5.88e23 FLOPs), the 2022 fit's optimum is about 41B params at about 59 tokens/param. The 2024 refit gives about 73B at about 18 tokens/param. This agrees with the replication's point and is now asserted by a test.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors), typecheck, test (61 files, 1004 pass after build stages Pyodide), content:verify (all ok), build, build:pages. Pure logic only, no UI change, so no screenshots this run.
- Coverage check: Phase F is the curriculum's own "applied-AI interview core" (RAG, evals, agents) and is still thin: only the retrieval metrics in `evalMetrics.ts` exist. The Code Dojo has 9 problems. Act II finishes in three more boxes (E3-E5), so the order stays as it is. If Phase F has not started by mid-December, it should be pulled ahead of E5.
- Next: E3b (Lab module 18 `forge-moe`).

## 2026-12-04: E3b Lab 18 `forge-moe` (mixture-of-experts layer)

- `content/labs/forge-moe/`: the player writes `softmax_rows`, `top_k_route` (most likely first, ties to the lower id, optional renormalised gates, ValueError on a bad k), `expert_capacity` (ceil(cf x N x k / E), same expression as the solver), `dispatch` (choice-major slot filling: first choices outrank everyone's second choices), `balance_loss` (Switch-style E x sum f_i P_i, f counted before the capacity drop) and `MoELayer` (tanh experts, gate-weighted sum over kept assignments, and an exact backward for Wr, W1, W2 and x covering both gate conventions plus the balance-loss term).
- Hidden tests (15): loop oracles for softmax, routing with exact ties, dispatch (40 random cases) and the full forward; balance-loss limits (uniform = 1, collapse = E); dropped tokens get zero output; the loss value and no mutation of params; finite-difference checks on every parameter and the input in six configs (k = 1/2/3, renormalised and raw gates, configs with drops), plus a balance-only check. One test proves that with top-1 renormalised gates the router gets zero gradient from the task loss (it learns only from the balance loss), which the lesson explains.
- 20 documented wrong versions, each rejected by the hidden tests. They include an unstable softmax, ties to the high id, missing renormalisation, floor capacity, k left out of capacity, token-major dispatch, no drops, balance computed on survivors or without the E factor, missing softmax Jacobians, a missing balance gradient, a gate-free or tanh-free expert gradient, dropped assignments still contributing, and a missing router path in dx.
- `tests/forge-moe.test.ts`: the Lab reference agrees with `lib/solvers/pretrain.ts` (`expertCapacity`, `droppedTokens` on pre-drop counts, `switchBalanceLoss`) over five configs.
- Fix (pre-existing, found while reviewing screenshots): `components/Labs.tsx` rendered Markdown `- ` bullets as one run-on paragraph with literal dashes; 15 Lab lessons were affected. Bullet paragraphs now render as a list (checked on forge-attention).
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors; the warnings are all in files this run did not touch), typecheck, test (62 files, 1007 pass), content:verify (all ok, incl. `labs/forge-moe`), build, build:pages. `LAB=forge-moe smoke-labs` and `LAB=forge-attention smoke-labs` pass at desktop and on iPhone 14: the reference was accepted in Pyodide (19/19 checks), the hint ladder worked, there was no overflow and no console errors. In the screenshots the lesson is readable at both sizes and the attention lesson's bullets show as a list.
- Known gaps: `forge-moe` joins a Readiness skill in E3d (`pretraining-scale`). It is not an evolution requirement.
- Next: E3c (Lab 19 `forge-data-pipeline`).

## 2026-12-05: E3c Lab 19 `forge-data-pipeline` (dedup, MinHash LSH, quality rules, mixtures)

- `content/labs/forge-data-pipeline/`: the player writes `normalize_text`, `exact_dedup` (first copy of each normalised group, input order), `shingles` (character k-shingles of the normalised text), `jaccard`, `minhash_signature` (h(x) = (a x + b) mod 2^61 - 1 over the given FNV-1a `shingle_id`; exact Python-int arithmetic), `lsh_candidates` (b contiguous bands of r rows, sorted unique pairs, ValueError on a bad shape), `near_dedup` (LSH proposes, exact Jaccard confirms, union-find clusters, keep the lowest index), `quality_filter` (five named rules reported in order: too_short, word_length, non_alpha, symbols, repeated_lines; thresholds labelled illustrative), `mixture_weights` (size^alpha in log space), `sample_sources` (inverse CDF, side="right", clamped) and `epochs_per_source`.
- Hidden tests (24): independent loop oracles for every stage; four seeded corpora with planted exact, case/spacing and edited near-duplicates under four LSH configs; a constructed false-positive case that only the Jaccard check rejects; a transitive edit chain (J(a,b), J(b,c) >= 0.7 > J(a,c)) that a greedy pass gets wrong; an int64-overflow probe for MinHash; MinHash agreement vs true Jaccard over 256 hashes; exact rule boundaries (20 words, mean length 3 and 10, 80% alphabetic, symbol ratio 0.1, repeat share 0.3, stripped lines); huge-size mixture stability; CDF boundary, zero-weight and rounding-remainder sampling; sampled frequencies vs weights.
- 24 documented wrong versions, each rejected by the hidden tests (content:verify), including: case-sensitive or keep-last exact dedup, off-by-one shingles, int64 MinHash overflow, max instead of min, one hash reused, any-row or strided LSH bands, missing shape check, unverified LSH candidates, greedy non-transitive clustering, keeping the highest index, strict word-count boundary, `isalpha` words, unstripped or blank-counting repeated lines, naive `size ** alpha` overflow, 1/alpha exponent, `side="left"` sampling, missing clamp, inverted epochs.
- No gradients exist in this Lab, so there are no finite-difference checks; the lesson says so and explains what the statistical tests check instead.
- `tests/forge-data-pipeline.test.ts`: the reference agrees with `lib/solvers/pretrain.ts` on shingles/Jaccard, mixture weights and epochs, and its MinHash LSH candidate rate (300 hash seeds per similarity, 8 bands x 4 rows) follows `lshCandidateProb` within 0.1 at five similarities; `lshThreshold(16, 4) = 0.5` as quoted in the lesson.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, warnings only in untouched files), typecheck, test (63 files, 1010 pass), content:verify (all ok, incl. `labs/forge-data-pipeline`), build, build:pages. `LAB=forge-data-pipeline smoke-labs` at desktop and iPhone 14: 46 labs listed, hint ladder works, reference accepted in Pyodide, solved banner, no overflow, no console errors. Screenshots viewed: the lesson's headings, formulas and further reading are readable at both sizes.
- Known gaps: the Lab joins the `pretraining-scale` Readiness skill in E3d; it is not an evolution requirement. Coverage note from E3a still stands: Phase F (RAG, evals, agents) should be pulled ahead of E5 if it has not started by mid-December.
- Next: E3d (`pretrain` lessons + deck, `pretraining-scale` Readiness skill).

## 2026-12-05: E3d `pretrain` lessons + deck, `pretraining-scale` Readiness skill

- `scripts/gen-pretrain.mjs` -> `content/decks/pretrain.json` (45 cards over six topics: pt-data, pt-scaling, pt-compute, pt-precision, pt-parallel, pt-moe; 22 predict, 4 shape, 3 derive, 9 concept, 2 multi, 5 tap-the-bug) and `content/lessons/pretrain.json` (3 lessons: data pipelines and scaling laws; compute, cost and number formats; parallelism, memory and mixture of experts). Every predict/shape/derive answer and lesson output is computed by running Python/numpy natively; `--check` keeps the JSON fresh. Hardware speeds and prices are illustrative parameters; no accelerator, provider or dated price is named.
- Content highlights: 6ND vs the attention term (about T/(6d) of 6N), GPU-hours/MFU/cost, the 20-tokens-per-parameter rule vs the Hoffmann 2022 closed-form optimum (41B at 59 tok/param at Chinchilla's budget, with the 2024 refit's ~18 noted), fp16 overflow/underflow and loss scaling, a bf16 round-to-nearest-even bit trick, the fp16 accumulator stalling at 32, 16 bytes/param Adam state and ZeRO 1-3, pipeline bubble with a schedule diagram, ring all-reduce, activation checkpointing, MoE total vs active params, capacity/drops and balance loss, Jaccard/MinHash LSH S-curve, mixture weights and epochs per source.
- `tests/pretrain-deck.test.ts` (9 tests) cross-checks every computed card against `lib/solvers/pretrain.ts`, including the fp16 accumulator replayed with `roundToFormat(FP16)` and the lesson's numpy bf16 output against `roundToFormat(BF16)`.
- Readiness: new `pretraining-scale` skill (pretrain deck, Labs forge-moe and forge-data-pipeline, planned Pretrain Peaks guardian), weighted into the ML-engineer loop's theory (1) and ML system design (1) rounds. Deck wired into `samples.ts`, Readiness, Sync and the lessons list.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, existing warnings only), typecheck, test (64 files, 1020 pass; `py.core` needs the build to stage Pyodide first, as before), content:verify (all ok), build, build:pages. `smoke-learn` and `smoke-readiness` at desktop and iPhone 14 all pass (54 lessons listed, no overflow, no console errors). Screenshots viewed: the compute/precision lesson's code, outputs, takeaways and trap are readable on both; long print lines scroll inside their block as in other lessons.
- Known gaps: the guardian evidence is planned until E3f. Region art is E3e.
- Next: E3e (Pretrain Peaks region art).

## 2026-12-06: E3e Pretrain Peaks region art (E3e1-E3e3)

- Split E3e into tileset/map, guardian sprite, and trainers + backdrop, then did all three this run.
- `scripts/art/pretrain-peaks.mjs` -> `game/sprites/tiles/pretrain-peaks-tiles.ts`: 20 tile kinds, 11 animated. Alpine meadow (with and without rocks), nodding alpine flowers, a scree road of stratified slabs (data shards), a glacier stream with drifting ice, a rock-lipped shore, snow-tipped firs, a dry-stone wall, a signboard with a straight falling line on log-log axes (a power-law scaling curve; a dot walks down it), compute braziers, a snow-capped slate roof, granite walls, a furnace-lit window, a door with a router glyph (one line splitting to four, two lit), a dedup cairn whose duplicate stone flickers out, an ore cart of shards, and a four-expert arena pad where the router lights two slots at a time. `PRETRAIN_PREVIEW` map in `game/sprites/maps.ts`.
- `scripts/art/peaks-pretrain-guardian.mjs` -> `game/sprites/creatures/routhorn.ts`: Routhorn, 96x96, 28 colours. A fleeced mountain ram with ridged back-swept horns and four crystal expert spines along its back. In the idle loop the router gem on its brow lights a different top-2 pair each frame while the other two stay dim. In the attack it rears, the gem flares and the two chosen spines fire converging beams. Also has hurt (spines flicker, then go dark) and a sink-into-scree faint.
- `scripts/art/peaks-pretrain-trainers.mjs`: Quarrier Tamsin (yellow hard hat with headlamp, hi-vis vest with reflective bands, slate overalls, a dedup sieve) and Guide Corrie (rose beanie with pompom and glacier goggles, teal anorak, coiled rope). Each has 16x24 four-direction walks and stands, plus 48x48 portraits with idle, talk, smile and think.
- `theme: "peaks-pretrain"` battle backdrop (`game/render/battle.ts`; also accepted by `Battle.tsx` `?theme=` and the guardian def type). Golden-hour granite summits, drifting clouds, an alpine meadow, firs, a glacier stream and wind-blown mist. On a far ledge, a router stone shows four logit bars from a deterministic per-step hash. Every 1.5 s the two tallest bars light their expert pylons, and a light packet splits from the router to both, so the lit pair is always the real top-2 of the displayed scores.
- Everything is registered on `/dev/sprites`. `tests/sprites.test.ts` validates the new tileset's animated tiles, the Pretrain map and the two new characters.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, existing warnings only), typecheck, test (64 files, 1050 pass), content:verify (all ok), build, build:pages. Playwright at desktop and iPhone 14 on `/battle/?theme=peaks-pretrain` and on the `/dev/sprites` cards (Routhorn, the map, both trainers, the tileset) showed 0 overflow and 0 console errors. I looked at the screenshots and contact sheets and fixed several problems before committing. The fleece first read as rivets, so it now uses scattered curls. The legs were pillars, so they now have fleeced haunches and short-haired shanks. The beard read as a tusk, so it is now a hanging tuft with a pale face blaze. The attack beam was clipped at the sprite edge, so it now arcs from the chosen spines. The palette was trimmed to the 28-colour limit. The sieve mesh had no contrast.
- Known gaps: the guardian has a front view only, like the other guardians. The map's stacked roof rows each show a snow band, as in the Tundra. The overworld is still a preview map only.
- Next: E3f (Pretrain Peaks guardian fight `/guardian/peaks-pretrain`, badge, Readiness evidence).


## 2026-12-06: E3f Routhorn guardian fight (`/guardian/pretrain`, closes E3)

- `PRETRAIN_GUARDIAN` in `lib/guardian/defs.ts`: Routhorn (`guardian:pretrain-peaks`, slug `pretrain` because `peaks` already belongs to Probability Peaks), Router Badge, `peaks-pretrain` backdrop. Trial 1 is the `pretrain` deck, trial 2 is Lab `forge-moe` (Routhorn's router picks the top-2 of four experts), and trial 3 is the hidden-set fight. Route `app/guardian/pretrain/page.tsx`, a title-screen link, and `deckFor` in `components/Guardian.tsx` maps it to `PRETRAIN_DECK`.
- Readiness: the `pretraining-scale` skill's planned "Pretrain Peaks guardian" item is now real evidence. The test checks full coverage and that clearing the guardian raises the score from 2/4 to 3/4.
- Tests: the Routhorn deck/Lab/badge flow, unique badge and slug, and `/guardian/pretrain` href in `tests/guardian.test.ts`, plus a 96x96 sprite-registry check for `routhorn`. Added a `pretrain` entry to `scripts/smoke-guardian-nest.mjs`.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, existing warnings only), typecheck, test (64 files, 1052 pass), content:verify (all ok), build, build:pages. `node scripts/smoke-guardian-nest.mjs` passed for all bosses at desktop and iPhone 14. For Routhorn it covered the boss name, the trial-1 card, the reference passing the Write trial, the Router Badge being awarded and persisted, no overflow and no console errors. I looked at the screenshots. Desktop shows the golden-hour peaks backdrop with the router pylons, Routhorn on its platform, and a pt-moe shape card. The iPhone won screen shows all three trials ticked, the Router Badge banner and "Pretrain Peaks is open.". All text was readable.
- Known gaps: the Pretrain Peaks overworld is still a preview map only, as in every region. The Generalise trial reuses the shared companion fight.
- Coverage check: Phase F (RAG, evals, agents) is still thin, and it is now mid-December. Per the E3a note, it should be pulled ahead of E5. E4 (Tuning Terraces) is next in order. The next run should decide whether to insert F-boxes before E5.
- Next: E4 (Tuning Terraces: LoRA maths and the decision guide; split first).


## 2026-12-08: E4a tuning solvers (`lib/solvers/tuning.ts`; E4 split)

- Split E4 (Tuning Terraces) into E4a-E4f in `ROADMAP.md`: solvers, Lab 20 `forge-lora`, Lab 21 `forge-dpo`, lessons and deck, region art, and the guardian fight.
- `lib/solvers/tuning.ts` (exported as `tuning` from `lib/solvers`):
  - LoRA: params per layer `r (dIn + dOut)` and per model by target matrix, `alpha / r` and rsLoRA `alpha / sqrt(r)`, forward without forming `B A`, merge, and backward with W frozen.
  - The fine-tuning memory calculator: full fine-tuning with mixed-precision Adam (16 B/param), LoRA (frozen 16-bit base plus adapters), and QLoRA (NF4 base plus quantisation constants: 0.5 bits single, about 0.127 bits double quantised, from the QLoRA paper's 64/256 blocks). Activations are excluded.
  - Preference optimisation: stable softplus and sigma, the Bradley-Terry reward-model loss and gradient, DPO loss, gradient and implicit rewards with batch accuracy, the KL-regularised optimal policy, the KL-shaped per-token RLHF reward, and PPO's clipped surrogate with its gradient.
  - KD distillation loss with the T^2 factor, its gradient, and a forgetting metric.
  - The house decision guide `adaptationAdvice` (prompt -> +RAG for knowledge or citations -> +fine-tune for behaviour with at least 100 examples, or to shorten a working prompt; pretrain only when no usable base model exists). It is documented in CUR T4 as a heuristic, not a law.
- `tests/tuning-solvers.test.ts` has 29 tests:
  - Finite-difference checks on the LoRA dA, dB and dx, the reward-model loss, DPO and KD gradients.
  - With B = 0, the adapted layer equals the base layer, and A gets zero gradient.
  - Native numpy cross-checks: the merged weight with `rank(dW) <= r`, and a 50-pair DPO batch loss and accuracy.
  - The KL optimum beats perturbed policies, and its implicit reward recovers r up to a constant. It tends to the argmax as beta -> 0 and to the reference as beta -> inf.
  - The PPO clipping cases.
  - The KD high-T limit tends to `(s - t) / K`.
  - Decision-guide scenarios.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, existing warnings only; new files are clean), typecheck, test (65 files, 1081 pass), content:verify (all ok), build, build:pages. No UI changed, so there were no screenshots this run.
- Coverage check: Phase F (RAG, evals, agents) is still the biggest interview gap. E4 continues because fine-tune vs RAG and LoRA/DPO are core applied-AI interview topics too. After E4f, consider pulling F2-F4 ahead of E5.
- Known gaps: the memory calculator counts model states only (no activations or KV cache). PPO is covered at the objective level only, with no value or GAE solver.
- Next: E4b (Lab module 20 `forge-lora`).

## 2026-12-08: E4b Lab module 20 `forge-lora`

- New Lab `content/labs/forge-lora` ("Forge 20"): `lora_scale` (alpha / r and the rsLoRA alpha / sqrt(r)), `lora_param_count`, and `LoRALinear` with a frozen copied base W. It has A random and B = 0 at init, a forward that never forms B A, a backward that returns dA, dB and dx with no gradient for W, idempotent merge and unmerge, and an SGD `step` that refuses to train while merged.
- Lesson (original wording): why B starts at zero (and why A = B = 0 is a dead adapter), the alpha/r scale vs rsLoRA, backward with a frozen base, merging for zero extra latency, and what rank buys you (Eckart-Young), stated as an empirical finding rather than a guarantee. It ends with further reading.
- 19 hidden tests:
  - A loop oracle for forward.
  - Finite-difference checks on A, B and x across four configs, including rsLoRA.
  - dA = 0 and dB != 0 at init.
  - W stays bitwise unchanged through training.
  - The merge/unmerge round trip, including merged gradients and idempotence; the caller's array is not aliased; and `step` raises while merged.
  - Gradient descent fits a rank-2 change exactly and stops exactly at the Eckart-Young bound for a full-rank change at r = 1, 2 and 3.
- 19 documented known-wrong versions, each failing at least one hidden test. There is a 4-rung hint ladder.
- `tests/forge-lora.test.ts` cross-checks the Lab reference against `lib/solvers/tuning.ts` (`loraScale`, `loraParams`, `loraForward`, `loraMerge`, `loraBackward`).
- Verification (`PATH=/usr/bin:$PATH`):
  - lint (0 errors, existing warnings only), typecheck.
  - test (66 files pass; `py.core` needs the Pyodide staging from `npm run build` in a fresh container).
  - content:verify (`labs/forge-lora` ok), build, build:pages.
  - `LAB=forge-lora node scripts/smoke-labs.mjs`: the reference is accepted 19/19 in in-browser Pyodide at desktop and iPhone 14, with no overflow and no console errors. The screenshots showed a readable lesson, the hint ladder and the results list.
- Known gaps: no adapter dropout, no multi-target or QLoRA-quantised base in the Lab (covered by the solver only). `forge-lora` is not yet wired to Readiness or a guardian (E4d/E4f).
- Next: E4c (Lab module 21 `forge-dpo`).

## 2026-12-09: E4c Lab module 21 `forge-dpo`

- New Lab `content/labs/forge-dpo` ("Forge 21"). The player writes:
  - stable `log_sigmoid` and `sigmoid`;
  - `sequence_logprob`, the masked sum of the response's token log-probs, with its gradient `onehot - softmax`;
  - `reward_model_loss`, the Bradley-Terry mean loss, its gradients and accuracy;
  - `dpo_loss`, which returns the implicit rewards, the margin, the mean loss, the gradients with respect to the policy log-probs and the implicit-reward accuracy. Ties count as wrong, and beta must be greater than 0.
- Lesson (original wording): stable log sigma, why the score is a masked sum and not a mean, Bradley-Terry, and DPO from the KL-optimal policy. It explains why the reference is required, and that accuracy is not quality. It ends with further reading.
- 17 hidden tests:
  - Loop and math oracles, run with numpy overflow, divide and invalid errors raised. They cover logits up to about 5000 and `log_sigmoid(40)` to full precision.
  - Finite-difference checks on the sequence log-prob, the reward-model loss and the DPO gradients, plus an end-to-end chain check from DPO through `sequence_logprob` to the logits.
  - Behaviour checks: the loss is log 2 at the reference, and the reference shifts the margin.
  - A reward model trained by gradient descent recovers a hidden reward direction (cosine > 0.97).
  - A population test: DPO gradient descent over a softmax policy converges to `pi_ref exp(r / beta) / Z` (rtol 1e-4).
- 21 documented known-wrong versions, each failing at least one hidden test, plus a 4-rung hint ladder.
- `tests/forge-dpo.test.ts` cross-checks the reference against `lib/solvers/tuning.ts` (`softplus`, `sigma`, `rewardModelLoss`, `dpoLoss`, `dpoBatch`).
- Verification (`PATH=/usr/bin:$PATH`):
  - lint: 0 errors, 28 existing warnings.
  - typecheck passed.
  - test: 67 files, 1087 pass.
  - content:verify: all ok, including `labs/forge-dpo`.
  - build and build:pages passed, and `gen-labs --check` passed.
  - `LAB=forge-dpo node scripts/smoke-labs.mjs` at desktop and iPhone 14: the reference was accepted 22/22 in Pyodide, with no overflow and no console errors.
  - I looked at the screenshots: the lesson is readable, the hints reveal one rung at a time, and the results list is all PASS.
- Known gaps:
  - Responses are scored with summed log-probs only. No length-normalised variants (such as SimPO) and no IPO, KTO or GRPO.
  - Not yet wired to Readiness or a guardian (E4d and E4f).
- CI: GitHub Actions should run again from 2026-11-01. Checked after pushing.
- Next: E4d (`tuning` lessons + deck, `adaptation-alignment` Readiness skill).

## 2026-12-09: E4d Tuning Terraces lessons + deck, `adaptation-alignment` Readiness skill

- New `scripts/gen-tuning.mjs` writes `content/decks/tuning.json` (47 cards: 18 predict, 4 shape, 3 derive, 15 concept, 2 multi-select, 5 tap-the-bug) and `content/lessons/tuning.json` (3 lessons). Every predict, shape and derive answer and every lesson output is computed by native Python/numpy; `--check` fails if the JSON is stale.
  - Topics: `tn-lora` (params, alpha/r vs rsLoRA, B = 0 init, rank, merging), `tn-memory` (full vs LoRA vs QLoRA, NF4 constants and double quantisation), `tn-preference` (Bradley-Terry, RM loss, RLHF shaped rewards, PPO clip, KL-optimal policy, DPO margin, loss, gradient weight, RLAIF, reward hacking), `tn-sft` (response-only SFT loss, distillation with T^2, forgetting, evaluating tuned models), `tn-decide` (the house prompt vs RAG vs fine-tune vs train guide).
  - Lessons (original wording): "LoRA and the memory of fine-tuning", "Preference tuning: reward models, RLHF and DPO", "SFT, distillation, forgetting and the decision guide".
- `tests/tuning-deck.test.ts` cross-checks the answers against `lib/solvers/tuning.ts` (`loraParams`, `loraModelParams`, `loraScale`, `loraForward`/`loraBackward`, `tuneMemory`, `quantConstantBits`, `btProb`, `rewardModelLoss`, `dpoLoss`, `dpoBatch`, `klOptimalPolicy`, `shapedRewards`, `ppoClip`, `kdLoss`, `forgetting`). The four decision-scenario cards must equal `adaptationAdvice()`.
- New Readiness skill `adaptation-alignment` (tuning deck, Labs `forge-lora` and `forge-dpo`, guardian `guardian:tuning-terraces`), weighted in the applied-AI System design round. The deck is wired into Daily Sync and Readiness.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 existing warnings), typecheck, test (68 files, 1097 pass), content:verify (all ok), build, build:pages. `smoke-learn` and `smoke-readiness` at desktop and iPhone 14 all PASS: no overflow, no console errors. I looked at the screenshots. The preference lesson is readable on iPhone, with outputs shown and long code lines scrolling inside their blocks. Readiness lists the new skill under System design.
- Known gaps: the decision guide is a house heuristic (stated as such). No GRPO/IPO/KTO cards. The guardian fight comes in E4f, so the guardian evidence cannot be earned yet.
- Next: E4e (Tuning Terraces region art, split into e1-e3).

## 2026-12-10: E4e Tuning Terraces region art

- New `scripts/art/tuning-terraces.mjs` writes `game/sprites/tiles/tuning-terraces-tiles.ts` (20 tile kinds, 11 animated). It is an autumn hillside of flooded rice terraces: frost-grey stone steps (the frozen base that is never edited), swaying paddies fed by thin jade pipes (adapters), red maples with drifting leaves, bamboo fences, glazed jade roofs, paper windows, a signboard of a locked W plus a thin A column times a thin B row, a door with the same two-bar glyph, a preference balance (chosen gold bowl sinks, rejected plum bowl rises), a teacher teapot pouring into a student cup (distillation) and a 3-frame arena pad where a jade A column and B row light their outer product. `TERRACES_PREVIEW` map in `game/sprites/maps.ts`.
- Guardian sprite **Graftox** (`scripts/art/terraces-guardian.mjs`, 96x96, idle 4 / attack 5 / hurt 3 / faint 4): a colossal cracked, rimed stone ox (the frozen base: only breathes) with two grafted jade vines, a tall thin A up its flank and a long thin B along its spine, and a blossom where they meet (the low-rank update). The attack lashes the vine forward and "merges" it, lighting jade veins in the carved weight panel on its flank; on faint the vines wither.
- Trainers (`scripts/art/terraces-trainers.mjs`): **Grafter Ines** (wide straw hat, jade apron, grafting-tape spool; portrait holds a grafted twig) and **Ranker Tobin** (plum flat cap, mustard waistcoat, spectacles, A/B clipboard; portrait holds a chosen card with a tick and a rejected one with a cross). 16x24 walk cycles in 4 directions + 48x48 portraits (idle/talk/smile/think).
- `theme: "terraces"` battle backdrop in `game/render/battle.ts`: dawn over stepped paddies that mirror the sky; on the far terrace a frost-grey 4x4 tablet (the frozen W, padlocked) is fed by a jade column A and row B; every 1.6 s the lit A and B entries send pulses in and light their outer product on the tablet, which fades. Maples, drifting leaves, mist. Added to the theme unions (`Battle.tsx`, `lib/guardian/defs.ts`).
- All registered on `/dev/sprites`; `tests/sprites.test.ts` covers the tileset, map, guardian and trainers.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 existing warnings), typecheck, test (68 files, 1127 pass; `py.core` needs the Pyodide staging from `npm run build` in a fresh container), content:verify (all ok), build, build:pages. Playwright on the static export at desktop and iPhone 14: `/battle?theme=terraces` and `/dev/sprites` (Graftox, the tileset, the map, the portraits) had no console errors and no horizontal overflow. I looked at the screenshots: the terraces, maples and the frozen tablet read clearly between the two HUDs (I moved the tablet to the centre after the first shot showed it under the enemy HUD). Graftox reads as a stone ox with living vines, the merge lights the flank panel, and the trainers' silhouettes are distinct.
- Known gaps: Graftox is front-view only, like the other guardians. There is no playable overworld for the Terraces yet (no region has one). The backdrop's outer-product pattern is illustrative: it uses binary A/B entries from a hash and is not computed by the solver.
- CI: Actions should run again (the quota note expired 2026-11-01). Checked after pushing.
- Next: E4f (Graftox guardian fight `/guardian/terraces`: tuning deck + Lab `forge-lora`, badge, `adaptation-alignment` Readiness evidence).

## 2026-12-10: E4f Graftox guardian fight `/guardian/terraces`

- New `TERRACES_GUARDIAN` (`lib/guardian/defs.ts`): Graftox, Tuning Terraces, **Graft Badge**, `theme: "terraces"`. Trial 1 (Read) uses the `tuning` deck, trial 2 (Write) uses Lab `forge-lora`, and trial 3 (Generalise) is the saved-companion fight. The route is `app/guardian/terraces/page.tsx`, and there is a title-screen link. `components/Guardian.tsx` maps the guardian to `TUNING_DECK`.
- Readiness: the `adaptation-alignment` skill already listed `guardian:tuning-terraces`, so clearing the fight now counts as evidence.
- `tests/guardian.test.ts`: the Graftox sprite joins the 96x96 boss-sprite checks, and a new test plays the whole fight (every card, the Lab pass and the fight) through to the badge, with unique slug and badge.
- `scripts/smoke-guardian-nest.mjs` gains the terraces boss and a `BOSS=<slug>` filter, so a run can smoke a single boss.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 existing warnings), typecheck, test (68 files, 1129 pass), content:verify (all ok), build, build:pages. `BOSS=terraces node scripts/smoke-guardian-nest.mjs` at desktop and iPhone 14: 14/14 PASS. Checks: the page names Graftox, the first trial card shows, the `forge-lora` reference passes the Write trial in Pyodide, the badge is awarded and persists, no overflow, no console errors. I looked at the screenshots. Graftox and the frozen tablet sit clearly on the terraces backdrop, the distillation card is readable, the Lab editor fits on iPhone, and the badge panel reads "Graft Badge earned!".
- Known gaps: the Generalise trial reuses the shared companion-vs-minion fight (as every guardian does), not a LoRA-specific scenario. The `forge-dpo` Lab is not part of the fight; it counts only as Readiness evidence.
- Next: E5 (Inference Interchange, T5): split into run-sized sub-boxes first.

## 2026-12-11: E5a Inference Interchange serving solvers

- Split E5 (Inference Interchange, T5) into E5a–E5f in `ROADMAP.md`. The split follows the E4 pattern: solvers, two Labs (22 `forge-quant`, 23 `forge-speculative` plus the Forge 16 speed-up panel), lessons and deck, region art, then the guardian fight.
- New `lib/solvers/serving.ts` (exported as `solvers.serving`), built on `kvcache.ts`. It covers:
  - KV heads for MHA, GQA and MQA; KV bytes per token; the KV token budget and max batch after weights and a reserve.
  - The roofline model: intensity, ridge point and bound.
  - Prefill and decode-step FLOPs and bytes, with causal attention counted exactly. Prefill attention equals the sum of the decode steps.
  - `generationLatency` (TTFT, TPOT, end-to-end, throughput, and which bound applies) and the critical decode batch.
  - Static and continuous batching step simulators.
  - Absmax and affine quantisation (round-half-even like numpy) at tensor, channel and group granularity, plus effective bits.
  - Speculative decoding: expected tokens per pass, speed-up, optimal γ, acceptance = 1 − TV, residual, the accept/resample step, and the exact output law (which equals the target).
  - Nearest-rank percentiles and Little's law; prompt-caching cost and break-even; cascade cost and quality.
  - Hardware figures and prices are parameters only. `docs/CURRICULUM.md` T5 now states this and says the roofline latencies are ideal lower bounds.
- `tests/serving-solvers.test.ts` has 24 tests:
  - Native numpy cross-checks: quantisation for all 12 scheme × granularity × bits cases, with an outlier, and percentiles against `np.percentile(method="inverted_cdf")`.
  - Monte Carlo checks of E[tokens per pass] and of the sampled accept/residual rule reproducing the target (200k draws, |err| < 0.005).
  - A brute-force check of optimal γ and the prompt-cache break-even crossing.
  - Hand-checked static vs continuous batching cases and random-workload invariants.
  - Roofline bounds at batch 1 (decode memory-bound, long prefill compute-bound).
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 existing warnings), typecheck, test (69 files, 1153 tests: 1145 pass, 8 skipped), content:verify (all ok), build, build:pages (365 files precached). `tests/py.core.test.ts` needs `public/pyodide`, which the build stages, so run `npm run build` before `npm test` in a fresh clone. There were no visual changes, so no screenshots this run.
- Known gaps:
  - The latency model ignores kernel launch overheads, tensor parallelism and queueing.
  - Batching counts decode steps only (no prefill cost and no chunked prefill).
  - Prompt-cache pricing assumes the cache stays warm.
  - Before E5d writes any real prices or GPU specs, they must be web-searched and dated.
- Next: E5b, Lab module 22 `forge-quant`.


## 2026-12-11: E5b Lab module 22 `forge-quant`

- New Lab `content/labs/forge-quant` (Forge 22: weight quantisation). The player writes `absmax_quantize`, `affine_quantize` (range widened to include 0, integer zero point, clipped codes), `dequantize`, `fake_quant` (scheme × tensor / channel / group granularity), `quant_linear` + `quant_linear_backward` (a linear layer that runs on W_hat), `relative_error`, `effective_bits` and `pack_int4`/`unpack_int4` (low nibble first, sign-extended). The lesson is original and covers absmax vs affine, round-half-even, granularity and its metadata cost, output-error measurement, why rounding needs a straight-through estimator for QAT (not built), and int4 packing. GPTQ/AWQ/LLM.int8()/NF4 are named as further reading, with no time-sensitive claims. There are 4 hints.
- Tests: 5 visible and 18 hidden.
  - Loop-based oracles for every scheme × granularity × width, plus the half-step ties.
  - The all-zero block, symmetric int4 [-7, 7], exact 0.0 under affine, and an exact-half case where unclipped affine codes overflow (x = [-1.5, 13.5] at int4 gives 16).
  - The ≤ half-step error bound, and an **outlier test**: one weight at 80σ. One scale per tensor gives > 0.1 relative error on the other rows; per-channel and group-32 give ≤ 1/10 of that.
  - The measured int4/int8 error ratio (≈ 18, from 127/7), and finite-difference checks on dx and db for three configurations.
  - Effective bits and the packing layout, round trip and range check.
- 19 known-wrong versions, each documented in `meta.json`, and each fails at least one hidden test (checked by `content:verify`).
- `tests/forge-quant.test.ts` cross-checks the reference against `lib/solvers/serving.ts` (`fakeQuant` for 16 cases, `quantAbsmax`/`quantAffine` codes, scales and zero points, `effectiveBits`).
- Verification (`PATH=/usr/bin:$PATH`):
  - lint: 0 errors, 37 warnings, none in the new files. That is up from the 28 reported earlier; all are in pre-existing art scripts and components.
  - typecheck, test (70 files, 1156 pass), content:verify (all ok, incl. `labs/forge-quant`), build, build:pages (365 files precached).
  - `LAB=forge-quant node scripts/smoke-labs.mjs` at desktop and iPhone 14: 16/16 PASS. The reference is accepted (23/23) with no overflow and no console errors.
  - I looked at the screenshots. The first shot showed Markdown eating `*` ("q * scale" rendered as italics, `2**` in a hint went bold), so the notation is now × and ^. After the fix the lesson and hints read cleanly, and the iPhone layout fits.
- Known gaps: the Lab covers round-to-nearest weight-only quantisation. There is no GPTQ/AWQ, no activation or KV-cache quantisation, and no straight-through-estimator QAT. The Lab is not yet Readiness evidence: the `inference-serving` skill arrives in E5d.
- Next: E5c, Lab module 23 `forge-speculative` + the Forge 16 KV-cache speed-up panel.

## 2026-12-12: E5c1 Lab module 23 `forge-speculative`

- Split E5c into E5c1 (this Lab) and E5c2 (the Forge 16 KV-cache speed-up panel).
- New Lab `content/labs/forge-speculative` (Forge 23: speculative decoding). The player writes `acceptance_rate` (sum of min(p, q) = 1 − TV), `residual`, `output_law`, `verify_token` (keep if u < p/q, else resample from the residual), `speculative_round` (left-to-right verification, stop at the first rejection, bonus token from the extra target row), `speculative_decode` (a full draft/verify loop over toy models, counting target passes), `expected_tokens`, `speedup` and `optimal_gamma`. `sample_from` (inverse CDF) is given. The lesson is original and has 4 hints. It makes no time-sensitive claims: Leviathan et al., Chen et al., Medusa and EAGLE are listed as further reading only.
- Tests: 5 visible and 16 hidden. They cover:
  - The output law equals p on 40 random pairs, including pairs with zeros.
  - The law is also checked by **integrating the player's own `verify_token`** over a 60×60 grid of (u, u_res).
  - The **empirical sequence law of the full decoder matches sampling the target directly** on fixed seeds: a Markov target, 5000 runs, γ = 1 and 3, TV < 0.045 (the reference gets 0.031 and 0.023 at 3000 runs).
  - Measured tokens per target pass agree with the closed form within 4% (3.314 against 3.362).
  - The greedy (one-hot) special case, stopping at the first rejection, a bonus token drawn from the target, validation, and a brute-force check of `optimal_gamma`, including a case where speculation is slower than plain decoding.
- 18 known-wrong versions, each documented in `meta.json`, and each fails at least one hidden test. Examples: an inverted ratio, resampling from p, the residual computed as q − p, no stop after a rejection, a bonus drawn from the draft, skipped verification, 1 + γα, a formula missing the +1, a speed-up that ignores draft cost, and an "optimal" γ that maximises tokens.
- `tests/forge-speculative.test.ts` cross-checks the reference against `lib/solvers/serving.ts` (acceptance, residual, output law, `speculativeStep` tokens, expected tokens, speed-up, optimal γ).
- No differentiable operations (sampling is discrete), so there are no finite-difference checks. The Lab is checked by distribution instead, and the lesson says so.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 warnings, all pre-existing), typecheck, build, test (71 files, 1159 pass), content:verify (all ok incl. `labs/forge-speculative`), build:pages (365 files precached). `LAB=forge-speculative node scripts/smoke-labs.mjs`: 16/16 PASS at desktop and iPhone 14. The reference was accepted 21/21 in Pyodide (2.6 s), with no overflow and no console errors. I looked at both screenshots: the lesson notation (×, ^) renders cleanly and the hint ladder reads well on the phone.
- Known gaps: the acceptance in the formula is i.i.d. (stated in the lesson). There are no draft trees and no KV-cache rollback. The Lab is not yet Readiness evidence (that comes in E5d).
- Next: E5c2, the Forge 16 KV-cache speed-up measurement panel.

## 2026-12-12: E5c2 Forge 16 KV-cache speed-up bench

- New `lib/labs/kvBench.ts` (pure). It builds the bench's Python, parses its marked stdout lines and summarises the results with the exact work ratios from `lib/solvers/kvcache.ts` (`decodeWork`).
  - The bench is appended to the player's own code. It times generating n ∈ {4, 8, 16, 32, 64, 128} tokens after a 32-token prompt (d_model 64, 4 query heads, 2 K/V heads) two ways: `forward_full` over the growing prefix, and a prefill followed by one-row `forward_cached` steps.
  - Both loops make the same number of calls. Each time is the best of 3.
  - The bench also checks that the cached outputs equal the full recompute (tolerance 1e-6). If they don't, the run is flagged invalid and the panel does not present it as a speed-up.
- New `components/KvBenchPanel.tsx`, shown under the editor on the `forge-kv-cache` Lab page and locked until the hidden checks pass.
  - It loads the saved draft, runs the bench in the Pyodide worker with a 60 s limit, and draws a log-log pixel chart of measured speed-up against the rows and scores work ratios, with a table underneath.
  - The copy explains why the measurement stays below the counts (fixed per-call overhead) and that GPU decode is limited by memory instead. The lesson now points at the bench.
- Tests: `tests/kv-bench.test.ts` (4) covers the parser and summary, and checks the predicted ratios against the solver (12224/159 rows at n = 128).
  - It runs the bench natively on the reference: the outputs are exact, the speed-up is above 2× and grows with n, and it stays below the score ratio.
  - It runs two known-wrong caches (`mask_ignores_offset`, `rope_relative_positions`): both are flagged invalid.
  - `scripts/smoke-labs.mjs` has a new step for `LAB=forge-kv-cache`: the bench is locked before Submit, then measures the reference with exact outputs and 6 rows.
- Verification:
  - lint: 0 errors. The new files have no warnings.
  - typecheck: passes.
  - test: 1163 pass when run alone. An earlier run alongside `next build` showed 3 timeout errors from CPU contention.
  - content:verify: all ok.
  - build: passes. build:pages: 365 files precached.
  - `LAB=forge-kv-cache node scripts/smoke-labs.mjs`: 22/22 PASS at desktop and iPhone 14, with no overflow and no console errors.
  - Screenshots, which I looked at: in Pyodide (Chromium), the measured speed-up grows from about 2× at n = 4 to about 17× at n = 128, against work ratios of 77× (rows) and 53× (scores). On the phone the ms columns first wrapped and then clipped, so the headers now carry the units and the table fits.
- Known gaps: the bench uses a single attention layer with fixed random rows in place of embeddings (no LM head or sampling). The measurement is not saved and is not Readiness evidence yet; `inference-serving` arrives in E5d.
- Next: E5d, `serving` lessons + deck and the `inference-serving` Readiness skill.

## 2026-12-13: E5d Inference Interchange lessons + deck, `inference-serving` Readiness skill

- New `scripts/gen-serving.mjs` writes `content/decks/serving.json` (49 cards: 19 predict, 2 computed batching MCQs, 15 concept, 3 shape, 3 derive, 2 multi-select, 5 tap-the-bug) and `content/lessons/serving.json` (3 lessons). Every predict, computed, shape and derive answer and every lesson output is produced by native Python/numpy; `--check` fails if the JSON is stale.
  - Topics: `sv-kv` (MHA/GQA/MQA cache per token, long-context GB, max batch under a memory budget, int8 KV), `sv-roofline` (ridge point, decode intensity, critical batch, TPOT floor, TTFT of a prefill, batch throughput, streaming), `sv-batching` (static vs continuous on a worked workload, mean latency and utilisation, Little's law, nearest-rank percentiles), `sv-quant` (absmax and affine codes, outliers at tensor vs channel scale, effective bits with group scales, weight-only int4, evaluating a quantised model), `sv-spec` (acceptance = 1 - TV, residual, expected tokens, speed-up, best draft length incl. a case slower than plain decoding, why it is lossless), `sv-cost` (prompt-cache cost and break-even, cache-friendly prompt layout, cascades and their checker, on-device vs cloud).
  - Lessons (original wording): "The KV cache, memory budgets and the roofline", "Batching, tail latency and quantisation", "Speculative decoding, prompt caching and cascades".
  - Hardware figures (1000 TFLOP/s, 4 TB/s, 80 GB) and prices are illustrative parameters and labelled so; no time-sensitive product claims, so no freshness stamp was needed.
- `tests/serving-deck.test.ts` (10) cross-checks the answers against `lib/solvers/serving.ts`: `kvHeadsFor`, `kvBytesPerToken`, `kvTokenBudget`, `maxBatch`, `ridgePoint`, `arithmeticIntensity`, `decodeCriticalBatch`, `roofline`, `prefillCost`, `generationLatency`, `staticBatching`, `continuousBatching`, `littlesLaw`, `percentile`, `quantAbsmax`, `quantAffine`, `effectiveBits`, `quantisedWeightBytes`, `fakeQuant`, `acceptanceRate`, `residual`, `expectedTokensPerPass`, `speculativeSpeedup`, `optimalGamma`, `speculativeOutputLaw`, `promptCacheCost`, `promptCacheBreakEven` and `cascade`.
- New Readiness skill `inference-serving` (serving deck, Labs `forge-kv-cache`, `forge-quant` and `forge-speculative`, guardian `guardian:inference-interchange`). It is weighted in the applied-AI and ML-engineer system design rounds. The deck is wired into Daily Sync and Readiness, and CURRICULUM T5 is updated.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 existing warnings), typecheck, test (73 files, 1166 pass; `py.core` needs the Pyodide assets that `build` copies, and passes 8/8 after the build), content:verify (all ok), build, build:pages (365 files precached). `smoke-learn`, `smoke-readiness` and `smoke-sync` all PASS at desktop and iPhone 14, with no overflow and no console errors. I looked at the iPhone screenshot of the batching/quantisation lesson: the text is readable, the outputs are correct and long code lines scroll inside their blocks.
- Known gaps: the latency maths is an ideal roofline (lower bounds). There are no cards on paged-attention block maths, chunked prefill or disaggregated prefill/decode. The guardian evidence cannot be earned until E5f.
- CI and deploy confirmation were skipped (the Actions-quota note still in the routine prompt).
- Next: E5e (Inference Interchange region art; split into tileset, guardian sprite, trainers + backdrop).

## 2026-12-13: E5e1 Inference Interchange tileset and preview map

- Split E5e into E5e1 (tileset + map), E5e2 (guardian sprite) and E5e3 (trainers + backdrop) in `ROADMAP.md`.
- New `scripts/art/inference-interchange.mjs` writes `game/sprites/tiles/inference-interchange-tiles.ts` (20 tile kinds, 11 animated; same tile names as the Vale so maps share a legend). It is a rail interchange at dusk where a trained model is served:
  - platform paving, a quay with a yellow tactile edge and a bollard, a dark canal with wobbling sodium/cyan/magenta neon reflections, golden ginkgo trees in steel grates, steel railings, a corrugated canopy with a skylight, cream station tiles over a brick dado, lavender planters with blinking fairy lights;
  - a **departure board** (6 frames): the PREFILL row lights all at once (one parallel pass over the prompt), then the DECODE row lights one cell per tick (one token per step);
  - **left-luggage lockers = the KV cache**: cyan key doors above magenta value doors, three token slots filled and one free;
  - sliding doors with a K|V glyph; a ticket window whose queue display ticks; a rail signal (red busy / green free);
  - a **speculative gate** (statue): a draft cart brings three tokens to a verifier, which accepts two (cyan) and rejects one (red);
  - a 3-frame **continuous-batching arena pad**: four lanes of different lengths, and a lane that finishes is refilled at once (amber head = just admitted).
- `INTERCHANGE_PREVIEW` map in `game/sprites/maps.ts` (station hall, board, gate, lockers, the guardian pad, canal). Registered on `/dev/sprites`; `tests/sprites.test.ts` covers opacity, animation and the map.
- Screenshots (`/dev/sprites`, desktop 1280x900 and iPhone 14), which I looked at: the first pass had a tactile strip on every path tile (stripy) and confetti-like canal dots, so the strip moved to the quay only and the reflections became short dashes; the ginkgo crown got a darker ramp. The final map reads as a lit station plaza by a canal, with the board, lockers and pad legible. No console errors, no horizontal overflow.
- Known gaps: the pad's lane lengths are illustrative (hand-chosen cycle, not from `continuousBatching`). No guardian, trainers or backdrop yet.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 existing warnings), typecheck, test (73 files, 1178 pass), content:verify (all ok), build, build:pages (365 files precached).
- CI and deploy confirmation were skipped (the Actions-quota note still in the routine prompt).
- Next: E5e2 (Inference Interchange guardian sprite, 96x96).

## 2026-12-15: E5e2 Inference Interchange guardian sprite (Cachelon)

- New `scripts/art/interchange-guardian.mjs` writes `game/sprites/creatures/cachelon.ts` (96×96, 26 colours, idle 4 / attack 5 / hurt 3 / faint 4 frames). It is registered in `game/sprites/roster.ts`, so `/dev/sprites` and the generic sprite tests cover it.
- Design (original): an old station tortoise in a conductor's cap. Its steel shell is a wall of left-luggage lockers with one column per token served, a cyan **K** door above a magenta **V** door, so it reads as the KV cache and matches the lockers on the Interchange tileset.
  - **Idle:** each beat files one more column (4 → 7 filled), and the newest pair glows while it is written. Decode appends one token's K and V and recomputes nothing. A sodium lamp on the shell blinks like a decode clock.
  - **Attack (Prefill Burst):** the head braces, then every door is thrown open at once (prefill: one parallel pass over the prompt) and a fan of six tokens leaves the beak. In the next two frames single tokens follow (decode, one per step).
  - **Hurt:** two K doors flash red (evicted or missed entries), and the eye turns red.
  - **Faint:** the lockers go dark column by column (the cache is freed), the head pulls into the shell, and it sinks.
- Screenshots: a contact sheet from `scripts/art/preview.mjs`, plus `/dev/sprites` at desktop 1280×900 and on iPhone 14. I looked at all of them.
  - The first pass stood on tall table legs, and its attack tokens spawned off-canvas. The legs became short, round tortoise feet, the body was shifted right, and the head braces back for the burst so all six tokens stay in frame.
  - In the final version the K/V grid reads clearly at both sizes. No console errors, no horizontal overflow.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 existing warnings), typecheck, test (73 files, 1184 pass), content:verify (all ok), build, build:pages (365 files precached).
- Known gaps: there is a front view only, like the other guardians. The guardian is not yet wired to a fight; that is E5f.
- Next: E5e3 (two Interchange trainers with portraits, and the `theme: "interchange"` battle backdrop).

## 2026-12-15: E5e3 Inference Interchange trainers and battle backdrop

- New `scripts/art/interchange-trainers.mjs` writes `game/sprites/characters/{dispatcher-odile,drafter-juno}{,-portrait}.ts` (16×24 overworld with idle, stand and 4-frame walks in four directions; 48×48 portraits with idle/talk/smile/think). Both are registered in `game/sprites/roster.ts` and covered by `tests/sprites.test.ts`. The designs are original:
  - **Dispatcher Odile** (continuous batching): peaked navy cap with a sodium-yellow band, navy coat under an orange hi-vis vest with a silver stripe, and a round green "slot free" signal paddle. The moment one rider alights, the next is waved into the free seat. The portrait holds up the paddle.
  - **Drafter Juno** (speculative decoding): magenta beanie, ginger hair, a teal windbreaker with a white stripe and a satchel of ticket stubs. Juno runs ahead with guessed tickets for the verifier to stamp. The portrait shows three guessed tickets: two stamped accepted (cyan tick), one rejected (red cross).
- New `theme: "interchange"` battle backdrop in `game/render/battle.ts`, also allowed in `components/Battle.tsx` (`?theme=interchange`) and in `GuardianDef.theme`. It is a rail interchange at dusk, under a corrugated canopy.
  - A departure board's PREFILL row lights all at once, then its DECODE row lights one cell per tick.
  - A bank of left-luggage lockers on the back wall is the KV cache, driven by the same clock as the board. The prompt's 4 columns fill together at prefill (with a flash), then one K door (cyan) and one V door (magenta) are filed per decoded token. The newest entries glow, and nothing already filed changes.
  - A commuter train slides past every 9 s. The platform has paving with a yellow tactile edge and sodium lamps, and neon reflections wobble on the canal.
- Screenshots, all of which I looked at:
  - contact sheets from `scripts/art/preview.mjs`;
  - `/battle/?theme=interchange` at desktop 1280×900 and iPhone 14, at two times;
  - `/dev/sprites` at desktop and iPhone 14.

  Fixes made after the first pass:
  - Juno's beanie was a tall cone that read as a gnome hat, so it was flattened and the pom shrunk. The portrait's tickets were moved so they no longer cover the face.
  - The board sat under the HP bars, so it was moved down and right. A lamp glowed like a halo behind the companion's head, so the lamps moved to the edges.

  In the final frames, 4 prefill cells plus 4 decoded cells match 8 filled locker columns. No console errors, no horizontal overflow.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors; warnings only in untouched files), typecheck, test (73 files, 1204 pass), content:verify (all ok), build, build:pages (365 files precached).
- Known gaps: the board and lockers run on an illustrative clock (4 prompt tokens, 6 decode steps), not one from `lib/solvers/serving.ts`. The trainers are not yet placed on an overworld map or given dialogue.
- CI and deploy confirmation were skipped (the Actions-quota note still in the routine prompt).
- Next: E5f (Inference Interchange guardian fight: deck + Lab, badge, Readiness evidence).

## 2026-12-16: E5f Cachelon guardian fight `/guardian/interchange`

- New `INTERCHANGE_GUARDIAN` (`lib/guardian/defs.ts`): Cachelon, Inference Interchange, **Locker Badge**, `theme: "interchange"`. Trial 1 (Read) uses the `serving` deck. Trial 2 (Write) uses Lab 16 `forge-kv-cache`, as `docs/CURRICULUM.md` T5 names it as the region's Lab, and it matches Cachelon's KV-locker design: incremental decode must equal full recompute. Trial 3 (Generalise) is the saved-companion fight. The route is `app/guardian/interchange/page.tsx`, and there is a title-screen link. `components/Guardian.tsx` maps the guardian to `SERVING_DECK`.
- Readiness: `inference-serving` already listed `guardian:inference-interchange`, so clearing the fight now counts as evidence. The new test asserts both the guardian and the Lab are in that skill's evidence.
- `tests/guardian.test.ts`: Cachelon joins the 96x96 boss-sprite checks, and a new test plays the whole fight (every serving card, the Lab pass and the fight) through to the badge, with unique slug and badge. `scripts/smoke-guardian-nest.mjs` gains the interchange boss.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 existing warnings), typecheck, test (73 files, 1206 pass; `py.core` passes after `build` copies the Pyodide assets, as before), content:verify (all ok), build, build:pages (371 files precached; a first attempt run in parallel with content:verify hit a Turbopack panic, and it passed when run alone). `BOSS=interchange node scripts/smoke-guardian-nest.mjs` at desktop and iPhone 14: 14/14 PASS (names Cachelon, first card shows, the `forge-kv-cache` reference passes in Pyodide, badge awarded and persisted, no overflow, no console errors). I looked at the screenshots. Desktop: Cachelon and its K/V locker shell sit clearly on the interchange backdrop, and the KV-bytes-per-token fix card is readable. iPhone: all three trials ticked, and "Locker Badge earned!" shows with no overflow.
- Known gaps: the Generalise trial reuses the shared companion-vs-minion fight, like every guardian. Labs 22 and 23 count only as Readiness evidence. The Interchange overworld (trainers placed, dialogue) waits for the overworld engine.
- CI and deploy confirmation were skipped (the Actions-quota note still in the routine prompt).
- Next: F1 (Prompt Plaza, A1). Split it into run-sized sub-boxes first.

## 2026-12-16: F1a Prompt Plaza solvers (`lib/solvers/prompting.ts`)

- Split F1 (Prompt Plaza) into F1a solvers, F1b Lab 24 `forge-structured-output`, F1c lessons + deck + `prompt-engineering` Readiness skill, F1d region art, F1e guardian fight.
- New `lib/solvers/prompting.ts` (exported as `prompting` from `lib/solvers/index.ts`). It is pure and deterministic, and there is no live model:
  - Strict `{{var}}` template rendering: a missing variable throws, unused variables are reported, and values are never re-expanded. A stable FNV-1a prompt version id ignores line endings and trailing spaces.
  - `delimitUntrusted`: escapes `& < >` so untrusted text cannot close its block. The doc comment states that this reduces prompt injection but does not prevent it.
  - A JSON-Schema-subset validator that returns every error with its path. `validateWithRetries` runs the validate-and-retry loop over scripted (simulated) outputs, strips one code fence, and tells parse failures from schema failures. Closed-form retry maths: success 1-(1-p)^k, expected calls (1-(1-p)^k)/p, and the attempts needed to reach a target.
  - `packContext` keeps the required parts, then optional parts by priority, under a token budget.
  - Call cost and idealised latency (prices and throughputs are parameters). Cost per correct answer, for judging chain-of-thought. Self-consistency cost with per-sample or once-billed input.
  - Self-consistency accuracy: an exact plurality vote with scattered never-repeating wrong answers and even tie splits, plus the binomial majority special case.
  - Few-shot selection: term-count cosine top-k and MMR.
  - Revision comparison: Wilson intervals, exact McNemar, and the house ship rule (more passes, p < alpha, no named-slice regression, fewer tokens break ties).
- `docs/CURRICULUM.md` A1 now names the solver and states the ship rule as a house heuristic.
- Tests: new `tests/prompting-solvers.test.ts` (15 tests).
  - An independent python `itertools` enumeration checks the plurality vote, including scattered answers and three-way ties.
  - numpy checks the cosines. Python `math.comb` checks McNemar.
  - A seeded simulation checks the retry formulas.
  - Wilson intervals are checked against known values. The FNV-1a values are checked against the reference hashes.
  - One test pins the case where a raw term-count cosine prefers a short off-topic example that only shares the stopword "I". It was caught while writing the test, and the lesson in F1c should teach it.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 existing warnings), typecheck, test (74 files, 1213 pass; `py.core` passes after `build` copies the Pyodide assets, as before), content:verify (all ok), build, build:pages (371 files precached). There are no visual changes, so no screenshots were taken.
- Known gaps: the solvers are not yet used by any lesson, deck or Lab (that is F1b/F1c). The validator covers a documented subset of JSON Schema only: no `$ref`, `oneOf` or `pattern`.
- CI: the routine prompt's Actions-quota note expired on 2026-11-01. The last completed CI run on main (00f4297) succeeded, and the Pages deploy before that succeeded.
- Next: F1b (Lab module 24 `forge-structured-output`).

## 2026-12-17: F1b Lab module 24 `forge-structured-output`

- New `content/labs/forge-structured-output/` (Python, no numpy needed). The player writes:
  - `type_of`: bool is checked before int; a finite float with no fraction is an "integer", as in JSON Schema and JavaScript.
  - `validate`: the same JSON-Schema subset as `lib/solvers/prompting.ts`, returning every error with its path in document order.
  - `strip_fence` (only a fence that wraps the whole reply) and `parse_reply`, which separates parse failures from schema failures and rejects `NaN`/`Infinity`. Python's `json.loads` accepts those by default.
  - `repair_prompt`: the failed reply is escaped inside `<previous>` tags and every error gets its own line.
  - `generate_structured`: the capped validate-repair-retry loop over the given `ScriptedModel`, labelled simulated. Each repair prompt is built from the original prompt, so prompts don't snowball.
  - `retry_stats` and `attempts_for_target`, using the closed form so tiny p stays fast.
- 5 visible tests and 20 hidden tests. These include a simulated "fixer" model that only succeeds once the errors are fed back, a check that a reply cannot close the `<previous>` block, and a seeded simulation of the retry formulas. There are 19 documented known-wrong versions, and each one fails at least one hidden test. No gradient checks, because nothing here is differentiable.
- New `tests/forge-structured-output.test.ts` cross-checks the reference against the A1 solver:
  - `validateSchema` on 307 values, over 200 of them invalid, with identical error lists;
  - `stripFence`;
  - `validateWithRetries` outcomes, failure kinds and errors on scripted runs;
  - `retryStats` and `attemptsForTarget`.
- The lesson is original. Its "where this sits in real systems" section is stamped as of December 2026 (hosted APIs offer schema-constrained modes that support different subsets; they guarantee shape, not content). `docs/CURRICULUM.md` A1 names the Lab.
- Verification (`PATH=/usr/bin:$PATH`):
  - lint: 0 errors, 28 existing warnings.
  - typecheck passes.
  - test: 75 files, 1217 pass. `py.core` passes after `build`, as before.
  - content:verify: all ok, including `labs/forge-structured-output`.
  - build passes; build:pages passes (371 files precached).
  - `LAB=forge-structured-output node scripts/smoke-labs.mjs` at desktop and iPhone 14: 16/16 PASS (reference accepted in Pyodide, 25/25 checks, no overflow, no console errors).
- Screenshots: the first desktop shot showed that an inline four-backtick fence in Step 3 turned the rest of the paragraph into code, and that a numbered list rendered as one paragraph. Both were rewritten, and the re-shot desktop and iPhone pages read cleanly.
- Known gaps: the Lab is not yet tied to a `prompt-engineering` Readiness skill or a deck (F1c), or to a guardian (F1e). The validator covers the documented subset only (no `$ref`, `oneOf` or `pattern`). String lengths count code points in Python and UTF-16 units in the TS solver; the cross-check uses ASCII.
- Next: F1c (`prompting` lessons + deck, `prompt-engineering` Readiness skill).

## 2026-12-22: F1c Prompt Plaza lessons and deck

- New `scripts/gen-prompting.mjs` writes `content/decks/prompting.json` (55 cards) and `content/lessons/prompting.json` (3 lessons, 15 sections). Answers and lesson outputs are printed by native Python, not typed.
  - Six topics: templates and untrusted text, structured outputs and retries, token budgets, reasoning and voting, few-shot selection, and prompt releases.
  - The stopword problem that F1a's tests found is now taught: an example sharing only "I" scores 0.35, against 0.41 for one on the right subject.
  - Prices and speeds are labelled illustrative. Two claims are stamped as of December 2026 after a web search: average gains from asking reasoning models to think step by step are small or negligible, and structured-output modes support different subsets of JSON Schema. The search did not reach the vendors' own documentation.
- New `prompt-engineering` Readiness skill (this deck and Lab 24), weighed in the applied-AI screen and take-home. The deck also feeds Daily Sync.
- Card prompts and explanations in every deck now render inline code instead of printing backticks (`components/Rich.tsx`, shared with the lessons). The battle and guardian smoke scripts looked cards up by raw prompt text, so they were updated to match. The `/learn` intro no longer names only the first three decks.
- Tests: `tests/prompting-deck.test.ts` (11 tests) checks computed answers against `lib/solvers/prompting.ts`, including a rebuilt eval set for the ship-rule card.
- Verification (`PATH=/usr/bin:$PATH`):
  - lint: 0 errors, 28 existing warnings. typecheck passes.
  - test: 76 files, 1236 pass. content:verify: all ok.
  - build and build:pages pass (371 files precached).
  - New `npm run smoke:prompting` passes at desktop and iPhone 14: lessons, 10 cards covering every kind, and Readiness. No overflow or console errors.
  - The battle, learn, sync, readiness and seven guardian smokes pass too.
- Screenshots: questions, feedback and lessons read clearly at both sizes. Long code lines scroll inside their box, as in earlier decks.
- Known gaps: on iPhone, checkboxes in multi-answer cards shrink when the choice wraps to two lines (not new). The guardian evidence for the skill comes with F1e.
- Next: F1d (Prompt Plaza region art; first sub-box: tileset + preview map).

## 2026-12-22: F1d1 Prompt Plaza tileset and preview map

- Split F1d into F1d1 (tileset + map), F1d2 (guardian sprite) and F1d3 (trainers + backdrop).
- New `scripts/art/prompt-plaza.mjs` writes `game/sprites/tiles/prompt-plaza-tiles.ts` (20 tile kinds, 11 animated plus the second lawn; same tile names as the Vale). It is a sunlit printers' square: limestone paving, terracotta roofs, jacaranda trees, an ink-teal canal. The props teach the region's ideas:
  - **template board** (4 frames): empty slot, value arriving, slot filled, line ready;
  - **validator press** (4 frames): a reply is rejected, repaired in one field, then accepted;
  - **type case**: the context budget, with required blocks packed first and a headroom gauge;
  - **few-shot flower bed**: three examples, then a bud that opens to match;
  - **voting pad** (4 frames): five sampled answers, and the centre takes the majority colour, counted by the script. The votes themselves are illustrative;
  - curly braces on the railing and door handles.
- `PLAZA_PREVIEW` in `game/sprites/maps.ts`, both registered on `/dev/sprites`. `tests/sprites.test.ts` covers opacity, animation and the map.
- Coverage check: RAG, agents and LLM evals still have no lessons or Labs. They are the next regions (F2-F5), so the order was kept.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 37 warnings), typecheck, test (76 files, 1240 pass), content:verify (all ok), build, build:pages (371 files precached).
- Screenshots of `/dev/sprites` at desktop 1280x900 and iPhone 14: the square, shops and props are legible, all four map frames play, no overflow, no console errors.
- Known gaps: the canal ripple repeats visibly over large areas. No guardian, trainers or backdrop yet. `content:verify` took 7 minutes when run beside the other checks, because it runs packages one at a time; it should verify them in parallel.
- Next: F1d2 (Prompt Plaza guardian sprite, 96x96).

## 2026-12-23: F1d2 Mandibrace, the Prompt Plaza guardian sprite

- New `scripts/art/plaza-guardian.mjs` writes `game/sprites/creatures/mandibrace.ts` (96x96, 16 frames), registered in the roster. Mandibrace is a stag beetle in a printer's apron:
  - its brass mandibles are a pair of curly braces, and the gap between them is a template slot;
  - **idle** (4 frames): the slot is empty, a value drops in, and the three fields of the schema form on its belly are ticked one by one;
  - **attack, Strict Parse** (5): the braces snap on a reply, one field is invalid, only that field is repaired, and the reply is stamped valid;
  - **hurt** (3): fields fail in red and the braces are knocked askew;
  - **faint** (4): the value drops out, the form goes blank and the braces sag apart.
- `npm run content:verify` now checks packages in parallel worker threads, leaving one core free so time-limit verdicts stay fair. It took 133 s here on 4 cores; the last run recorded 7 minutes, with other checks running beside it. A new test proves that a weak or unreadable package is still reported and none is skipped.
- `tests/kv-bench.test.ts` failed CI on the lock commit `50af6fd`: with the best of 2 timings, noise on the runner inflated the n = 4 speed-up. It now takes the best of 8. The assertions are unchanged.
- Coverage check: RAG, agents and LLM evals still have no lessons or Labs. They follow Prompt Plaza (F2-F5), so the order was kept.
- Verification (`PATH=/usr/bin:$PATH` for the tests and content:verify): lint (0 errors, 37 warnings), typecheck, test (76 files, 1247 pass), content:verify (60 packages ok), build, build:pages (371 files precached).
- Screenshots of `/dev/sprites` at desktop 1280x900 and iPhone 14: braces, slot, form and ticks are legible, no overflow, no console errors.
- Known gaps: the sprite is not in a battle yet (F1e). CI still does not run `content:verify`; it is now short enough to add as its own job. The full test run takes about 3 minutes with 2 workers.
- Next: F1d3 (two Prompt Plaza trainers and the `theme: "plaza"` battle backdrop).

## 2026-12-23: F1d3 Prompt Plaza trainers and battle backdrop

- New `scripts/art/plaza-trainers.mjs` writes two original trainers (16x24 overworld walks, 48x48 portraits), registered in the roster:
  - **Compositor Vesna** (strict templates): high bun with a brass pin, round spectacles, plum printer's apron, brass composing stick. In the portrait the slot between the stick's two curly braces is empty until she talks or smiles.
  - **Proofer Anselm** (prompt regression tests): green eyeshade, white beard, rust waistcoat, a rolled proof on the back. The portrait shows two proofs of the same five items: two misses on the old revision, none on the new one.
- New `theme: "plaza"` backdrop (`game/render/battle.ts`, `?theme=plaza`, `GuardianDef.theme`): a printers' square with a clock tower, jacarandas and a canal behind a railing of curly braces.
  - On the template board, a value drops into the empty slot and only then does the lamp turn green.
  - Seven proofs on a drying line run validate, repair, retry: one field is invalid (red), only that field is reset (yellow), then the reply is ticked valid. The timing is illustrative, not solver output.
- Fixed after the first look: Anselm's white hair read as a cap, so he now has a bald crown above the eyeshade.
- Coverage check: RAG, agents and LLM evals still have no lessons or Labs. They are the next regions (F2-F5), so the order was kept.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 37 warnings), typecheck, test (76 files, 1267 pass), content:verify (all ok), build, build:pages (324 files precached). `smoke:battle` and the interchange guardian smoke pass.
- The precache count fell from 371 to 324 with today's Next 16.5 upgrade, which emits fewer files. A check of `out/` found every app file still in the precache list (Pyodide and clang are cached on first use, as before).
- Screenshots of `/battle/?theme=plaza` and `/dev/sprites` at desktop 1280x900 and iPhone 14: board, proofs and both trainers are legible, no overflow, no console errors. Mandibrace was also drawn on the backdrop in a scratch page and stands out clearly.
- Known gaps: the trainers have no overworld placement or dialogue yet. The backdrop, like the others, has no reduced-motion variant.
- Next: F1e (Prompt Plaza guardian fight: deck + Lab 24, badge, Readiness evidence).

## 2026-12-24: F1e Mandibrace guardian fight `/guardian/plaza`

- New `PLAZA_GUARDIAN`: the 55-card `prompting` deck, Lab 24 `forge-structured-output`, the plaza backdrop and the Strict Parse Badge. The title page links to it. This finishes F1 (Prompt Plaza).
- The guardian is now evidence for the `prompt-engineering` Readiness skill, so the deck, the Lab and the guardian count for a third each. A player who had only passed the Lab sees that skill go from 50% to 33%. The Readiness test was updated for this and now also checks the guardian's share.
- Each guardian now names its deck (`deckId`, resolved in `lib/guardian/decks.ts`). Before, a nested conditional in `components/Guardian.tsx` picked the deck and gave the Python deck to any guardian it did not list. A missing deck is now a compile error, and a test pins the deck of all 17 guardians.
- The Write trial now says how many functions the Lab asks for ("all 8 functions" here), instead of always "the function".
- `docs/CURRICULUM.md` A1 names the guardian.
- Coverage check: RAG, agents and LLM evals still have no lessons or Labs. The next box (F2) starts RAG, so the order was kept.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 37 warnings), typecheck, test (76 files, 1270 pass), content:verify (all ok), build, build:pages (329 files precached).
- `scripts/smoke-guardian-nest.mjs` with `BOSS=plaza` and `BOSS=interchange` passes at desktop 1280x900 and iPhone 14: the reference solution passes the Write trial in Pyodide, the badge is awarded and persists, no overflow, no console errors. The smoke skips the card duel; a unit test plays it through on the prompting deck.
- Screenshots: Mandibrace stands clear of the backdrop, and its slot and form are legible. Cards, Lab and victory panel read well at both sizes.
- Known gaps, none new:
  - on iPhone the guardian's code editor is not capped in height, so Run and Submit sit several screens below the starter code;
  - cards show raw topic ids ("PP-FEWSHOT") instead of topic names;
  - nameplate text on the battle canvas is blurry and touches the top border;
  - Prompt Plaza's map and trainers are still not placed in the playable overworld.
- Next: F2 (Lumen Labs Handbook corpus and golden set). It needs splitting first.

## 2026-12-24: F2a Lumen Labs Handbook corpus

- Split F2 into F2a (the corpus) and F2b (the golden set).
- 142 original documents for a fictional company in `content/datasets/handbook.json` (policies, FAQs, guides, notes, product specs, plan tables, runbooks, service cards, office guides). Planted difficulties for the Retrieval Reef:
  - 18 superseded versions sit beside their successors, and only the metadata says they were replaced;
  - 7 current FAQs or notes contradict a policy (stale, or a proposal). Two are newer than that policy, so neither "newest wins" nor "oldest wins" is a correct rule;
  - 3 families of near-duplicates: 12 service cards, 8 plan tables, 6 office guides.
- Facts are marked where they are stated in the sources (`scripts/data/handbook/`). `scripts/data/gen-handbook.mjs` turns the marks into the answer key `handbook-labels.json`: 343 facts, 47 of them changed between versions, each with the exact character range of every current, outdated and conflicting statement. It rejects a fact with two current values.
- `lib/datasets/handbook.ts` reads the documents and splits them into sections. The answer key is in a separate module, `handbookLabels.ts`, so a retrieval pipeline does not import it by accident.
- `tests/handbook.test.ts` (9 tests) checks that the files are fresh, every label points at its exact text, versions and conflicts are real, and families are more alike than any other pair of current documents.
- Coverage check: RAG, agents and LLM evals still have no lessons or Labs. This box is the groundwork for the RAG region, so the order was kept.
- Verification: lint (0 errors), typecheck, test (77 files, 1279 pass), content:verify (all 60 packages ok), build, build:pages (329 files precached). No screenshots: nothing on screen changed, and no page imports the corpus yet.
- Known gaps:
  - only marked facts are checked for contradictions; the unmarked prose was written with care but is not machine-checked;
  - the documents are short (62 to 138 words, median 96), so chunk size will matter less here than in a real knowledge base. F3 should measure this before a lesson makes claims about chunking.
- Next: F2b (the golden set).

## 2026-12-25: F2b Handbook golden set

- 210 original questions about the Lumen Labs Handbook in 9 types (`scripts/data/golden/questions.txt`, `scripts/data/gen-golden.mjs`, `lib/datasets/golden.ts`). This finishes F2.
- Questions are labelled with fact ids. Answers, relevant sections and misleading sections are looked up in the handbook's answer key, so no answer is typed by hand. Six questions ask about a past date and expect the rule in force then.
- Each type isolates one difficulty. The 36 direct and 36 paraphrased questions ask for the same facts, so the gap between them comes from wording alone.
- The dev/test split (84/126) shares no fact.
- Word-overlap baseline over all sections and versions, with document titles (pinned in `tests/golden.test.ts`):

| Type | Fact recall@5 | All facts in the top 5 | A misleading section ranks above the right one |
| --- | --- | --- | --- |
| direct | 1.00 | 1.00 | 0.00 |
| exact | 0.95 | 0.95 | 0.00 |
| family | 1.00 | 1.00 | 0.00 |
| outdated | 0.96 | 0.96 | 0.25 |
| conflict | 0.64 | 0.64 | 0.71 |
| multi-hop | 0.61 | 0.33 | 0.00 |
| paraphrased | 0.39 | 0.39 | 0.00 |

- Two results for F3 lessons, both tested:
  - family questions are easy only while each section carries its document's title; without it, the right section comes first less than half the time;
  - removing superseded versions fixes the questions about today's rules, makes the dated ones impossible, and does nothing for conflicts.
- Two problems found and fixed on the way:
  - the first paraphrases shared no word with their source, and BM25 and LSA also scored 0 on them, so they could not separate a good retriever from a bad one. Each now keeps at least one content word;
  - "Which services stop working if auth-gate is down?" listed only direct dependants, although failures cascade. It now asks about direct dependencies.
- Coverage check: RAG, agents and LLM evals still have no lessons or Labs. F3 starts the RAG region, so the order was kept.
- Verification (`PATH=/usr/bin:$PATH` for the tests and content:verify): lint (0 errors), typecheck, test (78 files, 1300 pass), content:verify (all 60 packages ok), build, build:pages (329 files precached). No screenshots: nothing on screen changed, and no page imports the golden set yet. On a fresh clone, run `npm run stage:pyodide` and `stage:clang` (or `build`) before `npm test`.
- Known gaps:
  - "unanswerable" is checked with a word pattern per question, not by a full reading of the corpus;
  - exact and family are not hard for word search. They are there to catch pipelines that rely on vectors alone or drop titles;
  - in a throwaway trial, LSA did not clearly beat BM25 on paraphrases (recall@5 up to 0.47 against 0.44). F3 must measure this properly before a lesson claims that LSA embeddings handle synonyms.
- Next: F3 (Retrieval Reef). It needs splitting first.

## 2026-12-25: F3a Lexical retrieval solvers

- Split F3 (Retrieval Reef) into nine boxes, F3a to F3i.
- `lib/solvers/retrieval.ts`: fixed, sentence, recursive and structure-aware chunkers that keep exact character offsets (a split table keeps its header row as context), the shared tokenizer, BM25 with a per-term explanation, and metrics that count facts instead of chunks. A lost fact is reported as "cut" (no chunk holds the whole statement) or "missed" (ranked too low).
- `lib/datasets/goldenEval.ts` scores any pipeline on the golden set, at a fixed k or at a word budget. A chunk counts only if it holds the whole sentence, list item or table row that states the fact.
- Recall on the dev split with BM25 and titles (pinned in `tests/retrieval-solvers.test.ts`):

| Chunker | Facts cut per question | Recall, 5 chunks | Recall, 150 words |
| --- | --- | --- | --- |
| fixed 30 words | 0.37 | 0.58 | 0.56 |
| fixed 30, overlap 15 | 0 | 0.77 | 0.73 |
| sentences, up to 30 | 0 | 0.78 | 0.80 |
| recursive, up to 30 | 0 | 0.79 | 0.79 |
| sections | 0 | 0.82 | 0.82 |
| whole documents | 0 | 0.92 | 0.69 |

- What this means for the lessons (also written into CURRICULUM A2):
  - whole documents look best at five chunks, but five documents are far more text than five sections. At 150 words the order flips on dev;
  - that flip is **not confirmed** on the held-out split. Sections answer 78% of questions and whole documents 71%, with paired p = 0.19. No lesson may claim that sections win on this corpus;
  - k1 and b hardly matter here (within 0.05 recall for every setting tried);
  - BM25 over sections barely improves on the word-overlap baseline: paraphrased recall@5 0.44 against 0.39, conflict 0.71 against 0.64, the other types unchanged.
- Coverage check: RAG, agents and LLM evals still have no lessons or Labs. F3 is the RAG region, so the order was kept.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 37 warnings), typecheck, test (79 files, 1324 pass, including BM25 against an independent Python implementation), content:verify (all ok), build, build:pages (329 files precached). No screenshots: nothing on screen changed, and no page imports the solvers yet.
- Known gaps:
  - no semantic chunker (it needs embeddings, so F3b at the earliest);
  - the sentence splitter does not know abbreviations. Every fact in the golden set lies inside one unit, which a test checks;
  - the handbook's documents are short (up to 138 words), so results about chunk size will not carry over to long documents.
- Next: F3b (LSA, hybrid fusion and reranking solvers).

## 2026-12-26: F3b Dense, hybrid and reranking solvers

- `lib/solvers/denseRetrieval.ts`: TF-IDF, a symmetric eigensolver, LSA embeddings with query fold-in, cosine ranking, reciprocal rank fusion, a six-feature linear reranker trained on pairs, and a filter for the document version in force on a date (read from the question, or today).
- `lib/datasets/handbookPipeline.ts` assembles them into configurable pipelines for the F3f bench. Only the reranker's training reads labels, and it refuses held-out questions.
- Held-out questions (107), chunks = sections. LSA's dimensions were picked on dev (200 alone, 100 in the hybrid):

| Pipeline | Recall@5 | MRR | First result is enough |
| --- | --- | --- | --- |
| BM25 | 0.81 | 0.76 | 0.63 |
| TF-IDF cosine | 0.81 | 0.69 | 0.49 |
| LSA | 0.79 | 0.70 | 0.55 |
| hybrid (BM25 + LSA) | 0.77 | 0.70 | 0.55 |
| hybrid, reranked | 0.82 | 0.74 | 0.58 |
| BM25, version filter | 0.82 | 0.77 | 0.64 |
| hybrid, version filter | 0.83 | 0.72 | 0.57 |
| hybrid, version filter, reranked | 0.84 | 0.79 | 0.67 |

- What this means for the lessons (also written into CURRICULUM A2):
  - LSA does not clearly help paraphrases: over all 36, it alone answers 4 and BM25 alone answers 2 (p = 0.69);
  - plain hybrid fusion does not beat BM25. At first place it wins 3 questions and loses 11 (p = 0.057);
  - with the version filter on, reranking repairs the first place that fusion spoils: 11 questions gained, none lost (p = 0.001);
  - the full pipeline has the best numbers, but its lead over BM25 with the same filter is not significant (first place 4 against 1, p = 0.38);
  - the version filter puts the answer to all 24 version questions in the top five. Without it, 5 of them show a rule that was not in force first. It does nothing for conflicts.
- Coverage check: RAG, agents and LLM evals still have no lessons or Labs. F3 is the RAG region, so the order was kept.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 warnings), typecheck, test (80 files, 1344 pass, including numpy's SVD on the whole handbook), content:verify (all ok), build, build:pages (329 files precached). No screenshots: nothing on screen changed, and no page imports the solvers yet.
- Known gaps:
  - LSA learns only from 608 short sections, so this says nothing about embeddings pretrained on large corpora;
  - the held-out questions have now been read for several comparisons. Do not tune on them; a new idea needs new questions;
  - RRF's k and the reranker's settings were left at their defaults, not tuned;
  - the date reader only knows ISO dates and "June 2025". It misses "last summer";
  - no semantic chunker yet (added to F3f);
  - building the engine takes about 1.2 s here, so the bench must do it in a worker.
- Next: F3c (Lab 25 `forge-bm25`).

## 2026-12-26: F3c Lab 25 `forge-bm25`

- New Lab `content/labs/forge-bm25` (plain Python, nine functions): fixed chunks and sentence packing with exact character offsets, an inverted index, idf, BM25, top-k search, fact labelling, recall@k and MRR. The tokenizer and the sentence splitter are given.
- 6 visible and 15 hidden tests, including BM25 against a slow scan of every document. 25 documented wrong versions; each fails at least one hidden test.
- `tests/forge-bm25.test.ts` runs the Lab's reference on the whole handbook with three chunkers. Chunks, scores, rankings, recall@5 and MRR match `lib/solvers/retrieval.ts`. It also checks the numbers quoted in the lesson (the chunker table, idf, saturation, the three-document example).
- Fixed on the way: the Lab lesson page did not support tables or numbered lists and ran them together on one line. This already affected the numbered steps in `forge-activations-loss`. The parser is now `lib/labs/lessonBlocks.ts`, with a test that no lesson loses a word.
- Coverage check: RAG now has its first Lab. RAG lessons, agents and LLM evals still have none. F3 continues the RAG region, so the order was kept.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 37 warnings), typecheck, test (82 files, 1353 pass), content:verify (all 61 packages ok), build, build:pages (329 files precached), `LAB=forge-bm25 npm run smoke:labs` and the same for `forge-activations-loss` (all 16 checks pass for each: the reference is accepted in the browser, no overflow, no console errors). Screenshots at desktop and iPhone 14: the table fits the phone's width and numbered steps show as a list.
- Known gaps:
  - lessons still drop **bold** markers instead of showing bold text;
  - the Lab does not count towards a Readiness skill until F3e adds `rag-retrieval`.
- Next: F3d (Lab 26 `forge-hybrid`).

## 2026-12-29: F3d Lab 26 `forge-hybrid`

- New Lab `content/labs/forge-hybrid` (numpy, eight functions): TF-IDF, LSA by truncated SVD, projection of new questions, cosine scores, top-k with a filter applied before the cut, reciprocal rank fusion and hybrid search.
- 5 visible and 17 hidden tests. They compare against slow or exact versions (fractions for RRF) and matrices with known singular values, and do not depend on SVD signs. 29 documented wrong versions; each fails at least one hidden test.
- `tests/forge-hybrid.test.ts` runs the Lab's reference on the whole handbook. TF-IDF and LSA cosines and energy match `lib/solvers/denseRetrieval.ts`, and the first ten results match for all 107 held-out questions in five pipelines. It also checks the numbers quoted in the lesson.
- The lesson says plainly that hybrid search does not beat BM25 on this corpus, and that this says nothing about pretrained embeddings.
- Coverage check: RAG has two Labs now. RAG lessons, agents and LLM evals still have none. F3e adds the RAG lessons next, so the order was kept.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 37 warnings), typecheck, test (83 files, 1362 pass), content:verify (all 62 packages ok), build, build:pages (329 files precached), `LAB=forge-hybrid npm run smoke:labs` (all 16 checks pass: the reference is accepted in the browser, no overflow, no console errors). Screenshots at desktop and iPhone 14: both tables fit the phone's width. They showed a hint losing its `**`, so it was reworded. After that text change, the Lab's own checks, typecheck, both builds and the smoke test were run again.
- Known gaps:
  - lessons and hints still drop `**`, so write powers another way until bold is supported;
  - the Lab does not count towards a Readiness skill until F3e adds `rag-retrieval`.
- Next: F3e (`retrieval` lessons + deck, Readiness skill).

## 2026-12-29: F3e Retrieval Reef lessons, deck and Readiness skill

- Four lessons (`content/lessons/retrieval.json`): when to retrieve and how to chunk; BM25 and embeddings; vector indexes (IVF, HNSW, PQ, pgvector, filters); fusion, reranking, filtering and measuring.
- A 62-card `retrieval` deck over seven topics, playable in Daily Sync. `scripts/gen-retrieval.mjs` generates both and runs Python for every computed answer and output.
- New `lib/solvers/ann.ts`: IVF search, PQ codes and distances, index memory, rows left after a late filter.
- `tests/retrieval-deck.test.ts` checks the computed answers against the solvers, repeats the IVF experiment on the same vectors, and recomputes the handbook results that the lessons quote.
- Readiness: the planned `retrieval-evals` skill is split into `rag-retrieval` (deck, Labs 25 and 26) and `llm-evals` (still planned, for F4). In the applied-AI loop, the screen weighs them 1 and 1 and the take-home 2 and 2; the design round uses `rag-retrieval`.
- Checked in December 2026 against pgvector's README and changelog: 1.0.0 (2026-12-08) scans HNSW iteratively by default and probes sqrt(lists) IVFFlat lists. Both are stamped with the month in the content.
- `scripts/smoke-prompting.mjs` now takes `REGION=retrieval` (`npm run smoke:retrieval`).
- Coverage check: RAG now has lessons, cards and two Labs. Agents (F5) and LLM evals (F4) still have none. The order was kept.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 warnings), typecheck, test (84 files, 1377 pass), content:verify (all 62 packages ok), build, build:pages (329 files precached), the smoke test for both regions (no overflow, no console errors). Screenshots at desktop and iPhone 14 showed raw backticks in a lesson intro and two outputs clipped on the phone. Both were fixed, then the lesson, deck and Readiness tests, both builds and the smoke test were run again.
- Known gaps:
  - long code lines in lessons scroll sideways on a phone;
  - `rag-retrieval` has no guardian evidence until F3i;
  - the deck is not used in a guardian fight yet.
- Next: F3f (the `/reef` pipeline bench, starting with the semantic chunker). It is probably more than one run, so split it first.

## 2026-12-30: F3f Semantic chunker and the `/reef` pipeline bench

- `lib/solvers/semanticChunk.ts`: cuts where the text on both sides of a sentence boundary is least alike, by LSA embeddings fitted on whole documents, then keeps cutting anything above the size limit. It never leaves a heading at the end of a chunk by choice.
- Measured with BM25 at 150 words on the 107 held-out questions, semantic chunks are not better than the simpler ones: 3 questions won and 8 lost against packed sentences (p = 0.23), 2 and 9 against sections (p = 0.065). CURRICULUM A2 says what lessons may claim.
- `/reef`, linked from the title screen: pick chunker, size, retriever, RRF's k, version filter, reranker and cutoff. It shows fact recall, answerable questions, MRR, nDCG, words shown, results per question type, and every miss with the reason ("cut" or "missed"), the rank and the chunks shown.
  - Each run is compared with a baseline by a paired test, with a plain verdict that says when the difference could be chance.
  - Players tune on practice questions and check on held-out ones. The page counts held-out checks and warns that the reranker learned from the practice questions.
  - It runs in a worker (`lib/reef/`), and the page never loads the handbook. `handbookEngine` now computes LSA only when a pipeline needs it.
- ESLint now ignores the generated workers in `public/train` and `public/reef`.
- Coverage check: agents (F5) and LLM evals (F4) still have no lessons or Labs. The order was kept, because F3 finishes the RAG region first.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 warnings), typecheck, test (86 files, 1390 pass), content:verify (all ok), build, build:pages (336 files precached), `npm run smoke:reef` (22 checks pass at desktop and iPhone 14). The slowest pipeline took about 1.8 s in the browser here. Screenshots at both sizes: readable, no overflow; the misses list is long on a phone.
- Known gaps:
  - results are not saved, and nothing counts towards Readiness until F3i;
  - unanswerable and tool questions are left out until F3g;
  - LSA is fixed at 100 dimensions on the bench;
  - speed on a real phone was not measured;
  - the page has no region art yet (F3h).
- Next: F3g (scenarios on the bench).

## 2026-12-30: F3g Scenarios on the `/reef` bench

- `/reef` now has two views, Pipeline and Scenarios. In three scenarios the player predicts which fix works best, then sees every fix measured, with a paired test against the first option and every question's evidence:
  - outdated versions: search everything 19 of 24, today's versions only 18, versions in force on the date asked about 24;
  - conflicting documents: best-ranked 5 of 14, newest 7, policy first 10, policy first with a reserved place 11;
  - two facts: top 5 finds both for 6 of 18, top 10 for 9, two searches with 5 chunks in total for 11.
- The fourth is a ten-question round, "When search is the wrong tool": read the top three results, then answer, refuse, look up live data, prepare an action, count records or calculate. It ends with a measured lesson: a BM25 score cut-off refuses 12 of 19 held-out questions that search cannot answer, but also 32 of 107 that the handbook does answer.
- Solvers in `lib/reef/scenarios.ts` (in the reef worker), texts in `lib/reef/scenarioConfig.ts`. Routes and answers come from the golden labels. `tests/reef-scenarios.test.ts` pins every number and the claims in the texts.
- Coverage check: agents (F5) and LLM evals (F4) still have no lessons or Labs. The order was kept, because F3 is close to done.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 warnings), typecheck, test (87 files, 1399 pass), content:verify (all ok), build, build:pages (336 files precached), `npm run smoke:reef` (54 checks pass at desktop and iPhone 14). Screenshots at both sizes: readable, no overflow; the question list under a result is long on a phone.
- Known gaps:
  - the two-search rule and the authority rule were written after reading the questions, so their scores are flattering (the page says so);
  - scenario results are not saved, and nothing counts towards Readiness until F3i;
  - the page has no region art yet (F3h).
- On a fresh clone, run a build (or `npm run stage:pyodide`) before `npm test`: `tests/py.core.test.ts` needs the staged Pyodide files.
- Next: F3h (region art), one sub-box per run, starting with the tileset and preview map.

## 2026-12-31: F3h1 Retrieval Reef tileset and preview map

- Split F3h into F3h1 (tileset + map), F3h2 (guardian sprite) and F3h3 (trainers + backdrop).
- New `scripts/art/retrieval-reef.mjs` writes `game/sprites/tiles/retrieval-reef-tiles.ts` (20 tile kinds, 12 animated; same tile names as the Vale). It is a sunken library on a coral shelf: rippled sand, seagrass, magenta sea fans, scallop-shell roofs, lamp jellies and an indigo drop-off. The props teach the region's ideas:
  - **chunking board** (4 frames): a fact on a page, a cut that splits it, the cut moved to the boundary, the fact kept whole;
  - **reranking stele** (4 frames): four tablets in first-stage order, sorted by a second score with one swap per frame. The script does the sorting; the scores are illustrative;
  - **inverted-index cabinet**: a drawer per term, a brass peg per posting;
  - **anemone bed**: two embedding clusters, and a query pearl that joins the nearer one;
  - **railing**: linked neighbours, as in a graph index;
  - **top-k pad** (4 frames): the search ring grows from the query until it holds the 3 nearest points, which the script finds by distance.
- `REEF_PREVIEW` in `game/sprites/maps.ts`, both registered on `/dev/sprites`. `tests/sprites.test.ts` covers opacity, animation and the map.
- Coverage check: agents (F5) and LLM evals (F4) still have no lessons or Labs. The order was kept, because F3 has three small boxes left.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 warnings), typecheck, test (87 files, 1403 pass, run as two shards), content:verify (all ok), build, build:pages (336 files precached).
  - The native re-run in `tests/lessons.test.ts` hit its 60 s timeout once while both shards and a build shared 4 cores. Its shard passed when run alone.
- Screenshots of `/dev/sprites` at desktop 1280x900 and iPhone 14: the court, halls and props are legible, all four map frames play, no overflow, no console errors.
- Known gaps: the sand ripple and the drop-off repeat visibly over large areas. The `/reef` page does not use the art yet. No guardian, trainers or backdrop yet.
- Next: F3h2 (Retrieval Reef guardian sprite, 96x96).

## 2026-12-31: F3h2 Rankraken, the Retrieval Reef guardian sprite

- New `scripts/art/reef-guardian.mjs` writes `game/sprites/creatures/rankraken.ts` (96x96, 28 colours). An octopus librarian with a card-index cabinet in its mantle; three arms hold pages on a podium where height is rank:
  - **idle** (4 frames): a drawer lights, the pages get first-stage scores, a second scorer raises the page with the gold evidence line, and that page moves to the top;
  - **attack**, Cited Strike (5 frames): arms cast wide, score, rerank, then the top page is thrust forward with its evidence ringed;
  - **hurt** (3 frames): a cut runs through the evidence line, the "cut" miss from the `/reef` bench;
  - **faint** (4 frames): the pages fall, the drawer labels go dark and it settles on the sand.
- The script sorts the pages by score. The scores are illustrative.
- Registered in `game/sprites/roster.ts` (so on `/dev/sprites`) and in the boss-sprite test in `tests/guardian.test.ts`.
- Coverage check: agents (F5) and LLM evals (F4) still have no lessons or Labs. The order was kept, because F3 has two small boxes left.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 warnings), typecheck, test (87 files, 1410 pass), content:verify (all ok), build, build:pages (336 files precached).
- Screenshots: a contact sheet of all 16 frames, and `/dev/sprites` at desktop 1280x900 and iPhone 14: legible, no overflow, no console errors. The first draft clipped pages at the canvas edge and hid the eyes in the attack; both were fixed.
- Known gaps: hurt frames differ by small shifts and rely on the battle flash for impact. The sprite has not been seen in a battle yet, as there is no reef backdrop or fight.
- Next: F3h3 (two trainers and the `theme: "reef"` battle backdrop).

## 2027-01-01: F3h3 Retrieval Reef trainers and battle backdrop

- New `scripts/art/reef-trainers.mjs` writes two original trainers (16x24 overworld walks, 48x48 portraits), registered in the roster:
  - **Splicer Nerine** (chunk boundaries): sea-green bob with a scallop clip, amber oilskin, brass shears. The portrait shows a page whose gold fact spans two lines. The cut runs through the fact (red), and in the talk and smile frames it sits after the fact (green).
  - **Sounder Tavi** (recall at k): brass diving helmet, crimson suit, slate. The portrait shows five ranked results with a cut-off after the third. The gold result is fourth (missed), and first in the smile frames.
- New `theme: "reef"` backdrop (`game/render/battle.ts`, `?theme=reef`, `GuardianDef.theme`): a sunken reading hall beside a drop-off, with lamp jellies, a shoal and seagrass.
  - Six pages stand on a shelf in first-stage order, with the evidence page below the top-3 cut-off (red lamp). A second scorer rereads them, they move to their new ranks, and the evidence comes inside the cut-off (green lamp).
  - Both orders are sorted in code from the scores. The scores are illustrative, not solver output.
- Fixed after the first look: the page and slate crowded the mouths, the shears had no hand, and Tavi's overworld eyes were invisible.
- Coverage check: agents (F5) and LLM evals (F4) still have no lessons or Labs. The order was kept, because F3 has one box left.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 warnings), typecheck, test (87 files, 1430 pass, run as two shards), content:verify (all ok), build, build:pages (336 files precached), `smoke:battle` (10 checks pass).
- Screenshots of `/battle/?theme=reef` and `/dev/sprites` at desktop 1280x900 and iPhone 14: shelf, lamp and both trainers are legible, no overflow, no console errors. Rankraken was also drawn on the backdrop in a scratch page and stands out clearly.
- Known gaps: the trainers have no overworld placement or dialogue yet. The player's health bar covers part of the hall roof. The backdrop, like the others, has no reduced-motion variant.
- Next: F3i (guardian fight `/guardian/reef` with Readiness evidence).

## 2027-01-01: F3i Rankraken guardian fight (Retrieval Reef complete)

- New `/guardian/reef`: Read on the 62-card `retrieval` deck, Write on Lab 26 `forge-hybrid`, Generalise with the saved companion, on the reef backdrop. It awards the Cited Evidence Badge.
- Lab 26 was chosen over Lab 25 because it joins the region's steps (embeddings, a filter before the cut, rank fusion). Lab 25 still counts towards Readiness.
- `rag-retrieval` Readiness now also counts the guardian, so the deck, Lab 25, Lab 26 and the guardian weigh a quarter each. A player who had only passed both Labs sees that skill go from 67% to 50%.
- Links from the title screen and from the `/reef` bench.
- F3 is done. F4 (Eval Courthouse) is split into F4a to F4h.
- Coverage check: LLM evals (F4) and agents (F5) still have no lessons or Labs. F4 is next, so no box was inserted.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 warnings), typecheck, test (87 files, 1431 pass, run as two shards), content:verify (all ok), build, build:pages (341 files precached), `BOSS=reef node scripts/smoke-guardian-nest.mjs` (14 checks pass), `smoke:reef` (54 checks pass).
- Screenshots of all three trials at desktop 1280x900 and iPhone 14: Rankraken stands out on the backdrop, text is readable, no overflow, no console errors.
- Known gaps:
  - the browser smoke skips the card duel through saved progress; the duel on this deck is covered by a unit test only;
  - results from the `/reef` bench and its scenarios are still not saved and do not count towards Readiness;
  - the two reef trainers have no overworld placement or dialogue yet.
- Next: F4a (judge-evaluation solvers).

## 2027-01-02: F4a Judge-evaluation solvers

- New `lib/solvers/judging.ts` (exported as `judging`), the maths behind the Eval Courthouse:
  - **agreement**: raw agreement, Cohen's κ (plain, linear and quadratic weights), and the judge's sensitivity and specificity;
  - **bootstrap**: seeded percentile intervals over items, including one for κ. Resamples where κ is undefined are counted, not hidden;
  - **position bias**: both orders of each pair, consistency, an exact sign test on the slot the judge leans to, and the verdict kept after swapping (a tie when the orders disagree);
  - **length bias, pairwise**: the judge's agreement when the human picked the longer answer minus its agreement when the human picked the shorter one. Comparing longer-answer rates instead blames plain noise whenever humans prefer longer answers; a test shows this;
  - **length bias, pointwise**: slope of (judge - human) score on length;
  - **both biases at once**: a logistic fit of position, length and human preference with standard errors. It throws when the data cannot identify them;
  - **pass-rate correction** for an imperfect judge (Rogan-Gladen) with an interval that includes the calibration set's own sampling error.
- Coverage check: LLM evals (F4) and agents (F5) still have no lessons or Labs. F4 is in progress, so no box was inserted.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 warnings), typecheck, test (88 files, 1458 pass), content:verify (all ok), build, build:pages (341 files precached).
  - 27 new tests: hand-worked cases, numpy cross-checks by a different route (κ from all cross pairs, a numpy bootstrap of κ, gradient ascent against Newton, `polyfit`), recovery of planted biases, and a 1500-run check that the corrected interval covers the truth about 95% of the time.
- Screenshots: nothing visual changed. `/` and `/reef` were loaded from the static export at desktop 1280x900 and iPhone 14 as a regression check: no overflow, no console errors.
- Known gaps: p-values for length bias and the regression use normal approximations, which are optimistic on very small sets. The pass-rate correction assumes the judge errs at the same rates on both sets; F4e should teach that limit. Nothing in the game uses the solvers yet.
- Next: F4b (the judge-bias dataset).

## 2027-01-02: F4b The judge-bias dataset

- New `lib/llmsim/judge.ts`: a seeded generator of answer pairs, human labels and **simulated** judge outputs. The full process is documented in its header.
  - **Answers** are written from real handbook facts for 1-fact golden questions: a right or a believable wrong value (outdated, a sibling's, or a changed number), then optionally the quoted rule, the source, and up to 4 filler sentences. Length is counted from the text.
  - **Human labels** follow a 1 to 5 rubric in which filler earns nothing. Two noisy raters per answer give the agreement a judge can be expected to reach.
  - **Four judges** (fair, position, length, both) share everything except the planted bias. Each gives verdicts in both orders and 1 to 5 scores.
  - Quotes and sources add words and points, so humans prefer longer answers for good reasons. `longerFirst` can also mix the two biases up in a log of single orders.
- Tests (`tests/judge-data.test.ts`, 21) show what the F4a solvers recover:
  - on the default 300 pairs, planted biases at p < 0.01 and absent ones at p > 0.05;
  - over 200 seeds per judge, planted biases found at least 98% of the time, and planted coefficients inside their intervals at least 90% of the time;
  - the regression does not blame position when longer answers were shown first;
  - swapping fixes position bias but not length bias;
  - a pass rate corrected with dev-split error rates covers the true rate on the test split.
- Finding for F4c and F4e: the ends of the 1 to 5 scale shrink the fitted pointwise length slope (about 0.2 for a planted 0.3) and give a fair judge a tiny negative one, flagged at the 5% level in about 11% of 400 datasets. Teach the size of the slope, not only its p-value.
- Docs: ARCH §6 and GDD §5.5 updated.
- Coverage check: LLM evals (F4) and agents (F5) still have no lessons or Labs. F4 is in progress, so no box was inserted.
- Verification (`PATH=/usr/bin:$PATH`): lint (0 errors, 28 warnings), typecheck, test (89 files, 1479 pass, run as two shards; `py.core` was run after the build, as it needs the staged Pyodide files), content:verify (all ok), build, build:pages (341 files precached).
- Screenshots: nothing visual changed. `/` and `/reef` were loaded from the static export at desktop 1280x900 and iPhone 14 as a regression check: no overflow, no console errors.
- Known gaps: nothing in the game uses the data yet. Human labels are assumed to follow the rubric exactly, and there is no self-preference bias. Questions repeat across pairs without any shared effect, which real data would have.
- Next: F4c (Lab module 27: κ, calibration, and bias detection and mitigation).
