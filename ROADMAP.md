# Neural Clash roadmap

Work top to bottom: take the **first unchecked box**, and split big boxes into run-sized sub-boxes when you start them. References: GDD = `docs/GAME_DESIGN.md`, CUR = `docs/CURRICULUM.md`, ARCH = `docs/ARCHITECTURE.md`.

**Definition of done:** works in the static build, has tests, is screenshot-verified if visual, `content:verify` passes for content, and is noted in PROGRESS.md. Time-sensitive facts are web-checked and date-stamped.

---

## Phase A: Foundation

- [x] A1. **Scaffold from Query Clash:** Next.js 16 / React 19 / Pixi 8 / Tailwind 4, PWA + service worker (keep the worker-fragment fix), `ci.yml` (also installs python3 deps from `requirements-dev.txt`) + `pages.yml` (basePath `/neural-clash`), scripts, `.routine/` lock and README. Remove all Query/SQL/PGlite references. The title screen renders.
- [x] A2. **Pyodide runtime** (ARCH §2): a worker with numpy, lazy load with progress, timeouts/respawn, stdout capture, the `nc_test` harness with a gradient checker, and a `/dev/pyodide` page. Write an ADR (version, size, load times on desktop and Playwright iPhone, offline caching, mobile policy). Add a Playwright smoke test.
- [x] A3. **C++ judge:** port from `/home/user/algo-clash/lib/judge/` if present, else run the spike + ADR. Add `/dev/judge` and a smoke test.
- [x] A4. **Content pipeline** (ARCH §4): Lab module package (`lesson`, `spec.py`, `reference/`, `tests_visible.py`, `tests_hidden.py`, `wrong/`), problem packages (the Algo Clash format), `npm run content:verify` running native python3 and g++, `requirements-dev.txt`, and one sample of each.
- [x] A5a. **Editor logic** (pure, tested): immutable multi-file `Workspace` (tree, create/rename/remove/reset, dirty tracking, path validation), draft stores (IndexedDB with graceful fallback, debounced autosave), test-report view model (hidden tests masked, gradient-check diff parsing and gauge).
- [x] A5b. **Editor UI:** CodeMirror 6 multi-file editor (file tree, tabs, Python/C++ highlighting), Run/Submit wired to Pyodide and the C++ judge, test panel with gradient-check diffs, drafts via `lib/editor/drafts.ts`, `/dev/editor`, Playwright smoke at desktop and iPhone 14.
- [x] A6. **Save system v1** (port from Algo Clash if present), including storage of the player's `latent` package files.

## Phase B: Vertical slice (Python Port → Perceptron, about 40 minutes)

- [x] B1a. **Art tooling + Neuron-Pup Perceptron:** palette/char-grid `SpriteDef`, shaded-primitive rasteriser (`scripts/art/`), front + back 64×64 sprites (idle/attack/hurt/faint, front also evolve), `/dev/sprites` review page, sprite tests.
- [x] B1b-i. **Art:** the player and Professor Okafor (16×24 overworld, 4-direction walk cycles + stand, 48×48 portraits with blink/talk/smile/think).
- [x] B1b-ii. **Art:** the Python Port tileset and the Lab interior (16×16 tiles, animated water/lamps/servers/Training Rig, `tilemap.ts` composer, preview maps).
- [x] B2a. **Overworld + dialogue logic** (pure, tested): tile-grid walker with collision, warps, NPC/prop interaction, camera; branching dialogue scripts with flags, choices and typewriter. (Neither Algo nor Query Clash has a walkable overworld, so this is new.)
- [x] B2b. **Overworld UI:** `/play` canvas scene (animated tiles, walk cycles, y-sorted actors), dialogue box with portraits, keyboard + touch d-pad, `smoke:overworld` Playwright test.
- [x] B3a. **Solvers, card model and battle logic** (pure, tested): `lib/solvers/` (stable softmax/CE/BCE/MSE gradients, numpy shape rules, precision/recall/F1/AUC/nDCG/ECE, cross-checked against numpy), `lib/cards/` (MCQ, multi, derive-it, shape, metric, spot-the-bug; seeded generators), `lib/battle/` (streaks, counters, requeue, stars).
- [x] B3b. **Battle stage UI** (`/battle`): canvas stage with backdrop, platforms, lunge/bolt/hurt flash/faint, damage numbers, HP bars, shake; card forms for every type; `smoke:battle`. Uses a tinted Neuron-Pup as the placeholder foe.
- [x] B3c-i. **Diagnose-the-curve cards** (loss curves from real GD runs, label verified by a classifier), **technique / trade-off duel** card variants, and the deck loader + validator reading `content/decks/*.json`.
- [x] B3c-ii. **A proper Noise-minion sprite** (64×64, front, multi-frame idle/attack/hurt/faint) replacing the recoloured Neuron-Pup foe.
- [x] B4a. **Python Port cards** (CUR F1): 32-card deck `content/decks/python-port.json`, 21 predict-the-output cards whose answers are computed by running native python3 (`scripts/gen-python-deck.mjs`), 2 proven spot-the-bug cards.
- [x] B4b. **Python Port lessons** (CUR F1: Python + interview Python): short original lessons for each card topic, linked from the deck.
- [x] B4c. **10 judged Python functions** (Lab/problem packages: reference, wrong solutions, hidden tests) for interview Python.
- [x] B5a. **numpy cards and lessons:** 28-card deck `content/decks/numpy.json` (13 predict, 11 shape cards whose answers are computed by numpy and cross-checked against `lib/solvers`, concept/multi/bug) and 5 lessons, all generated by `scripts/gen-numpy.mjs`.
- [x] B5b. **8 numpy vectorisation challenges** (Lab packages with perf thresholds via read/op counts, wrong loop versions rejected).
- [x] B6a. **Lab flow v1:** `/labs` index + lesson + editor for every Lab package (`scripts/gen-labs.mjs` bundle, solved state saved, `smoke:labs`).
- [x] B6b. **Forge module "linear model + GD"** (extend `linear-gd`: a perceptron/linear regression with train loop, test metrics → companion stats; hint ladder). Original B6 text: **Lab flow v1 + Forge module "linear model + GD"** (a pre-autograd perceptron/linear regression with a hand-derived gradient). The companion stats come from its test metrics.
- [x] B7a. **Training Grounds trainer core** (ARCH §5): `lib/train/` seeded 2D toy datasets with a disjoint hidden test set, linear/logistic models (poly features, L2, mini-batch), evaluation, companion-stats bridge; equivalence tests vs numpy.
- [x] B7b-1. **Training Grounds UI** (done 2026-11-03): `/train` with a worker-run trainer, live pixel boundary canvas and loss curves, hyperparameter controls, sealed hidden score reveal + companion stats.
- [x] B7b-2a. **Save companion + pixel curves** (done 2026-11-03): `companion` record in the save (sanitised, tested), "Save as my companion" after the reveal, stepped pixel-style loss curves.
- [x] B7b-2b. **Hidden-set reveal battle** (done 2026-11-03): turn the reveal into a battle where the measured stats drive the fight (GDD §5.3), using the saved companion.
- [x] B8a. **Guardian core + art** (done 2026-11-03): pure three-phase state machine `lib/guardian/portGuardian.ts` (cards, Lab mini-task, hidden-set fight; Indent Badge), 96×96 Warden Indent sprite with idle/attack/hurt/faint.
- [x] B8b. **Guardian UI** (`/guardian`): phase strip, card duel with the Warden sprite, embedded Lab task, training fight using the saved companion, badge saved to `cleared` (`guardian:python-port`), `smoke:guardian`.
- [x] B9. **Audio v1** (done 2026-11-03): algo-clash had no synth, so a new pure `lib/audio/sfx.ts` (10 effects + looping theme as note data, tested) and a Web Audio `player.ts`; volume + music in the save; SFX in cards, guardian, labs.
- [x] B10. (done 2026-11-03) **Slice polish:** a Playwright playthrough on desktop and iPhone 14, screenshots, fixes, and a slice review in PROGRESS.md.

