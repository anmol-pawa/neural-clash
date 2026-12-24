=== prod-glowpad | Glowpad product spec | Product | 2026-03-10 | 2
Glowpad is a handheld trainer that runs small companion models without a connection.
## Who it is for
Field teams who work where there is no signal: rangers, inspectors and ship crews.
## How it works
Models are compressed to 8-bit weights and loaded over a cable or local wifi. The device holds up to [[glowpad.models:six models]] and swaps between them in under a second. Results wait on the device and are sent by edge-sync when a connection returns.
## Hardware
The battery lasts [[glowpad.battery:11 hours]] of steady use. The case survives rain and a drop from [[glowpad.drop:1.5 metres]], but not being under water.
=== help-glowpad | Glowpad help | Support | 2026-03-12 | 1
## The screen stays dark
Hold the power button for [[glowpad.reset:12 seconds]] to force a restart. If nothing happens, charge it for half an hour and try again.
## Results are not arriving in the workspace
Open Settings, then Sync, and check the queue. The device keeps results for [[glowpad.queue:21 days]] without a connection. After that the oldest are overwritten.
## A model will not load
The file is probably not in 8-bit form. Export it again from Copperkite with the "handheld" profile.
=== prod-tidepool | Tidepool product spec | Product | 2026-02-12 | 3
Tidepool stores datasets, keeps every version and shows who changed what.
## Who it is for
Data teams who need to answer the question "which data trained this model?"
## How it works
Files are cut into blocks, and a block that has been seen before is stored only once. Each saved version is a list of blocks, so going back is instant. Uploads arrive through tide-ingest. One file may be up to [[tidepool.file:50 GB]].
## Sharing
A dataset can be shared with a person, a team or a link. Links expire after [[tidepool.link:seven days]] and never work for Restricted data.
=== help-tidepool | Tidepool help | Support | 2026-02-20 | 2
## My upload stops halfway
Uploads resume from the last complete block. Start the same upload again within [[tidepool.resume:48 hours]] and it continues.
## Two people edited the same dataset
Both edits are kept as separate branches. Open Compare, choose which rows win, and save a merged version.
## Storage use did not fall after I deleted a version
Blocks shared with another version are still needed. Space is returned by a clean-up that runs every [[tidepool.cleanup:Sunday]].
=== prod-emberline | Emberline product spec | Product | 2026-04-01 | 4
Emberline serves models over an API, with one address for every model size.
## Who it is for
Product teams who want an answer from a model without running graphics cards.
## How it works
The inference-router picks a machine that already holds the model. Requests are batched as they arrive, and tokens stream back as they are made. Requests that repeat the same opening text are cheaper, because that part is cached for [[emberline.cache:10 minutes]].
## Limits
Prompt and answer together may use up to [[emberline.context:64,000 tokens]]. A single request may run for [[emberline.timeout:120 seconds]].
=== help-emberline | Emberline help | Support | 2026-04-15 | 2
## I get error 429
You are sending requests faster than your plan allows. Wait for the time in the retry header, then try again with growing pauses. The limit counts per [[emberline.window:minute]], not per day.
## The answer stops in the middle of a sentence
The answer reached its maximum length. Raise the limit in the request; the default is [[emberline.maxout:1,024 tokens]].
## The first word takes a long time
Long prompts take longer to read. Put the unchanging part first so that it can be cached, and trim documents you do not need.
=== prod-quillcast | Quillcast product spec | Product | 2026-05-06 | 2
Quillcast is a workshop for prompts: write them, test them and release them.
## Who it is for
Teams with more prompts than they can keep in their heads.
## How it works
Every prompt has versions, an owner and an evaluation set. A new version goes live only if it passes. Rolling back takes one click, and the last [[quillcast.versions:50 versions]] are kept.
## Checks
A test run may use up to [[quillcast.cases:2,000 cases]]. Results are split by label, so a drop in one group is not hidden by a rise in another.
=== help-quillcast | Quillcast help | Support | 2026-05-20 | 1
## My new version will not go live
Open the test report. A version is held back when any labelled group falls by more than [[quillcast.gate:two points]], even if the average went up.
## A variable shows up as plain text
The name in the braces does not match the input. Names are case sensitive.
## Someone changed my prompt
Open History to see who and why. To stop it, turn on [[quillcast.lock:owner approval]] in the prompt's settings.
=== prod-lanternwatch | Lanternwatch product spec | Product | 2026-01-28 | 3
Lanternwatch tells you when a live model starts to behave differently.
## Who it is for
Anyone who has learned about a broken model from an angry customer.
## How it works
It compares today's inputs and outputs with a reference window of [[lanternwatch.window:28 days]]. When the difference passes a threshold, it raises an alert and shows the examples that moved most.
## What it cannot do
It sees change, not mistakes. Without labelled outcomes it cannot tell you that accuracy fell. Checks run every [[lanternwatch.interval:15 minutes]].
=== help-lanternwatch | Lanternwatch help | Support | 2026-02-08 | 1
## I get too many alerts
Raise the threshold or group the features. A weekly pattern is often mistaken for drift, so use a reference window that covers full weeks.
## An alert fired but the model is fine
Inputs can shift without harm. Mark the alert as expected and the new data joins the reference window after [[lanternwatch.absorb:three days]].
## The dashboard is empty
The first comparison needs at least [[lanternwatch.min:1,000 predictions]]. Check that the model is sending its logs.
=== prod-mossgraph | Mossgraph product spec | Product | 2026-06-18 | 2
Mossgraph searches documents by words and by meaning, and returns the passages with their sources.
## Who it is for
Teams that build question answering over their own documents.
## How it works
Documents are split into passages, turned into vectors by embed-worker and stored in search-index. Word search and vector search run side by side and their rankings are merged. A changed document is searchable again within [[mossgraph.fresh:five minutes]].
## Filters
Every passage carries its date, owner and version. A search can use up to [[mossgraph.filters:ten filters]] at once, and access rules are applied before ranking.
=== help-mossgraph | Mossgraph help | Support | 2026-07-02 | 1
## It finds an old version of a page
Add a filter on status, or remove the old page. Mossgraph does not guess which version you meant.
## A product code is never found
Vectors blur rare codes. Set the word-search weight above [[mossgraph.weight:0.5]] for searches that contain part numbers or error codes.
## Some passages are missing
Scanned pages contain pictures of text. Turn on text recognition for the source, and expect it to take about [[mossgraph.ocr:two seconds a page]].
=== prod-fernloom | Fernloom product spec | Product | 2025-12-03 | 2
Fernloom is where people label data and settle disagreements.
## Who it is for
Teams who need labels they can trust, and proof of that trust.
## How it works
Each item goes to [[fernloom.raters:three raters]]. When they disagree, a senior rater decides and writes the reason, which becomes part of the guide. Agreement is reported with a figure that removes luck.
## Quality checks
Known answers are mixed in at a rate of [[fernloom.gold:one in twenty]]. A rater who misses too many is paused and retrained.
=== help-fernloom | Fernloom help | Support | 2025-12-18 | 1
## Raters keep disagreeing
Read the items they split on. Usually the guide is missing a rule. Add one with an example, and relabel the affected items.
## How do I bring in labels from a spreadsheet?
Save it as CSV with one row per item. The import accepts [[fernloom.import:100,000 rows]] at a time.
## A project is stuck at 99%
The last items are waiting for a senior rater. Items left for [[fernloom.stale:four days]] trigger a reminder to the project owner.
=== prod-copperkite | Copperkite product spec | Product | 2026-05-28 | 2
Copperkite shrinks a trained model and packs it for small devices.
## Who it is for
Engineers who must fit a model into a fixed amount of memory.
## How it works
Choose a target device and a largest acceptable loss in score. Copperkite tries 8-bit and 4-bit weights, measures each on your own test data and keeps the smallest one that passes. A typical run takes [[copperkite.run:40 minutes]].
## Output
You receive one signed file. Devices refuse a file whose signature is older than [[copperkite.signature:180 days]].
=== help-copperkite | Copperkite help | Support | 2026-06-09 | 1
## The packed model scores much lower
A few very large weights spoil a shared scale. Turn on per-channel scaling and run it again. Keep the last layer at [[copperkite.lastlayer:16-bit]] if that is not enough.
## The device rejects the file
Its signature has probably expired. Pack the model again; the score does not change.
## The run ends with "no candidate passed"
Your largest acceptable loss is too strict for the target. Start with [[copperkite.loss:one point]] and tighten it later.
