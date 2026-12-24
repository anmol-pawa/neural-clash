=== pol-leave | Paid leave policy | People | 2026-02-01 | 3 | 2024-03-01
Everyone at Lumen Labs is expected to rest. This policy covers planned time off; sick days are in the Sick leave policy.
## Allowance
Full-time staff receive [[leave.days:28 days|25 days]] of paid leave each calendar year, on top of public holidays. Part-time staff receive the same allowance scaled to their contracted hours.
## Booking
Request leave in the People portal at least [[leave.notice:two weeks]] ahead for breaks longer than three days. Your lead has three working days to answer. A request with no answer after that counts as approved.
## Carry-over
Up to [[leave.carryover:8 days|5 days]] of unused leave moves into the next year and must be used by the end of [[leave.carryover.deadline:June|March]]. Anything above that lapses, unless your lead stopped you from taking it.
=== pol-sick | Sick leave policy | People | 2025-09-01 | 2
Being ill does not use up your holiday.
## Reporting
Message your lead before [[sick.report:10:00]] local time on the first day. You do not have to describe the illness.
## Evidence
A medical note is needed only when an absence lasts longer than [[sick.note:five working days]]. Send it to the People team, not to your lead.
## Pay
Sick leave is paid in full for up to [[sick.paid:twelve weeks]] in any rolling year. After that the People team will talk you through long-term support.
=== pol-parental | Parental leave policy | People | 2026-01-01 | 2 | 2023-06-01
This policy applies to birth, adoption and surrogacy, and to every parent equally.
## Length
Each parent may take [[parental.weeks:20 weeks|14 weeks]] at full pay. The time can be split into at most three blocks within [[parental.window:18 months|12 months]] of the child arriving.
## Telling us
Give the People team [[parental.notice:ten weeks]] of notice where you can. Dates can move; we plan around a range.
## Coming back
The first [[parental.return:four weeks]] after returning may be worked at 60% time on full pay. New parents are taken off the on-call rota for six months unless they ask to stay on it.
=== pol-remote | Remote work policy | People | 2026-04-01 | 4 | 2024-01-15
Most roles can be done from home, from an office, or from a mix of both.
## Where you may work
You may work from any country where Lumen Labs has a legal entity. Working from another country is limited to [[remote.abroad:30 days|20 days]] a year and needs approval from the People team before you travel.
## Core hours
Teams overlap between [[remote.core:13:00 and 16:00 UTC]]. Meetings that need the whole team belong inside that window.
## Home office money
New remote staff receive [[remote.stipend:900 credits|600 credits]] for a desk, chair and screen, and may claim a refresh every [[remote.refresh:three years]].
## Data at home
Customer data stays on managed laptops. Do not print it, and do not copy it to a personal device.
=== pol-expenses | Expenses policy | Finance | 2026-03-01 | 5 | 2024-09-01
Spend company money as carefully as your own, then claim it quickly.
## Limits without prior approval
| Category | Limit |
| --- | --- |
| Meals while travelling | [[expense.meal:55 credits a day|40 credits a day]] |
| Team event, per person | [[expense.event:35 credits]] |
| Books and courses | [[expense.books:400 credits a year]] |
## Claiming
Submit receipts within [[expense.deadline:45 days|60 days]] of the purchase. Late claims need a note from a director. A receipt is not needed for purchases under [[expense.noreceipt:15 credits]].
## Payment
Approved claims are paid on the [[expense.payday:10th and 25th|last working day]] of the month.
=== pol-travel | Business travel policy | Finance | 2025-11-01 | 3 | 2023-10-01
Travel when being in the room changes the outcome. Otherwise, call.
## Booking
Book through the travel desk at least [[travel.advance:21 days|14 days]] before departure. Trains are the default for journeys under [[travel.train:five hours]].
## Flights and rooms
Economy is standard. Premium economy is allowed on flights longer than [[travel.premium:eight hours|ten hours]]. Hotel rooms are capped at [[travel.hotel:180 credits a night|150 credits a night]].
## Safety
Register every international trip with the Security team. If you lose a laptop while travelling, follow the Lost or stolen device guide straight away.
=== pol-purchasing | Purchasing policy | Finance | 2026-01-15 | 3 | 2024-02-01
This policy covers anything bought from an outside supplier, including software subscriptions.
## Who can approve
| Yearly cost | Approver |
| --- | --- |
| Up to 2,000 credits | Team lead |
| Up to [[purchase.director:25,000 credits|15,000 credits]] | Director |
| Above that | Finance lead and one founder |
## New suppliers
A supplier that will hold customer data needs a vendor review before the contract is signed. The Security team completes a review in [[purchase.review:ten working days]].
## Renewals
Finance emails the owner of each subscription [[purchase.renewal:60 days|30 days]] before it renews. If nobody answers, the subscription is cancelled.
=== pol-access | Access control policy | Security | 2026-05-01 | 4 | 2024-06-01
People get the access they need for their work, for as long as they need it, and no more.
## Sign-in
Every account uses single sign-on with a [[access.mfa:hardware security key|code from an authenticator app]]. Text-message codes are not accepted.
## Production access
Production access is granted per service and expires after [[access.prod:8 hours|24 hours]]. Request it in the access tool with a ticket number. Service owners approve requests; nobody approves their own.
## Reviews
Service owners review their access lists every [[access.review:90 days|180 days]]. Access that nobody confirms is removed.
## Leavers
All access is removed within [[access.leaver:one hour]] of a person's last working day ending.
=== pol-secrets | Secrets and keys policy | Security | 2026-02-15 | 2 | 2024-08-01
A secret is anything that grants access: passwords, API keys, tokens and private certificates.
## Storage
Keep secrets in the vault. Never put them in source code, tickets, chat or a prompt.
## Rotation
Service keys rotate every [[secrets.rotate:60 days|180 days]]. Customer-facing signing keys rotate every [[secrets.signing:12 months]].
## Leaks
A leaked secret is revoked first and investigated second. The service owner must revoke it within [[secrets.revoke:30 minutes|4 hours]] of the report, even if that causes an outage.
=== pol-dataclass | Data classification policy | Security | 2025-10-01 | 2
Every dataset and document has one of four labels.
## Labels
| Label | Meaning | Example |
| --- | --- | --- |
| Public | Anyone may read it | Product documentation |
| Internal | Staff only | This handbook |
| Confidential | Named teams only | Customer contracts |
| Restricted | Named people only | [[data.restricted:Health and payment records]] |
## Handling
Confidential and Restricted data must be encrypted at rest and in transit. Restricted data may never be used in a prompt, a training set or a demo.
## Unlabelled data
Treat anything without a label as [[data.default:Confidential]] until its owner decides.
=== pol-retention | Data retention policy | Legal | 2026-06-01 | 3 | 2024-04-01
We keep data for as long as it has a use or a legal reason, and then delete it.
## Schedule
| Data | Kept for |
| --- | --- |
| Request logs | [[retention.logs:30 days|90 days]] |
| Audit events | [[retention.audit:7 years]] |
| Support tickets | [[retention.tickets:24 months|36 months]] |
| Deleted customer datasets | [[retention.deleted:14 days|30 days]] in the recycle area |
## Legal hold
A legal hold pauses deletion for named records. Only the Legal team can place or lift one.
## Backups
Backups expire after [[retention.backup:35 days]]. A deleted record may therefore remain in a backup for that long.
=== pol-aiuse | Responsible AI use policy | Research | 2026-07-01 | 3 | 2025-01-15
This policy covers how staff use language models at work, and how we ship them to customers.
## Staff use
Use only assistants on the approved list. [[ai.input:Internal data is allowed; Confidential data needs a signed zero-retention agreement|Only Public data is allowed]].
## Shipping a model feature
A feature that shows generated text to customers needs an evaluation set of at least [[ai.evalset:200 labelled cases|50 labelled cases]], a named owner and a way to switch it off.
## Human review
A person must approve any model-suggested action that [[ai.human:moves money, deletes data or contacts a customer]].
## Disclosure
Tell customers when they are talking to a model.
=== pol-incident | Incident management policy | Platform | 2026-03-15 | 4 | 2024-05-15
An incident is any unplanned event that harms customers or puts their data at risk.
## Severity
| Level | Meaning | First public update |
| --- | --- | --- |
| SEV1 | Most customers cannot work | [[incident.sev1.update:20 minutes|45 minutes]] |
| SEV2 | A major feature is broken | [[incident.sev2.update:60 minutes|2 hours]] |
| SEV3 | A minor or partial fault | None required |
## Roles
The first responder is incident commander until they hand over. The commander coordinates and does not debug.
## Afterwards
Every SEV1 and SEV2 gets a blameless review within [[incident.review:five working days|ten working days]]. Each action in the review has one owner and a date.
=== pol-oncall | On-call policy | Platform | 2026-03-15 | 3 | 2024-05-15
Each production service has a rota with a primary and a secondary responder.
## Response times
| Service tier | Acknowledge within | Hours |
| --- | --- | --- |
| Tier 1 | [[oncall.tier1:5 minutes|10 minutes]] | All day, every day |
| Tier 2 | [[oncall.tier2:15 minutes|30 minutes]] | All day, every day |
| Tier 3 | [[oncall.tier3:Next working day]] | Working hours |
A page that nobody acknowledges moves to the secondary, then to the engineering director.
## Pay and rest
A week on call pays [[oncall.pay:350 credits|250 credits]]. If you are paged between midnight and 06:00, take the next morning off.
## Rota rules
Nobody is on call more than one week in [[oncall.frequency:five|four]]. New engineers shadow for [[oncall.shadow:two weeks]] before taking the pager.
=== pol-change | Change and release policy | Platform | 2026-04-15 | 2
Small, reversible changes reach customers sooner and break less.
## Before release
Every change needs one reviewer who did not write it and a passing test run. A database migration needs [[change.migration:two reviewers]], and one of them must be from the Data team.
## Rolling out
Tier 1 services release to [[change.canary:5% of traffic]] for [[change.soak:30 minutes]] before going further. The rollout tool stops by itself if the error rate doubles.
## Freeze
No releases from [[change.freeze:20 December to 3 January]], except for fixes approved by the engineering director.
=== pol-vuln | Vulnerability response policy | Security | 2025-12-01 | 2 | 2024-07-01
We fix security weaknesses on a clock that starts when the finding is confirmed.
## Deadlines
| Rating | Fix within |
| --- | --- |
| Critical | [[vuln.critical:48 hours|7 days]] |
| High | [[vuln.high:14 days|30 days]] |
| Medium | [[vuln.medium:60 days|90 days]] |
## Outside reports
Researchers can write to the security inbox. We reply within [[vuln.reply:two working days]] and never threaten anyone who reports in good faith.
## Exceptions
Only the head of Security can grant more time, and only in writing.
=== pol-hiring | Hiring policy | People | 2025-08-01 | 2
We hire for evidence of skill, not for polish.
## Panels
An interview loop has [[hiring.stages:four stages]] and at least two interviewers who do not work in the hiring team. Interviewers write notes before reading anyone else's.
## Decisions
The hiring lead decides within [[hiring.decision:three working days]] of the last interview. Every candidate gets an answer.
## Referrals
Staff who refer a successful candidate receive [[hiring.referral:1,200 credits]] once the new colleague has worked here for [[hiring.referral.wait:90 days]].
=== pol-probation | Probation policy | People | 2025-08-01 | 1
Probation is a period of extra support for new colleagues.
## Length
Probation lasts [[probation.length:four months]]. It can be extended once, by up to two months, with written reasons.
## Check-ins
Leads hold a written check-in at weeks 4, 8 and 14. Nothing in the final decision should come as a surprise.
## Notice
During probation either side can end the contract with [[probation.notice:one week]] of notice.
=== pol-notice | Leaving Lumen Labs | People | 2025-08-01 | 2
People move on, and we want to do it well.
## Notice periods
After probation the notice period is [[leaving.notice:six weeks]]. Staff at director level give three months.
## Final pay
Unused paid leave is paid out with the last salary. Leave that was taken but not yet earned is deducted.
## Equipment
Return your laptop and security key within [[leaving.equipment:ten days]]. Facilities sends a prepaid box to remote staff.
=== pol-learning | Learning budget policy | People | 2026-01-01 | 2
Learning is part of the job, not something for evenings.
## Time
Everyone may use [[learning.time:two days a month]] for structured study. Agree the days with your team so that releases and on-call cover still work.
## Conferences
One conference a year is covered, up to [[learning.conference:1,800 credits]] including travel. Speakers may attend a second one.
## Sharing back
After a conference, give a short talk or write a page of notes within a month.
=== pol-opensource | Open source policy | Legal | 2025-07-01 | 1
We use open source every day and give back where we can.
## Using a library
Libraries under permissive licences may be used freely. Copyleft licences need approval from Legal, who answer within [[oss.legal:five working days]].
## Contributing
Bug fixes to outside projects need no approval. Releasing a new project needs [[oss.release:a sign-off from Legal and Security]].
## Personal projects
What you build in your own time, on your own equipment and unrelated to our products, is yours.
=== pol-support | Customer support policy | Support | 2026-05-15 | 3 | 2024-11-01
Support is a product feature. Its targets depend on the customer's plan.
## First reply targets
| Plan | Urgent | Normal |
| --- | --- | --- |
| Starter | [[support.starter.urgent:8 working hours|1 working day]] | 2 working days |
| Team | [[support.team.urgent:2 hours|4 hours]] | 1 working day |
| Enterprise | [[support.ent.urgent:30 minutes|1 hour]] | 4 hours |
## Refunds
Support staff may refund up to [[support.refund:500 credits|200 credits]] without asking. Larger refunds go to the Finance lead.
## Tone
Say what happened, what we are doing and when the customer will hear from us next.
=== pol-sla | Service credits policy | Legal | 2026-05-15 | 2
This policy explains what customers are owed when a product misses its uptime promise.
## Promise
Team plans are promised [[sla.team:99.5% uptime]] each month and Enterprise plans [[sla.ent:99.9% uptime]]. Starter plans have no promise.
## Credits
Below the promise, a customer receives [[sla.credit:10% of the monthly fee]]. Below 99%, they receive 25%.
## Claiming
The customer must ask within [[sla.claim:30 days]] of the end of the affected month. Planned maintenance announced three days ahead does not count as downtime.
=== pol-conduct | Code of conduct | People | 2025-06-01 | 2
Be kind, be honest, and leave room for other people.
## Expectations
Criticise work, never people. Assume that someone in every meeting is hearing the topic for the first time.
## Reporting a concern
Talk to the People team or use the anonymous form. Someone will answer within [[conduct.reply:two working days]]. Retaliation against a person who reports is itself a serious breach.
## Gifts
Decline gifts from suppliers worth more than [[conduct.gift:50 credits]].
=== pol-privacy | Customer privacy policy (internal) | Legal | 2026-06-01 | 2
This is the internal guide to handling privacy requests from customers.
## Requests to see or delete data
Log the request the day it arrives. We answer within [[privacy.request:30 days]]. Confirm the person's identity before sending anything.
## Breach
If personal data may have been exposed, tell Legal at once. The regulator must be told within [[privacy.breach:72 hours]], so do not wait until you are certain.
## Training data
Customer data is used to train models only when the customer has [[privacy.training:opted in in writing]].
=== pol-meetings | Meeting guidelines | People | 2025-05-01 | 1
A meeting is the most expensive way to share information, so use it for decisions.
## Before
Send an agenda [[meeting.agenda:one day ahead]]. If there is no agenda, anyone may decline.
## Quiet time
[[meeting.quiet:Wednesday]] has no internal meetings. Interviews and incidents are the only exceptions.
## After
Post decisions, owners and dates in the team channel the same day.