## Phase C: Core systems

- [x] C1a. (done 2026-11-03) **SRS core:** pure `lib/srs/srs.ts` (Leitner ladder, rust, assisted never advances, daily plan), `srs` in the save, recorded from card battles and Lab passes.
- [x] C1b. (done 2026-11-03) **Daily Sync UI** (`/sync`): due/rusted reviews + new cards from the deck, mastery summary, rust shown on the companion and "stale" on Labs (GDD §6).
- [x] C2. (done 2026-11-03) **Companion evolution:** pure `lib/evolution/evolution.ts` (form ladder from unassisted Forge Lab passes, planned Labs shown as coming) and `/companion` page. Stat derivation from metrics already lives in `lib/labs/companion.ts`. Follow-up C2b: art for forms 2-6 and glitch on regressed Labs, as their Labs land.
- [x] C3. (done 2026-11-03) Research journal: `lib/journal`, `journal` in the save, auto-logged on hidden-score reveal, `/journal` with notes and A/B comparison.
- [x] C4a. (done 2026-11-03) **Bits, hint pricing and scaffolding modes:** pure `lib/economy` (rewards once per item and never when assisted, rung-priced hints, Mart catalogue and purchase rules, sanitisers), `wallet`/`owned`/`mode` in the save, mode picker + Bits on `/labs`, hints cost Bits and mark the attempt assisted.
- [x] C4b. (done 2026-11-03) **Mart page** (`/mart`: spend Bits on cosmetics, apply tints to the Pup/Forge) and Bits rewards from card battles and the guardian (pass `assisted` through, interview 1.5x).
- [x] C5. (done 2026-11-03) Readiness Report mapped to interview loops (CUR D3): pure `lib/readiness`, `/readiness` page. Follow-up C5b: take-home simulator (needs Retrieval Reef).
- [x] C6a. (done 2026-11-03) **Code Dojo core:** pure `lib/dojo` (Scout → Strategise → Code + Judge → Debrief, 3 hearts, grades), `scripts/gen-problems.mjs` → `lib/dojo/problems.gen.ts` (expected outputs from the native reference), `/dojo` and `/dojo/[id]` on the existing clang workbench, Bits for a first unaided solve; Hot Tokens is the first problem.
- [x] C6b1. (done 2026-11-03) **Code Dojo ladder, part 1:** two more full packages (Context Window: sliding window; Batch Packer: binary search on the answer) beside Hot Tokens, each with brute, 3 wrongs incl. TLE, generator, hints, editorial.
- [x] C6b2a. (done 2026-11-03) **Code Dojo ladder, part 2a:** graph + hard packages (Pipeline Order: Kahn with a min-heap; Peak Window: monotonic deque, H) and `/dojo` ordered by difficulty.
- [x] C6b2b1. (done 2026-11-03) **Code Dojo ladder, part 2b-1:** an easy AI-flavoured package (Label Consensus: majority vote, E) and a DP package (Fewest Tokens: min-token segmentation, M).
- [x] C6b2b2a. (done 2026-11-03) **Code Dojo ladder, part 2b-2a:** a tree package (Worst Hop: weighted tree diameter, bottom-up DP) and play-throughs of Worst Hop and Fewest Tokens in `smoke:dojo`.
- [x] C6b2b2b. (done 2026-11-04) **Code Dojo ladder, part 2b-2b:** a second hard package (Steady Latency: sliding-window median with an ordered multiset), played end to end in `smoke:dojo`.
- [x] C6b3a. (done 2026-11-04) **SRS entries for solved Dojo problems:** unaided solves are tracked (`problem:<id>`), shown on the ladder, queued in Daily Sync and counted for companion rust.
- [x] C6b3b. (done 2026-11-04) **Python (Pyodide) variant of the Dojo battle** (GDD §5.6): Python reference + judge for core problems; C++ stays the default. Done for Label Consensus, Context Window, Batch Packer; follow-up C6b3c: more problems get a Python variant as they are added.

## Phase D: Act I regions (region recipe)

**Region recipe:** art (tileset, 2 trainers, guardian 96×96, backdrop, companion form if due) → lessons with full maths → about 40 cards (solver-generated where numeric) → Lab modules → Training/Data battles → guardian → music.

