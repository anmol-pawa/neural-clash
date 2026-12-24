=== eng-review | Code review guide | Platform | 2026-02-20 | 2
## What a reviewer checks
Correctness first, then tests, then clarity. Style is the formatter's job.
## Size
Keep a change under [[review.size:400 lines]]. Past that, reviewers skim and miss faults. Split the refactoring from the behaviour change.
## Speed
Give a first response within [[review.speed:four working hours]]. If you cannot, say so, and the author will ask someone else.
## Disagreement
Prefer the author's choice when both options are sound. If you are stuck after two rounds, talk in person and write the result in the review.
=== eng-testing | Testing guide | Platform | 2025-11-20 | 2
## Kinds of test
Unit tests cover logic, contract tests cover the edges between services, and a small set of end-to-end tests covers the paths that earn money.
## Flaky tests
A test that fails without a code change gets an owner the same day. It must be fixed within [[test.flaky:three working days]]. Rerunning until it passes hides real races.
## Speed budget
The unit suite must finish in under [[test.budget:six minutes]]. When it does not, the Platform team looks for the slowest ten tests first.
=== eng-api | API design guide | Platform | 2026-01-25 | 3
## Names and shapes
Use plural nouns for collections and plain verbs only for actions. Return the same shape for one item and for a list of items.
## Paging
List endpoints use cursors, not page numbers, and return at most [[api.page:100 items]]. Cursors stay valid for a day.
## Safe retries
Every endpoint that creates something accepts an idempotency key. We remember keys for [[api.idempotency:24 hours]].
## Retiring an endpoint
Announce it [[api.deprecate:six months]] ahead, return a warning header, and contact the ten heaviest callers yourself.
=== eng-logging | Logging and tracing guide | Platform | 2026-06-05 | 2
## What to log
Log one structured line per request with its trace id, caller, duration and result. Never log request bodies, tokens or personal data.
## Sampling
Traces are sampled at [[trace.sample:10% of requests]]. Errors are always kept.
## How long logs live
Request logs are searchable for [[retention.logs:30 days]]. Copy what you need for an incident review before then.
## Alerts
Alert on what customers feel, such as error rate and slow responses, and not on processor load by itself.
=== eng-postmortem | How to write an incident review | Platform | 2026-03-20 | 2
## Purpose
A review explains how the system allowed the failure. It never asks who to blame.
## Contents
Write a timeline in UTC, the customer impact in numbers, what helped, what slowed us down, and the actions. Have it ready within [[incident.review:five working days]].
## Good actions
Each action changes a system, not a person's behaviour. "Be more careful" is not an action. Limit the list to [[postmortem.actions:five actions]], so that they get done.
=== eng-migration | Database migration guide | Data | 2025-09-15 | 2
## Expand, then contract
Add the new column, write to both, backfill, read from the new one, and only then drop the old one. Every step can be undone on its own.
## Backfills
Backfill in batches of [[migration.batch:5,000 rows]] and pause when replica lag passes [[migration.lag:10 seconds]].
## Approval
You need [[change.migration:two reviewers]], including one from the Data team. Attach the lock time measured on a copy of production.
=== eng-rag | Retrieval feature checklist | Research | 2026-08-01 | 1
## Before you build
Check that the answer lives in documents. A question about live numbers, such as today's usage, needs a database query and not a search index.
## Index
Store the version, owner and effective date with every chunk. Remove superseded pages from the index within [[rag.stale:one hour]] of a new version going live.
## Measure
Measure retrieval separately from generation. Ship only when recall at five reaches [[rag.recall:0.85]] on the labelled questions, and look at each question type by itself.
## Answers
Cite the page and section. When nothing relevant is found, the feature must say so.
=== eng-prompts | Prompt release checklist | Research | 2026-07-10 | 1
## Version it
A prompt is code. Keep it in the repository, give it an owner, and review every change.
## Test it
Run the evaluation set on the old and the new prompt. A launch needs at least [[ai.evalset:200 labelled cases]].
## Watch it
Release to [[prompt.canary:10% of users]] first, and compare thumbs-down rates for [[prompt.watch:three days]] before going further.
=== eng-cost | Cloud cost guide | Finance | 2026-02-05 | 2
## Tags
Every resource carries a team tag and a service tag. Untagged resources are switched off after [[cost.untagged:seven days]].
## Budgets
Teams get a warning at [[cost.warn:80% of budget]]. At 100%, new test environments are blocked. Production is never blocked.
## Easy savings
Turn off test systems at night, delete old snapshots, and check whether a smaller model gives the same evaluation score.
=== eng-device | Lost or stolen device guide | Security | 2026-02-25 | 2
## Straight away
Call the Security desk within [[device.report:one hour]] of noticing, day or night. You will not be in trouble for losing it. You will be in trouble for hiding it.
## What Security does
They lock and wipe the device from a distance, end every session and revoke your security keys.
## Replacement
Facilities ships a new laptop within [[device.replace:two working days]]. File a police report if it was stolen, because the insurer asks for one.
=== note-allhands-mar | All-hands notes, March | People | 2026-03-28 | 1
## Decisions
The remote work policy changes in April: the limit for working abroad goes up to [[remote.abroad:30 days]] a year. The People team will publish the full text.
## Numbers
Emberline served its first full month above target. The support backlog fell by a third after the new help centre opened.
## Questions
Someone asked about a four-day week. The founders are not planning a trial this year.
=== note-allhands-sep | All-hands notes, September | People | 2026-09-26 | 1
## Decisions
The winter shutdown runs from [[shutdown.dates:24 December to 1 January]]. It does not use up paid leave. On-call and support cover continue.
## Numbers
Tidepool passed one thousand customer workspaces. Two of every five new customers now begin with Mossgraph.
## Questions
The Oslo office is full on Tuesdays. Facilities will look at the lease next spring.
=== note-security-may | Security bulletin, May | Security | 2026-05-02 | 1
## What changed
Sign-in now needs a [[access.mfa:hardware security key]]. App codes stopped working on 1 May.
Production access now ends after [[access.prod:8 hours]] and not after a full day.
## What to do
Register both of your keys. If you run a service, read your access list this week, because unconfirmed entries will be removed.
## Need help
The Security desk is staffed day and night. It can register a key for you in a few minutes.
=== note-finance-mar | Finance bulletin, March | Finance | 2026-03-02 | 1
## What changed
The meal limit for travel is now [[expense.meal:55 credits a day]]. Claims must arrive within [[expense.deadline:45 days]], which is shorter than before.
## Why
Late claims made the monthly accounts wrong four times last year.
## What stayed the same
Purchases under [[expense.noreceipt:15 credits]] still need no receipt.
=== note-platform-apr | Platform planning notes, April | Platform | 2026-04-08 | 1
## Discussed, not decided
We talked about shortening the canary step to [[!change.soak:15 minutes]] to speed up releases. No decision was made, and the current rule stands until the policy changes.
## Agreed
The scheduler gets a second region in the third quarter. Mobile alerts move to notify-relay.
## Open
Who owns the old image pipeline once media-resizer replaces it?
=== note-support-draft | Draft: faster support targets | Support | 2026-10-12 | 1
## Status
This is a proposal for comment. It is not in force.
## Proposal
Answer urgent Team tickets within [[!support.team.urgent:1 hour]] by adding a weekend shift. Enterprise targets would not change.
## Cost
Four extra people, or about a tenth of the current support budget. Finance has not approved it.
