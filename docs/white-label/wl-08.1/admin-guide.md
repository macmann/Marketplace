# Administrator operations

Only a platform administrator can open /admin/imports or change settings. The server checks authority again for writes. Normal provider and quota changes use this page. Deployment owners provision gates, the external encryption key and runtime dependencies separately.

Start with assistance disabled. Select the provider and model IDs, then choose image, audio and translation capabilities. Enter credentials into the protected password fields. An empty field retains its previous value. The page shows only configured markers. Settings changes record the actor and changed credential names. Saving does not reveal the underlying values.

Set input, queue and cost ceilings before enabling. Save settings before testing. The connection action verifies model access. The controlled sample uses an extraction request. The Telegram identity and webhook actions require real staging configuration. The dashboard reports last worker activity, usage, merchant estimates, unresolved requests, failed jobs and Telegram update counts.

| Symptom | Action |
|---|---|
| No heartbeat | Verify the existing worker is running with the same database, flags, key, storage and FFmpeg tools |
| Waiting jobs | Check worker activity and backlog before starting additional workers |
| Budget reached | Check the current quote, merchant quota and aggregate reservations. Offer manual creation |
| Uncertain or rate-limited | Check the provider request history before authorizing a retry |
| Invalid output | Verify structured output support for the selected model. Preserve the source for manual entry |
| Pairing expired | Revoke the old code and use a fresh link. Verify the store and chat ID |
| Emergency stop | Turn off assistance or disable deployment gates. Remove external webhooks if needed. Review outstanding calls separately |

Keep simulation on disposable localhost systems. No live credentials are needed there.