- [x] D1. Vector Vale (CUR F2), split into:
  - [x] D1a. (done 2026-11-04) Lessons (5) and a 41-card deck, all numeric answers computed by numpy and cross-checked by `lib/solvers/linalg.ts`; wired into Learn and Daily Sync.
  - [x] D1b. (done 2026-11-04) PCA Lab modules (via SVD and via power iteration): reference, visible + hidden tests, known-wrong versions.
  - [x] D1c. (done 2026-11-04) Interactive 2D transform visualiser at `/dev/transform` (pure matrix maths in `lib/linalg/transform.ts`). Lesson embedding is a follow-up.
  - [x] D1d1. (done 2026-11-04) Readiness skill "linear algebra" (linalg deck + both PCA labs), tested in the ML-engineer theory and implement rounds.
  - [x] D1d2a. (done 2026-11-04) Vector Vale tileset (20 tiles, `scripts/art/vector-vale.mjs`), a preview map and the 96x96 guardian Warden Basis (idle 4, attack 5, hurt 3, faint 4; `scripts/art/warden-basis.mjs`), reviewed on `/dev/sprites`.
  - [x] D1d2b. (done 2026-11-04) Region art, part 2: Cadet Shear and Ranger Axis (16x24 walk cycles + 48x48 portraits, `scripts/art/vale-trainers.mjs`) and the Vector Vale battle backdrop (`theme: "vale"`, preview at `/battle?theme=vale`).
  - [x] D1d3. (done 2026-11-04) Vector Vale guardian fight (`/guardian/vale`: linalg deck duel, `pca-svd` Lab, hidden-set fight) and its readiness evidence.
- [x] D2. Gradient Gorge (F3), with Forge modules 1–2 (`Value`, `Tensor`) and gradient checks
  - [x] D2a. (done 2026-11-04) Forge 1 Lab `forge-value`: scalar reverse-mode autodiff `Value` with finite-difference hidden tests and 8 known-wrong versions.
  - [x] D2b. (done 2026-11-04) Forge 2 Lab `forge-tensor`: numpy `Tensor` with broadcasting-aware backward (unbroadcast), matmul, sum/mean, gradient checks.
  - [x] D2c. (done 2026-11-04) Calculus/optimisation deck (38 cards: derivatives, chain rule, GD step sizes, Adam bias correction; numpy-computed, solver-checked) and 4 lessons.
  - [x] D2d. (done 2026-11-04) Gradient descent visualiser (`/dev/descent`: SGD, momentum, Adam on a bowl, ravine and Rosenbrock valley; pure maths in `lib/optim/`, `smoke:descent`).
  - [x] D2e1. (done 2026-11-04) Readiness skill "calculus & optimisation" (calculus deck + `forge-value` + `forge-tensor`), tested in the ML-engineer theory and implement rounds.
  - [x] D2e2. (done 2026-11-04) Gradient Gorge tileset (`scripts/art/gradient-gorge.mjs`, canyon palette, contour-etched ground, descent arrows, preview map) and the 96x96 guardian Warden Chain (idle 4, attack 5, hurt 3, faint 4; `scripts/art/warden-chain.mjs`), reviewed on `/dev/sprites`.
  - [x] D2e3. (done 2026-11-04) Gorge trainers Climber Delta and Surveyor Hess (16x24 walk cycles + 48x48 portraits, `scripts/art/gorge-trainers.mjs`) and the Gradient Gorge battle backdrop (`theme: "gorge"`, preview at `/battle?theme=gorge`).
  - [x] D2e4. (done 2026-11-04) Gradient Gorge guardian fight (`/guardian/gorge`: calculus deck duel, Forge Lab, hidden-set fight) and its readiness evidence.
- [x] D3. Probability Peaks (F4), split into:
  - [x] D3a. (done 2026-11-04) Lessons (4) and a 47-card deck (Bayes and base rates, expectation/variance/CLT, MLE/MAP and losses as likelihoods, entropy/KL, A/B testing, power, peeking, bootstrap), numpy-computed and cross-checked by `lib/solvers/probability.ts`; wired into Learn and Daily Sync.
  - [x] D3b. (done 2026-11-04) Labs `prob-sampling` (inverse CDF, categorical, rejection, Box-Muller) and `prob-mle` (Gaussian MLE/NLL, Beta-Bernoulli MAP, bootstrap means and percentile CI) in a new "Probability Peaks" Lab phase, with hidden tests and 8 known-wrong versions each.
  - [x] D3c. (done 2026-11-05) Interactive visualiser `/dev/clt` (CLT, base-rate frequency tree, peeking simulator; pure maths in `lib/prob/clt.ts`) with `smoke:clt`.
  - [x] D3d. (done 2026-11-05) Readiness skill "probability and statistics" (deck + labs), tested in the theory rounds.
  - [x] D3e. Region art, split into:
    - [x] D3e1. (done 2026-11-05) Probability Peaks tileset (`scripts/art/probability-peaks.mjs`: snowy slate ground with dice-pip scatter, ice histogram columns as trees, bell-curve signs/door/obelisks, glacial stream, arena pad) and preview map.
    - [x] D3e2. (done 2026-11-09) Guardian Warden Bell (96x96, idle 4, attack 5, hurt 3, faint 4; `scripts/art/warden-bell.mjs`): a bell-curve ice golem with sigma bands, a mean line and two re-rolling dice.
    - [x] D3e3. (done 2026-11-09) Two trainers, Analyst Quill and Analyst Brun (16x24 walks + 48x48 portraits; `scripts/art/peaks-trainers.mjs`) and the Peaks battle backdrop (`theme: "peaks"`, bell-curve mountain with sigma bands).
  - [x] D3f. (done 2026-11-09) Guardian fight `/guardian/peaks` (Warden Bell: probability deck duel, `prob-mle` Lab, hidden-set fight, Bell Badge) and its readiness evidence.
- [x] D4. Classic Grove (F5), with from-scratch classical ML labs and the Creature Stats dataset, split into:
  - [x] D4a. (done 2026-11-10) Lessons (4) and a ~40-card deck (linear/logistic/regularisation, trees and ensembles, k-NN/k-means/Naive Bayes/SVM, bias-variance/CV/leakage/imbalance), numpy-computed and cross-checked by `lib/solvers/classic.ts`; wired into Learn and Daily Sync.
  - [x] D4b. (done 2026-11-10) Labs `classic-linear` (normal equation, ridge, stable logistic loss/grad, GD) and `classic-cluster` (z-score, k-NN, k-means, Gini stump) with hidden tests and 8 known-wrong versions each; Creature Stats dataset generator (`lib/datasets/creatureStats.ts`).
  - [x] D4c. (done 2026-11-10) Interactive visualiser `/dev/grove` (decision boundaries for k-NN, tree, logistic; bias-variance slider).
  - [x] D4d. (done 2026-11-10) Readiness skill "classical ML" (deck + labs).
  - [x] D4e. Region art, split into:
    - [x] D4e1. (done 2026-11-10) Classic Grove tileset (`scripts/art/classic-grove.mjs`: mossy ground with scatter-plot clusters, decision-tree canopies, boundary signposts, node obelisks, brook, arena pad) and preview map.
    - [x] D4e2. (done 2026-11-10) Guardian Warden Split (96x96 oak golem built as a decision tree; `scripts/art/warden-split.mjs`; idle/attack/hurt/faint).
    - [x] D4e3. (done 2026-11-10) Two trainers (16x24 walks + 48x48 portraits) and the Grove battle backdrop (`theme: "grove"`).
  - [x] D4f. (done 2026-11-10) Guardian fight `/guardian/grove` (Warden Split: classic deck duel, `classic-cluster` Lab, hidden-set fight, Split Badge) and its readiness evidence.
