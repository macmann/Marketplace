# Upgrade the running Coolify staging resource

**Superseded for Coolify deployments.** Use the [four-service recovery procedure](../prod-01.2/README.md) to avoid the optional image pull failure.

Perform this only in an authorized maintenance window. Keep the existing Coolify project, resource UUID, domains, proxy, storage and networks. Do not create a replacement project or run fixture initialization.

1. In Coolify → existing staging application → Deployments, record the current successful Git SHA, Compose path, runner and tools image digests, optional profiles and environment version in protected records. Disable automatic redeployment for the window. Record the current homepage and /api/ready response, a known upload and a non-sensitive record count.
2. In Persistent Storage record the exact physical volume names for pg, cache, uploads and private. Check their destination paths in the table below. Quiesce writes and take a verified [encrypted backup](../prod-01/coolify-staging.md). Preserve Redis persistence, private credentials and object versions separately. Keep the previous image pair available.
3. Build and push both targets from the same reviewed PROD-01.1 commit using [installation step 2](../START-HERE-STAGING.md). Use a clean external builder. A branch push does not publish the main images. Pin the resulting digests. Old images lack the startup files. If using the optional android profile later, rebuild its target at that revision too.
4. In the existing application's Git settings choose that approved revision and retain Docker Compose with base directory `/` and file `/compose.staging.yaml`. Leave custom start commands empty. Preserve web port 3000 and the existing staging domains. Leave automatic deploy off while checking.
5. In Environment Variables apply the table below. Keep the previous configuration securely for rollback. Save and regenerate the managed Compose preview. Inspect in private without copying secrets into logs.
6. Verify only db, cache, web and worker are selected. Check service commands, entrypoints, private networks and **physical volume names** against step 2. There must be no migrate dependency or inherited production file. Stop before deployment on any mismatch. If an old job remains, use Coolify's stop action on that obsolete job only and remove its old service definition. Never remove storage.
7. For preflight use the [stage and op helpers](../START-HERE-STAGING.md) only with the same project and resource mappings. Prefer a Coolify one-off operator run where names differ. Run `stage config --quiet` and `op node --import tsx scripts/staging-check.ts --config-only`. Require exit 0. Never print fully rendered Compose or the environment.
8. Deploy once through Coolify. Expect db and cache healthy, then a schema-ready message from web and worker. Require both healthy with stable restart counts. Check `stage ps -a` or the Coolify service view. No manual restart-policy update should be needed.
9. Run `op node --import tsx scripts/staging-check.ts --json` and review warnings. Check the URLs below, known upload, merchant routing, record count and worker heartbeat. A second deployment of the same revision should leave history and data intact. Reopen traffic and restore prior auto-deploy settings only after verification.

```bash
curl -fsS -o /dev/null -w '%{http_code}\n' https://staging.zaysine.online/
curl -fsS https://staging.zaysine.online/api/ready
```

Expect HTTP 200 and `{"status":"ready"}`. The disposable commerce smoke creates records. Use it only on an authorized fixture environment.

## Environment changes

|Coolify setting|Action|
|---|---|
|MARKETPLACE_WEB_IMAGE and MARKETPLACE_TOOLS_IMAGE|Required nonsecret runner and tools references. Make available for Compose rendering, including Coolify's build-time setting if needed. No Docker build args required|
|STAGING_DB_PASSWORD|Keep the working staging role's original password exactly. Protected runtime variable required for Compose substitution. Never pass it to docker build or bake it into an image. If the manager requires access while rendering Compose, use prebuilt images only and verify no build args or plaintext logs|
|DATABASE_URL|Remove the duplicate staged connection setting. The entrypoint encodes the password and exports a connection to staging at db:5432/zaysine_staging. A legacy URL is overwritten|
|APP_URL|Remove the old application-level build-time workaround. Fixed to https://staging.zaysine.online in staging along with MOBILE_API_ORIGIN. PLATFORM_ROOT_DOMAIN stays staging.zaysine.online|
|REDIS_URL|Remove the duplicate setting. Fixed to redis://cache:6379 with prefix zaysine-staging|
|COMPOSE_PROFILES|Leave unset. Preserve other approved optional settings. Never enable operator globally|

The staging password is necessarily available to Docker's privileged administrators. Keep access restricted. For ad hoc Node commands via docker exec, use `sh scripts/staging-env.sh node ...` because a new exec session does not inherit PID 1's derived URL.

|Logical volume|Destination|
|---|---|
|pg|/var/lib/postgresql/data|
|cache|/data|
|uploads|/app/uploads on web, worker and operator|
|private|/var/staging-private on operator|

## Rollback and troubleshooting

- For this revision there are no new SQL migrations. On failure keep writes paused, stop failing application processes and restore the previous Git revision, image pair and protected environment together, including prior APP_URL, DATABASE_URL and REDIS_URL. Verify the old migration job has effective restart **no** before starting it. If the manager still rewrites it, keep that rollout stopped and recover with the last known working managed configuration. Verify readiness, history, volumes and content before reopening. Never run down -v, prune volumes, reset passwords or reseed as rollback.
- A password failure on initialized pg means the configured credential may differ from the stored role password. POSTGRES_PASSWORD initializes an empty volume only. Restore the existing credential from protected records. Changing an environment field does not rotate a role.
- A missing startup file means the wrong image or target. Check both digests. A checksum mismatch requires restoring the original migration and preparing a forward repair. Never edit schema_migrations. For lock timeouts inspect pg_stat_activity and blockers and allow the active transaction to finish.
- A degraded readiness result calls for checking worker heartbeat and logs, then database and Redis health. If old containers remain Created, check the selected Git revision and generated dependencies. If optional jobs run, clear profile overrides. If storage names differ, stop and reattach the original volumes before any writes.
- For future incompatible schema changes use a separately verified restore in isolation and reconcile any writes before switching. Never overwrite the live database blindly.
