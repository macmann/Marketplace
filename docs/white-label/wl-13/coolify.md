# Compose deployment

Web is the only public service. Migrate exits after schema and seed. Worker and optional android verifier remain internal. Shared PostgreSQL and Redis attach through the pre-existing external network. Uploads use a persistent volume unless object storage is configured. Both runtime images include pinned FFmpeg and ffprobe. The verifier adds Java 17, Python and unzip with the SDK mounted read-only. Remote Gradle execution keeps the VPS smaller.

See the [build commands and environment checklist](../MASTER-PRODUCTION-SETUP.md). Inspect docker compose --profile android config --quiet before startup. Check migration exit, health and readiness. Verify DNS, owner mail, bucket access and worker metrics independently. Default Compose omits the Android service. An opted-in profile still requires an approved main deployment and credential bindings.

For upgrades stop new builds, drain requests, quiesce writes and take a snapshot. Replace all image references as a set. An older image may not understand new schema. Keep the prior environment and database backup together. Roll back to an isolated verified database when required. Never run two sets of production workers against restored data.

Disposable Docker Compose passed on a private bridge. No Coolify control plane was changed. Nested Docker reported nearly identical memory for every container, so those numbers cannot support a capacity claim. Start with the guide's sizing hypothesis and load test transcodes, concurrent requests, connection pools and backup disk headroom.