- [x] D5. Metric Market + Data Dojo (F6, GDD §5.4), with the *Leakage* and *Imbalance Swarm* bosses, split into:
  - [x] D5a. (done 2026-11-10) Lessons (3) and a 34-card deck (confusion matrix, ROC/PR, calibration, splits and significance, ranking and regression metrics), numpy-computed and cross-checked by `lib/solvers/evalMetrics.ts`; wired into Learn and Daily Sync.
  - [x] D5b. (done 2026-11-10) Labs `metrics-classify` (precision/recall/F1/Fβ, ROC-AUC, PR-AUC, best-cost threshold) and `metrics-rank` (P@k, recall@k, MRR, nDCG, ECE) with hidden tests and known-wrong versions.
  - [x] D5c. (done 2026-11-10) Data Dojo interactive: confusion-matrix minigame with cost-matrix threshold tuning, split-leakage demo, A/B peeking simulator (`/dev/dojo`).
  - [x] D5d. (done 2026-11-10) Readiness skill "evaluation" (deck + labs).
  - [x] D5e. Region art, split into:
    - [x] D5e1. (done 2026-11-10) Metric Market tileset (`scripts/art/metric-market.mjs`: sandstone bazaar, striped awnings and stalls, confusion-matrix mosaic floor, ROC signboards, balance-scale pillars, threshold-dial pad) and preview map.
    - [x] D5e2. (done 2026-11-10) Imbalance Swarm and Leakage boss sprites (96x96, `scripts/art/market-bosses.mjs`).
    - [x] D5e3. (done 2026-11-11) Two trainers (Trader Mina, Auditor Crowe: 16x24 walks + 48x48 portraits; `scripts/art/market-trainers.mjs`) and the Market battle backdrop (`theme: "market"`).
  - [x] D5f. (done 2026-11-11) Boss fights `/guardian/leakage` and `/guardian/swarm` (metrics deck, market backdrop, Labs `metrics-rank` / `metrics-classify`) and their readiness evidence.
- [x] D6. Neuron Nest (F7), with Forge modules 3–8 (split across runs) and the companion → Multilayer, split into:
  - [x] D6a. (done 2026-11-11) Lessons (4) and a ~37-card deck (perceptron/XOR/activations, loss + backprop by hand, init, normalisation, regularisation, debugging training), numpy-computed and cross-checked by `lib/solvers/nn.ts`; wired into Learn and Daily Sync.
  - [x] D6b. (done 2026-11-11) Forge modules 3–5 Labs (`forge-linear` layers with backward, `forge-activations-loss`, `forge-mlp`) with hidden finite-difference gradient checks and known-wrong versions.
  - [x] D6c. (done 2026-11-11) Forge modules 6–8 Labs (`forge-init-norm`: Xavier/He, BatchNorm1d, LayerNorm; `forge-optim-reg`: Dropout, SGD momentum + L2, AdamW; `forge-trainer`: seeded mini-batches, EarlyStopping, `fit`).
  - [x] D6d. (done 2026-11-11) Interactive visualiser `/dev/nest` (XOR boundary with hidden units, activation/gradient flow by depth, init variance).
  - [x] D6e. (done 2026-11-11) Readiness skill "neural-nets" (deck + six Forge labs; guardian planned).
  - [x] D6f. Region art, split into:
    - [x] D6f1. (done 2026-11-11) Neuron Nest tileset (`scripts/art/neuron-nest.mjs`) and preview map.
    - [x] D6f2. (done 2026-11-11) Guardian sprite Dimwarden (96x96, `scripts/art/nest-guardian.mjs`: vanishing-gradient totem, dead-unit face, ReLU hinge).
    - [x] D6f3. (done 2026-11-11) Two trainers (Wirer Tansy, Pruner Holt: 16x24 walks + 48x48 portraits; `scripts/art/nest-trainers.mjs`) and the `theme: "nest"` battle backdrop.
  - [x] D6g. Guardian fight and the companion → Multilayer evolution, split into:
    - [x] D6g1. (done 2026-11-11) Dimwarden guardian fight `/guardian/nest` (nn deck, Lab `forge-mlp`, nest backdrop, Live Gradient Badge) and its readiness evidence.
    - [x] D6g2. (done 2026-11-11) Multilayer companion sprite (64x64 front/back, idle/attack/hurt/faint/evolve; `scripts/art/neuron-pup-multilayer.mjs`) and evolution requirements moved to the Forge Labs (`forge-value`, `forge-mlp`); Guardian battles use the current form's back sprite.
- [x] D7. Conv Caverns (F8), with module 9, the Glyphs dataset and the companion → Convling, split into:
  - [x] D7a. (done 2026-11-11) Glyphs dataset (`lib/datasets/glyphs.ts`, seeded 16x16, 6 classes, shift/rotation/brightness/noise jitter) with tests.
  - [x] D7b. (done 2026-11-11) Conv shape solvers (`lib/solvers/conv.ts`: output size with padding/stride/dilation/ceil, transposed conv, receptive field and jump, params/MACs/FLOPs, layer-stack summary) with brute-force tests.
  - [x] D7c. (done 2026-11-11) Forge module 9 Lab `forge-conv` (`Conv2D` via im2col with stride/padding, `MaxPool2D` with overlapping windows and tie rule; finite-difference checks, 14 wrong versions).
  - [x] D7d. (done 2026-11-11) CNN lessons (3) + 32-card `cnn` deck (`scripts/gen-cnn.mjs`); Readiness skill `convnets`.
  - [x] D7e. Region art, split into:
    - [x] D7e1. (done 2026-11-11) Conv Caverns tileset (`scripts/art/conv-caverns.mjs`) and preview map.
    - [x] D7e2. (done 2026-11-11) Guardian sprite Scanwarden (96x96, `scripts/art/caverns-guardian.mjs`).
    - [x] D7e3. (done 2026-11-12) Two trainers (16x24 walks + 48x48 portraits) and the `theme: "caverns"` battle backdrop.
  - [x] D7f. Guardian fight and companion → Convling evolution, split into:
    - [x] D7f1. (done 2026-11-12) Scanwarden guardian fight `/guardian/caverns` (cnn deck, Lab `forge-conv`, caverns backdrop, Shared Kernel Badge) and its readiness evidence.
    - [x] D7f2. (done 2026-11-12) Convling companion sprite (64x64 front/back, idle/attack/hurt/faint/evolve) and evolution requirements (`forge-conv`).
