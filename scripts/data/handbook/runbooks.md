=== rb-auth-lockout | Runbook: auth-gate rejects every sign-in | Platform | 2026-05-10 | 2
## Symptoms
Sign-ins fail for everyone with "invalid signature". Existing sessions keep working.
## Likely cause
The signing key rotated, but some machines still hold the old one.
## Fix
1. Compare the key id on each machine with the one in the vault.
2. Reload keys with the `keys refresh` action. It takes [[rb.auth.refresh:90 seconds]].
3. If that fails, restart machines one zone at a time.
=== rb-auth-slow | Runbook: auth-gate is slow | Platform | 2025-10-14 | 1
## Symptoms
Sign-in takes several seconds. The session store shows high memory use.
## Likely cause
Expired sessions are not being removed, so every lookup scans more entries.
## Fix
1. Check the clean-up job; it should run every [[rb.auth.cleanup:five minutes]].
2. Start it by hand and watch memory fall.
3. Do not flush the whole store: that signs out every customer.
=== rb-ledger-double | Runbook: ledger charged a customer twice | Finance | 2026-06-12 | 2
## Symptoms
Two invoices share a period, or a customer reports a double charge.
## Likely cause
A payment was retried after a timeout without its idempotency key.
## Fix
1. Stop the retry queue. Do not delete anything from it.
2. Find pairs of charges with the same invoice id.
3. Reverse the later one and tell Support, who write to the customer within [[rb.ledger.contact:one working day]].
=== rb-ledger-late | Runbook: ledger invoices are late | Finance | 2025-11-04 | 1
## Symptoms
It is past 06:00 UTC on billing day and invoices are missing.
## Likely cause
The usage totals from audit-log were not ready when the job began.
## Fix
1. Check that the usage export has finished.
2. Start the invoice job again. It skips invoices that already exist, so running it twice is safe.
3. A full run takes [[rb.ledger.run:three hours]]. Tell Support if it will end after noon.
=== rb-embed-backlog | Runbook: embed-worker backlog is growing | Research | 2026-07-08 | 2
## Symptoms
New documents do not show up in search. The queue is longer than [[rb.embed.queue:20,000 passages]].
## Likely cause
One customer uploaded a very large collection, or a graphics card dropped out.
## Fix
1. Look at the queue by customer. Move a single large upload to the slow lane.
2. Count the healthy workers and replace any that report memory errors.
3. Add workers only after both checks, because each one costs money for a full hour.
=== rb-embed-mismatch | Runbook: embed-worker vectors have the wrong size | Research | 2026-07-09 | 1
## Symptoms
search-index refuses writes with "dimension mismatch".
## Likely cause
A new embedding model was released without a new index. Vectors from two models cannot be compared, even when their sizes match.
## Fix
1. Roll the model back.
2. Build a second index with the new model and fill it completely.
3. Switch reads over, and keep the old index for [[rb.embed.keep:seven days]].
=== rb-router-timeouts | Runbook: inference-router timeouts | Research | 2026-04-22 | 3
## Symptoms
Emberline requests end with error 504. Time to first token climbs before the errors begin.
## Likely cause
Long prompts fill the cache memory, so new requests wait in line.
## Fix
1. Check cache memory use. Above [[rb.router.memory:92%]], new requests cannot start.
2. Lower the largest batch by a quarter.
3. Send prompts longer than 32,000 tokens to the reserve pool.
=== rb-router-hot | Runbook: inference-router sends everything to one machine | Research | 2026-02-17 | 1
## Symptoms
One machine is full while the others are idle.
## Likely cause
Routing prefers the machine that has the opening text cached. One popular prompt then pulls all traffic to one place.
## Fix
1. Confirm that the busy requests share an opening.
2. Set the copy count for that prompt to [[rb.router.copies:three]].
3. Watch the cache hit rate; it should dip and then recover.
=== rb-ingest-stuck | Runbook: tide-ingest uploads are stuck | Data | 2026-03-19 | 2
## Symptoms
Uploads stay at 0% for many customers at once.
## Likely cause
The staging disk is full of parts from abandoned uploads.
## Fix
1. Check staging disk use. Uploads pause at [[rb.ingest.disk:90%]].
2. Run the sweep action, which removes parts older than the resume window.
3. Never delete parts by hand: a live upload may still need them.
=== rb-ingest-corrupt | Runbook: tide-ingest checksum failures | Data | 2025-12-11 | 1
## Symptoms
Uploads finish and then fail with "checksum mismatch".
## Likely cause
A proxy between the customer and us changes the data, or a disk is failing.
## Fix
1. See whether the failures share a customer or a machine.
2. Same customer: ask them to upload with encryption end to end.
3. Same machine: take it out of service. Replace it after [[rb.ingest.fail:three failures]] in a day.
=== rb-search-stale | Runbook: search-index returns old documents | Data | 2026-06-25 | 2
## Symptoms
Customers find pages that were replaced or deleted.
## Likely cause
Delete messages were lost while a copy of the index was being rebuilt.
## Fix
1. Compare the document count with the source.
2. Replay changes from the last [[rb.search.replay:six hours]].
3. If counts still differ, rebuild that copy and keep it out of service until it is done.
=== rb-search-recall | Runbook: search-index misses obvious results | Data | 2026-08-14 | 1
## Symptoms
Results got worse, but nothing is failing. The labelled questions score lower than last week.
## Likely cause
The vector index is approximate. As it grows, the old search width visits too small a share of it.
## Fix
1. Measure recall against an exact search on [[rb.search.sample:500 queries]].
2. Raise the search width until recall returns, and note the added delay.
3. If the delay is too high, split the index by customer.
=== rb-notify-dup | Runbook: notify-relay sends messages twice | Platform | 2025-09-30 | 1
## Symptoms
Customers receive the same email two or three times.
## Likely cause
A worker sent the message and stopped before recording it, so another worker sent it again.
## Fix
1. Check for workers that restart often.
2. Make sure the duplicate filter is on. It remembers message ids for [[rb.notify.dedupe:36 hours]].
3. Apologise once, not twice.
=== rb-notify-blocked | Runbook: notify-relay emails go to spam | Platform | 2026-01-30 | 1
## Symptoms
Delivery looks normal, but customers say nothing arrived.
## Likely cause
Our sending address lost its good name after a burst of complaints.
## Fix
1. Check the complaint rate. It must stay below [[rb.notify.complaints:0.1%]].
2. Pause announcements. Keep sign-in and billing messages running on the second address.
3. Raise the volume slowly over a week.
=== rb-config-bad | Runbook: config-store shipped a bad value | Platform | 2026-04-29 | 2
## Symptoms
Several services fail within the same minute, with no release in progress.
## Likely cause
A setting changed. Settings reach every service at once, without a canary.
## Fix
1. Open the change list and look at the last [[rb.config.look:15 minutes]].
2. Revert first and ask questions afterwards.
3. Add a rule that rejects the bad value before you close the incident.
=== rb-config-split | Runbook: config-store copies disagree | Platform | 2025-08-26 | 1
## Symptoms
A setting has one value in one region and another value elsewhere.
## Likely cause
The link between regions broke, and one side stopped accepting writes.
## Fix
1. Find the side that holds the majority: [[rb.config.quorum:three of five]] copies. That side is right.
2. Mend the link and let the others catch up.
3. Never force a write on the smaller side. It will be lost.
=== rb-media-queue | Runbook: media-resizer is behind | Product | 2025-10-22 | 1
## Symptoms
Profile pictures and report images appear late or not at all.
## Likely cause
One huge image blocks a worker until its time runs out.
## Fix
1. Find jobs that have run for longer than [[rb.media.job:45 seconds]].
2. Move them to the large-image lane.
3. Images can always be made again, so clearing the queue is safe.
=== rb-media-memory | Runbook: media-resizer runs out of memory | Product | 2026-02-26 | 1
## Symptoms
Workers restart in a loop, always on the same job.
## Likely cause
A small file unpacks into an enormous picture.
## Fix
1. Remove the job from the queue and keep a copy for a test.
2. Check that the pixel limit is on. It rejects anything above [[rb.media.pixels:80 megapixels]].
3. Add the file to the test set.
=== rb-sched-missed | Runbook: job-scheduler missed a job | Platform | 2026-05-18 | 2
## Symptoms
A nightly job did not run and nobody was told.
## Likely cause
The leader changed at the moment the job was due.
## Fix
1. Check the leader history around the due time. A change takes up to [[rb.sched.leader:25 seconds]].
2. Read the job's notes to see if it is safe to run late.
3. Start it by hand and add a "did not run" alert.
=== rb-sched-overlap | Runbook: job-scheduler runs a job twice at once | Platform | 2025-12-19 | 1
## Symptoms
Two copies of the same job work on the same data.
## Likely cause
The first copy ran longer than its lease, so the scheduler thought it was dead.
## Fix
1. Stop the newer copy.
2. Set the lease to twice the longest normal run. The default is [[rb.sched.lease:ten minutes]].
3. Make the job renew its lease while it works.
=== rb-audit-gap | Runbook: audit-log has a gap | Security | 2026-03-27 | 2
## Symptoms
The sequence numbers jump. An auditor or a daily check reports missing events.
## Likely cause
A sender dropped events while its local buffer was full.
## Fix
1. Tell the Security team before you do anything else.
2. Ask senders to resend. They keep events locally for [[rb.audit.buffer:four days]].
3. Write a gap record. Never renumber events to hide the hole.
=== rb-audit-slow | Runbook: audit-log searches time out | Security | 2026-01-13 | 1
## Symptoms
Searches over long periods end without a result.
## Likely cause
Older events sit in cold storage, which is cheap and slow.
## Fix
1. Ask for a shorter period. The last [[rb.audit.hot:60 days]] are in fast storage.
2. For anything older, start an export and wait for the message.
3. Do not add a new index during the day.
=== rb-edge-conflict | Runbook: edge-sync conflicts after a long trip offline | Product | 2026-04-24 | 2
## Symptoms
A Glowpad comes back online and its results appear beside newer ones.
## Likely cause
The device clock drifted, so its records look older or newer than they are.
## Fix
1. Check the clock difference in the sync report. Above [[rb.edge.clock:two minutes]], records are held for review.
2. Correct the times using the first contact as the reference.
3. Release the records. Both copies are kept until someone chooses.
=== rb-edge-storm | Runbook: edge-sync is flooded after an outage | Product | 2026-05-30 | 1
## Symptoms
Thousands of devices reconnect in the same minute and most are refused.
## Likely cause
All devices waited for the same length of time before trying again.
## Fix
1. Turn on admission control, which lets in [[rb.edge.admit:400 devices a second]].
2. Check that devices use a random wait before each retry.
3. Do not restart the service. That starts the flood again.
