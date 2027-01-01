# PROD-01.1 · Managed staging startup

[Existing installation checklist and rollback](upgrade.md) · [Test evidence](validation.md) · [New installation](../START-HERE-STAGING.md)

## Why the migration kept restarting

The reported Coolify 4.7.13 installation used Docker 29.10.1 and Traefik 3.7. In PROD-01, migrate inherited `restart: "no"` via cross-file extends. The generated Compose instead applied unless-stopped to all seven services. Even exit 0 restarted the job. The dependent web and worker could stay Created awaiting service_completed_successfully. The reported restart-policy workaround and subsequent readiness are consistent with this mechanism.

The official v4.7.13 [application parser](https://github.com/coollabsio/coolify/blob/v4.7.13/bootstrap/helpers/parsers.php#L1763) reads restart on each service, defaulting to [RESTART_MODE](https://github.com/coollabsio/coolify/blob/v4.7.13/bootstrap/helpers/constants.php#L62), which is unless-stopped. It [writes the resolved value onto the service](https://github.com/coollabsio/coolify/blob/v4.7.13/bootstrap/helpers/parsers.php#L2553-L2557). That local declaration overrides an inherited value when [Compose resolves extends](https://docs.docker.com/reference/compose-file/services/#extends). The [separate service parser](https://github.com/coollabsio/coolify/blob/v4.7.13/bootstrap/helpers/parsers.php#L3819-L3823) supports excluding jobs from status. Exclusion alone cannot guarantee successful termination. An explicit local no should help with that parser version, but the reported blanket rewrite still warrants a design independent of one-shot restart handling. No live generated configuration was retrieved.

## Decision and service lifecycle

Staging is standalone. This also removes the production file's required APP_URL and shared-service substitutions, which [Compose expands per file before merging](https://docs.docker.com/reference/compose-file/interpolation/). Production compose.yaml, Docker defaults, routing, authentication, identities, volume keys and SQL files are unchanged.

|Service|Policy and role|
|---|---|
|db and cache|unless-stopped, private service network, health probes and persistent pg and cache volumes|
|migrate|Removed from staging only. No completion dependency or dummy waiting process|
|web|unless-stopped. Run the bundled staging migration, then exec the standalone server. Health checks require /api/ready|
|worker|unless-stopped. Run configuration preflight and migration, then exec the worker. Database heartbeat probe|
|operator|Explicit no, operator profile only. Invoke through run --rm --no-deps. Never use up for this profile|
|android|unless-stopped only under the android profile. Run migration before verifier. Leave off during ordinary deployment|

All application processes wait for healthy db and cache on Compose startup. The same scripts/migrate.ts runs in tools and in the web bundle. Each start checks the migration directory in a transaction under PostgreSQL advisory lock 742901. Concurrent callers serialize. Applied checksums must match, pending SQL and its history commit together, and subsequent starts skip committed work. A SQL failure rolls back before the application can start. Only the final schema-ready line follows COMMIT. No automatic seeding.

A failed process exits nonzero and Docker may retry under unless-stopped. Investigate sustained failures promptly. A successful migration hands off to the real long-running process. The existing 10-second database statement timeout can cause retries during extended contention. There is no global traffic drain for old instances, so use a maintenance window for incompatible changes. The web image now ships the migration bundle and SQL, dormant under the production command.