- [x] D8. (done 2026-11-18) Recurrent Rapids (F9), with module 10 and the companion → Recurrent; plus the *Drift* boss, split into:
  - [x] D8a. (done 2026-11-12) Runes sequence dataset (`lib/datasets/runes.ts`: first-token recall, parity, balanced brackets) with tests.
  - [x] D8b. (done 2026-11-16) RNN solvers (`lib/solvers/rnn.ts`: unrolled forward, BPTT, gradient-norm-vs-time for the vanishing-gradient demo, LSTM/GRU gate maths) with finite-difference tests.
  - [x] D8c. (done 2026-11-17) Forge module 10 Lab `forge-rnn` (`RNN` with BPTT, `GRUCell`; finite-difference checks, 16 known-wrong versions). LSTM stays a solver/lesson topic (D8d).
  - [x] D8d. (done 2026-11-17) Sequence/embedding lessons + 38-card deck (`scripts/gen-seq.mjs`), `sequence-models` Readiness skill.
  - [x] D8e. Region art, split into:
    - [x] D8e1. (done 2026-11-17) Recurrent Rapids tileset (`scripts/art/recurrent-rapids.mjs`) and preview map.
    - [x] D8e2. (done 2026-11-17) Guardian sprite: Loopwyrm (96x96, a ring-coiled serpent whose tail feeds its mouth; memory beads dim away from the head).
    - [x] D8e3. (done 2026-11-17) Two trainers (Ferrier Rill, Scribe Wend; 16x24 walks + 48x48 portraits) and the `theme: "rapids"` battle backdrop.
  - [x] D8f. Guardian fight, companion → Recurrent evolution, and the *Drift* boss, split into:
    - [x] D8f1. (done 2026-11-17) Loopwyrm guardian fight `/guardian/rapids` (seq deck, Lab `forge-rnn`, rapids backdrop, Unrolled Badge) and its readiness evidence.
    - [x] D8f2. (done 2026-11-17) Recurrent companion sprite (64x64 front/back, idle/attack/hurt/faint/evolve) and evolution requirements (`forge-rnn`).
    - [x] D8f3. (done 2026-11-18) The *Drift* boss: sprite (96x96 raft with a drifting-distribution sail), `/guardian/drift` fight on the `seq` deck + `forge-rnn`, Steady Course Badge, Readiness credit.
  - [x] D8g. (done 2026-11-18) Drift-detection content for the boss: solvers (`lib/solvers/drift.ts`: PSI, two-sample KS, rolling-window alarm) with tests, a ~12-card `drift` deck generated natively, and switch `DRIFT_BOSS` to that deck.

## Phase E: Act II regions

- [x] E1. Attention Atoll (T1), with modules 11–13, the attention-map visualiser and the companion → Transformer (split below)
  - [x] E1a. (done 2026-11-19) Attention solvers (`lib/solvers/attention.ts`): stable masked softmax, scaled dot-product attention with analytic backward, sqrt(d) variance demo, multi-head, sinusoidal + RoPE, O(n^2) memory; tests incl. finite differences.
  - [x] E1b. (done 2026-11-19) Lab module 11 `forge-embed-pos` (`Embedding` with scatter-add backward, `sinusoidal_pe`, `rope` with inverse = backward): reference, visible/hidden tests incl. finite differences and the relative-position property, 15 known-wrong versions.
  - [x] E1c. (done 2026-11-20) Lab module 12 `forge-attention` (`causal_mask`, `masked_softmax`, `sdpa` + `sdpa_backward`, `MultiHeadAttention`) with finite-difference checks and 22 known-wrong versions.
  - [x] E1d. (done 2026-11-20) Lab module 13 `forge-block` (GELU, LayerNorm, FeedForward, pre-LN `TransformerBlock`, `block_param_count`, `block_flops`) plus `lib/solvers/transformer.ts` (params/FLOPs/crossover/model size).
  - [x] E1e. (done 2026-11-21) `attention` lessons (3) + 32-card deck (`scripts/gen-attention.mjs`, computed natively, solver-checked in tests).
  - [x] E1f. (done 2026-11-21) Attention-map visualiser (pixel heatmap) at `/dev/attention` and embedded in the attention lessons; pure logic in `lib/viz/attentionMap.ts`. (Lab-page embed deferred to E1g/E1h with the Atoll.)
  - [x] E1g1. (done 2026-11-22) Heedray guardian: 96x96 sprite (front, 4 anims), `/guardian/atoll` fight on the `attention` deck + `forge-attention`, atoll battle backdrop, Softmax Badge, Readiness evidence.
  - [x] E1g2. (done 2026-11-22) Attention Atoll tileset (`scripts/art/attention-atoll.mjs`, 11 animated tile kinds), `ATOLL_PREVIEW` map, and two trainers with walk cycles + portraits (Diver Pell, Tidewatcher Sable); registered on `/dev/sprites`. Playable overworld wiring follows when the overworld engine ships (no region has one yet).
  - [x] E1h. (done 2026-11-24) Companion -> Transformer sprite (64x64 front/back, idle/attack/hurt/faint/evolve; `scripts/art/neuron-pup-transformer.mjs`) and evolution requirements (`forge-embed-pos`, `forge-attention`, `forge-block`).
