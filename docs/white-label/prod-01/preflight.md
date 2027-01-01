# Deployment gate

Use the [stage and op helpers](../START-HERE-STAGING.md) from the selected project.

```bash
op node --import tsx scripts/staging-check.ts --config-only
op node --import tsx scripts/staging-check.ts --json
op node --import tsx scripts/staging-check.ts
```

The first checks Node 24, configuration, staging identity and wildcard classification, flags, provider and signing metadata. Runtime also checks database identity, exact migration checksums, Redis ping, worker and backup freshness and the hosted verifier when enabled. Keep provider flags disabled for fixture tests. IMPORT_SECRET_KEY is a separate base64 encoded 32-byte key when import or bot integration is enabled.

JSON emits exit and checks with name, status and detail. Exit 2 means missing required configuration. Exit 1 indicates runtime failure. Exit 0 permits warnings, disabled options and pending external validation. Correct missing settings before runtime. For failed checks verify networks, migration drift and worker logs before retrying. Never edit stored migration checksums. A stale backup warning needs a verified snapshot. Check public TLS, object access, signer possession and callbacks separately. Never paste rendered secrets or env dumps into tickets.
