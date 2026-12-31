# Signals and incident response

- GET /api/health checks the web service. /api/ready includes the maintenance worker. The Android worker has its own heartbeat. Inspect Operations for backlog, recent failures, storage sample, late retention, AI spend and queued notifications.
- Run node --import tsx scripts/preflight.ts in the deployment environment. --config-only excludes runtime dependencies. --simulate-alert adds a synthetic failure and exits nonzero. JSON contains check names and time only. Forward exit status to an approved scheduler. No live alert was sent.
- For missing configuration compare environment names and image SHA. For unauthorized requests check issuer, roles and consent. For 429 or 5xx wait for provider recovery. Avoid repeated dispatch. For uncertain payment or notification delivery reconcile first.
- Restore database availability before resuming the queue. Check Redis separately from the durable PostgreSQL build records. A stale Android lease resumes polling the same run. Inspect cleanup, orphan keys and expired credentials after interruption.
- Monitor certificates, disk/inodes, DB connection usage, object quotas, backup age, GitHub limits and outbox age outside the request path. Keep audit logs private. Do not retain token headers, signed URLs, raw provider responses, addresses or artwork.