- [x] E2. Token Tundra (T2), with modules 14–17, the tiny LM trained on the Lore Corpus and the companion → Foundation (split below)
  - [x] E2a. (done 2026-11-29) Lore Corpus (`scripts/data/gen-lore.mjs` -> `content/datasets/lore.json`: seeded original tales, documented process, 80/10/10 split by whole tale) + `lib/datasets/lore.ts` (30-char alphabet, encode/decode, add-k char n-gram baselines) with tests.
  - [x] E2b. (done 2026-11-29) Tokenisation and decoding solvers (`lib/solvers/bpe.ts`: BPE train/encode/decode with tie-breaking rules, token counts and cost; `lib/solvers/decoding.ts`: greedy, beam, temperature, top-k, top-p, repetition penalty, perplexity) with tests.
  - [x] E2c. (done 2026-11-30) Lab module 14 `forge-bpe` (train merges on the Lore Corpus, encode, decode; round-trip and merge-order hidden tests, known-wrong versions).
  - [x] E2d. (done 2026-11-30) Lab module 15 `forge-sampling` (greedy, temperature, top-k, top-p, beam; distribution tests on fixed seeds, known-wrong versions).
  - [x] E2e. (done 2026-12-01) Lab module 16 `forge-kv-cache` (incremental decoding equals full recompute; cache shapes; known-wrong versions). T5 reuses it for the speed-up measurement.
  - [x] E2f. (done 2026-12-01) Lab module 17 `forge-tiny-lm` (a tiny char/BPE LM on the Lore Corpus that must beat the n-gram baselines on validation; finite-difference checks on its loss).
  - [x] E2g. (done 2026-12-02) `tokens` lessons + deck (`scripts/gen-tokens.mjs`, computed natively), `tokenization-lm` Readiness skill.
  - [x] E2h. Region art, split into:
    - [x] E2h1. (done 2026-12-02) Token Tundra tileset (`scripts/art/token-tundra.mjs`) and `TUNDRA_PREVIEW` map.
    - [x] E2h2. (done 2026-12-02) Guardian sprite: Mergodon (96x96, a mastodon built of lettered ice blocks; adjacent blocks fuse into merged tokens).
    - [x] E2h3. (done 2026-12-02) Two trainers (Sledder Merrow, Glossarist Ilka; 16x24 walks + 48x48 portraits) and the `theme: "tundra"` battle backdrop.
  - [x] E2i. (done 2026-12-03) Tundra guardian fight (`/guardian/tundra`, badge, Readiness evidence).
  - [x] E2j. (done 2026-12-03) Companion -> Foundation sprite (64x64 front/back, all animations) and evolution requirements (`forge-bpe`, `forge-sampling`, `forge-tiny-lm`).
- [x] E3. Pretrain Peaks (T3), with cost solvers (split below)
  - [x] E3a. (done 2026-12-04) Pretraining solvers (`lib/solvers/pretrain.ts`): training FLOPs (6ND and the exact per-token count from `transformer.ts`), GPU-hours/days/cost (illustrative), Chinchilla parametric loss (Hoffmann 2022 and the 2024 replication fits) with closed-form compute-optimal N and D, mixed-precision memory and ZeRO stages, pipeline bubble, ring all-reduce traffic, fp16/bf16 rounding, MoE total vs active params, capacity and Switch-style balance loss, MinHash/LSH probabilities, mixture weights, checkpoint segments; tests incl. native numpy cross-checks.
  - [x] E3b. (done 2026-12-04) Lab module 18 `forge-moe` (top-k router, renormalised gates, capacity drop, load-balance loss; finite-difference checks on the differentiable parts, known-wrong versions).
  - [x] E3c. (done 2026-12-05) Lab module 19 `forge-data-pipeline` (exact + MinHash near-dup dedup, a heuristic quality filter, temperature mixture sampling; known-wrong versions).
  - [x] E3d. (done 2026-12-05) `pretrain` lessons + deck (`scripts/gen-pretrain.mjs`, computed natively, solver-checked), `pretraining-scale` Readiness skill.
  - [x] E3e. Region art, split into:
    - [x] E3e1. (done 2026-12-06) Pretrain Peaks tileset (`scripts/art/pretrain-peaks.mjs`) and `PRETRAIN_PREVIEW` map.
    - [x] E3e2. (done 2026-12-06) Guardian sprite: Routhorn (96x96, a mountain ram with four crystal expert spines; a brow router gem lights the top-2).
    - [x] E3e3. (done 2026-12-06) Two trainers (Quarrier Tamsin, Guide Corrie; 16x24 walks + 48x48 portraits) and the `theme: "peaks-pretrain"` battle backdrop.
  - [x] E3f. (done 2026-12-06) Routhorn guardian fight `/guardian/pretrain` (pretrain deck, Lab `forge-moe`, peaks-pretrain backdrop, Router Badge) and `pretraining-scale` Readiness evidence.
- [x] E4. Tuning Terraces (T4), with LoRA maths and the decision guide (split below)
  - [x] E4a. (done 2026-12-08) Tuning solvers (`lib/solvers/tuning.ts`): LoRA params per layer and per model, alpha/r scaling (and rsLoRA), forward/merge/backward with B = 0 init, rank bound; fine-tuning memory calculator (full Adam vs LoRA vs QLoRA with NF4 block constants and double quantisation); Bradley-Terry reward-model loss, DPO loss + gradient + implicit rewards, the KL-regularised optimal policy, per-token KL-shaped RLHF reward, PPO clipped objective; distillation KD loss with the T^2 factor; a house decision guide (prompt vs RAG vs fine-tune vs train). Tests incl. finite differences and native numpy cross-checks.
  - [x] E4b. (done 2026-12-08) Lab module 20 `forge-lora` (`LoRALinear`: forward, backward, merge/unmerge, B = 0 init; finite-difference checks, frozen-base check, known-wrong versions).
  - [x] E4c. (done 2026-12-09) Lab module 21 `forge-dpo` (reward-model BT loss, DPO loss and gradient, implicit reward accuracy; finite-difference checks, known-wrong versions).
  - [x] E4d. (done 2026-12-09) `tuning` lessons + deck (`scripts/gen-tuning.mjs`, computed natively, solver-checked) incl. the decision guide, `adaptation-alignment` Readiness skill.
  - [x] E4e. Region art, split into:
    - [x] E4e1. (done 2026-12-10) Tuning Terraces tileset (`scripts/art/tuning-terraces.mjs`) and `TERRACES_PREVIEW` map.
    - [x] E4e2. (done 2026-12-10) Guardian sprite: Graftox (96x96, a frost-stone ox, the frozen base, with two grafted jade vines A and B whose blossom is the low-rank update; its attack merges them).
    - [x] E4e3. (done 2026-12-10) Two trainers (Grafter Ines, Ranker Tobin; 16x24 walks + 48x48 portraits) and the `theme: "terraces"` battle backdrop.
  - [x] E4f. (done 2026-12-10) Tuning Terraces guardian fight (`/guardian/terraces`, deck + Lab `forge-lora`, badge, Readiness evidence).
- [x] E5. Inference Interchange (T5), with the KV-cache lab and serving maths (split below)
  - [x] E5a. (done 2026-12-11) Serving solvers (`lib/solvers/serving.ts`): KV cache per token for MHA/GQA/MQA and max batch/context under a GPU memory budget; roofline (arithmetic intensity, ridge point, compute- vs memory-bound); prefill vs decode time, TTFT/TPOT/end-to-end latency and throughput (illustrative hardware as parameters); static vs continuous batching step simulator; int8/int4 absmax and affine quantisation (per-tensor, per-channel, group-wise, round-half-even like numpy) with error and effective bits; speculative decoding (expected tokens per pass, speed-up, optimal draft length, acceptance = 1 - TV, the exact accept/residual rule whose output law equals the target); nearest-rank percentiles and Little's law; prompt-caching cost; cascade routing cost. Tests incl. native numpy cross-checks.
  - [x] E5b. (done 2026-12-11) Lab module 22 `forge-quant` (absmax/affine int8 and int4, per-channel and group-wise, dequantised matmul error; outlier test; known-wrong versions).
  - [x] E5c. Lab 23 and the Forge 16 panel, split into:
    - [x] E5c1. (done 2026-12-12) Lab module 23 `forge-speculative` (the accept/residual step, whose empirical output law must match the target on fixed seeds; expected-tokens formula; known-wrong versions).
    - [x] E5c2. (done 2026-12-12) The Forge 16 KV-cache speed-up measurement panel.
  - [x] E5d. (done 2026-12-13) `serving` lessons + deck (`scripts/gen-serving.mjs`, computed natively, solver-checked), `inference-serving` Readiness skill.
  - [x] E5e. Region art, split into:
    - [x] E5e1. (done 2026-12-13) Inference Interchange tileset (`scripts/art/inference-interchange.mjs`) and `INTERCHANGE_PREVIEW` map.
    - [x] E5e2. (done 2026-12-15) Guardian sprite: Cachelon (96x96, a station tortoise in a conductor's cap whose shell is a locker wall, cyan Key doors over magenta Value doors, one column per token; idle appends a column, Prefill Burst opens every door at once then fires tokens one by one).
    - [x] E5e3. (done 2026-12-15) Two trainers (Dispatcher Odile, Drafter Juno; 16x24 walks + 48x48 portraits) and the `theme: "interchange"` battle backdrop.
  - [x] E5f. (done 2026-12-16) Cachelon guardian fight `/guardian/interchange` (serving deck + Lab 16 `forge-kv-cache`, interchange backdrop, Locker Badge) and `inference-serving` Readiness evidence.

## Phase F: Act III regions (applied-AI core)

- [x] F1. Prompt Plaza (A1), split into:
  - [x] F1a. (done 2026-12-16) Prompting solvers (`lib/solvers/prompting.ts`): strict template rendering and delimiting of untrusted text, a JSON-Schema-subset validator with the validate-and-retry loop over scripted (simulated) model outputs and its success/expected-attempt maths, context packing by priority under a token budget, cost and latency of prompt length, chain-of-thought cost per correct answer, self-consistency (exact majority/plurality vote accuracy and its cost), few-shot selection (cosine top-k and MMR), revision comparison on a shared eval set (Wilson interval, exact McNemar, a house ship rule with slice-regression guard), a stable prompt version id. Tests incl. native numpy/python cross-checks.
  - [x] F1b. (done 2026-12-17) Lab module 24 `forge-structured-output` (Python: a schema validator and the validate-repair-retry loop against a scripted fake model; hidden tests and known-wrong versions; no gradients, so no finite-difference checks).
  - [x] F1c. (done 2026-12-22) `prompting` lessons + deck (`scripts/gen-prompting.mjs`, computed natively, solver-checked), `prompt-engineering` Readiness skill.
  - [x] F1d. Region art, split into:
    - [x] F1d1. (done 2026-12-22) Prompt Plaza tileset (`scripts/art/prompt-plaza.mjs`) and `PLAZA_PREVIEW` map.
    - [x] F1d2. (done 2026-12-23) Guardian sprite: Mandibrace (96x96, a stag beetle in a printer's apron whose brass mandibles are curly braces around a template slot; idle fills the slot and ticks the schema form on its belly, Strict Parse finds one invalid field, repairs it and stamps the reply valid).
    - [x] F1d3. (done 2026-12-23) Two trainers (Compositor Vesna, Proofer Anselm; 16x24 walks + 48x48 portraits) and the `theme: "plaza"` battle backdrop.
  - [x] F1e. (done 2026-12-24) Mandibrace guardian fight `/guardian/plaza` (prompting deck + Lab 24 `forge-structured-output`, plaza backdrop, Strict Parse Badge) and `prompt-engineering` Readiness evidence.
- [x] F2. Lumen Labs Handbook corpus + golden set, split into:
  - [x] F2a. (done 2026-12-24) The corpus: 142 original documents (18 superseded versions, 7 planted conflicts, 3 near-duplicate families) from marked-up sources (`scripts/data/gen-handbook.mjs`), with a separate, computed answer key of 343 facts and their exact character ranges (`lib/datasets/handbook.ts`, `handbookLabels.ts`).
  - [x] F2b. (done 2026-12-25) The golden set: 210 original questions in 9 types (direct, paraphrased, exact, family, outdated, conflict, multi-hop, unanswerable, tool), labelled by fact id (`scripts/data/gen-golden.mjs`, `lib/datasets/golden.ts`), with computed answers, relevant and misleading sections, a dev/test split that shares no fact, and a word-overlap baseline per type.
- [x] F3. Retrieval Reef (A2), split into:
  - [x] F3a. (done 2026-12-25) Lexical retrieval solvers (`lib/solvers/retrieval.ts`): fixed, sentence, recursive and structure-aware chunkers with exact offsets, BM25 with a per-term explanation, fact-level metrics (recall, complete, MRR, nDCG, "cut" vs "missed") and a word-budget cutoff; the golden-set harness (`lib/datasets/goldenEval.ts`) and measurements per chunker and question type.
  - [x] F3b. (done 2026-12-26) Dense, hybrid and reranking solvers (`lib/solvers/denseRetrieval.ts`): TF-IDF, LSA by truncated SVD with query fold-in, RRF, a trained six-feature reranker, a filter for the version in force on a date; assembled in `lib/datasets/handbookPipeline.ts` and measured on held-out questions with paired tests. LSA and plain hybrid fusion do not beat BM25 here.
  - [x] F3c. (done 2026-12-26) Lab module 25 `forge-bm25` (Python: chunker with offsets, inverted index, BM25, recall@k and MRR; hidden tests, known-wrong versions).
  - [x] F3d. (done 2026-12-29) Lab module 26 `forge-hybrid` (numpy: TF-IDF, LSA embeddings, cosine top-k with a filter before the cut, RRF, hybrid search; hidden tests, 29 known-wrong versions).
  - [x] F3e. (done 2026-12-29) `retrieval` lessons + deck (`scripts/gen-retrieval.mjs`, computed natively, solver-checked, with new vector-index solvers in `lib/solvers/ann.ts`; ANN indexes and pgvector facts web-checked and dated), `rag-retrieval` Readiness skill.
  - [x] F3f. (done 2026-12-30) The `/reef` pipeline bench, split into:
    - [x] F3f1. (done 2026-12-30) Semantic chunker in `lib/solvers/semanticChunk.ts` (cuts where neighbouring text differs most, by LSA embeddings fitted on whole documents), measured against the other chunkers on the golden set.
    - [x] F3f2. (done 2026-12-30) The bench: pick chunker, retriever, fusion, reranker and filter, run on the golden set in a worker, see metrics per question type, compare two runs with a paired test and inspect each miss.
  - [x] F3g. (done 2026-12-30) Scenarios on the bench: outdated versions, conflicting documents, multi-hop, "retrieval is the wrong tool".
  - [x] F3h. (done 2027-01-01) Region art, split into:
    - [x] F3h1. (done 2026-12-31) Retrieval Reef tileset (`scripts/art/retrieval-reef.mjs`) and `REEF_PREVIEW` map.
    - [x] F3h2. (done 2026-12-31) Guardian sprite: Rankraken (96x96, `scripts/art/reef-guardian.mjs`), an octopus librarian that searches its card index, reranks three pages and cites the evidence.
    - [x] F3h3. (done 2027-01-01) Two trainers, Splicer Nerine and Sounder Tavi (16x24 walks + 48x48 portraits, `scripts/art/reef-trainers.mjs`), and the `theme: "reef"` battle backdrop.
  - [x] F3i. (done 2027-01-01) Rankraken guardian fight `/guardian/reef` (retrieval deck + Lab 26 `forge-hybrid`, reef backdrop, Cited Evidence Badge) and `rag-retrieval` Readiness evidence.
- [ ] F4. Eval Courthouse (A4), split into:
  - [x] F4a. Judge-evaluation solvers (`lib/solvers/judging.ts`): raw agreement, Cohen's κ (and weighted κ for ordinal scores), confusion against human labels, bootstrap intervals, position-swap consistency, length-bias estimate, and pass-rate correction for an imperfect judge. Tests incl. native numpy cross-checks.
  - [x] F4b. (done 2027-01-02) The judge-bias dataset (`lib/llmsim/judge.ts`): a seeded, documented generator of answer pairs with human labels and simulated judge scores carrying planted length and position bias; tests show the solvers recover what was planted.
  - [ ] F4c. Lab module 27: κ, calibration against human labels, and bias detection and mitigation (hidden tests, known-wrong versions).
  - [ ] F4d. Regression evals: compare two versions on a shared eval set with slices and a release gate (reuse the paired tests from `lib/solvers/prompting.ts`).
  - [ ] F4e. `evals` lessons + deck (computed natively, solver-checked; current practice web-checked and dated), and deck and Lab evidence for the `llm-evals` Readiness skill.
  - [ ] F4f. The courthouse bench: calibrate a simulated judge on human labels, find its biases, apply a mitigation and re-measure.
  - [ ] F4g. Region art: tileset and map, guardian sprite, two trainers and the battle backdrop (one sub-box per run).
  - [ ] F4h. Guardian fight `/guardian/courthouse` with Readiness evidence.
- [ ] F5. Agent Arcology (A3): the scripted fake LLM, the agent-loop lab, trace-debugging puzzles, guardrails, MCP lessons (web-checked)
- [ ] F6. Safety Sanctum (A6): the attack suite and defence pipeline
- [ ] F7. Ops Observatory (A5): the LLM-app simulator, budget levels and incident drills
- [ ] F8. Multimodal Mesa (A7)

## Phase G: Coding and interview tracks

- [ ] G1. **Code Dojo core ladder:** about 150 C++ problems (port from Algo Clash where available, else author in the same package format), in batches of 6–8 per box (G1a…).
- [ ] G2. **AI-flavoured implement-from-scratch problems** (CUR K2, about 50), in batches of 6.
- [ ] G3. **Codebase viewer** (ARCH §7) with the symbol index.
- [ ] G4. **Comprehension Catacombs:** about 20 codebases (CUR K3), 2 per box.
- [ ] G5. **Pair Pavilion engine:** the assistant panel, intent matching, phases and verification scoring.
- [ ] G6. **Pair Pavilion scenarios:** about 15 (CUR K4), 2 per box.
- [ ] G7. **Design Spire engine:** port Blueprint Clash's Interview Room if present, adapt it for AI design, and run the Ops Observatory canvas inside it.
- [ ] G8. **AI system design case studies:** about 25 (CUR D1), 2 per box.
- [ ] G9. **Product-sense investigations:** about 10 (CUR D2).
- [ ] G10. **Take-home simulator** (CUR D3) and Story Forge.

## Phase H: Finale and post-game

- [ ] H1. **The Hiring Panel:** a full loop (C++ coding, comprehension, AI-assisted, ML/LLM theory, AI design, product sense), the ending "The Offer" and credits.
- [ ] H2. **Post-game:** Research Mode (implement a paper's core idea from an original written spec), Hard Mode and the Endless Arena.

## Phase I: Polish (ongoing)

- [ ] I1. Accessibility audit and fixes.
- [ ] I2. Performance (Pyodide/clang caching, trainer speed, bundle).
- [ ] I3. README with screenshots, plus an authoring guide.
- [ ] I4. **Monthly freshness pass:** re-check time-sensitive lessons (models, tools, MCP, pricing, interview formats) and update the "as of" stamps.
- [ ] I5. Depth: more problems, codebases, scenarios and case studies, guided by weak-area stats.
