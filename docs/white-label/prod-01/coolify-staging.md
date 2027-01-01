# Staging operations

Use [installation steps and shell helpers](../START-HERE-STAGING.md). Use the standalone compose.staging.yaml and [in-place upgrade steps](../prod-01.1/upgrade.md) for existing installations. Use a clean staging environment without inherited production variables. Confirm image digests, pull authorization, volume prefixes and project name. Only web joins the ingress proxy. DB and Redis share the internal network with clients and have no published ports. Persist pg, cache, uploads and private volumes separately. Grant the node user ownership of uploads and private, with mode 700 for private. Keep private off the web and worker.

## HTTPS

Use approved staging DNS records for staging and *.staging. Issue both SANs via DNS-01 with a zone-scoped token held by the proxy. Use DNS-only unless edge TLS also covers nested subdomains and enforces strict origin verification. Attach Coolify Traefik routers for the exact apex and a single valid tenant label under staging, terminating TLS and forwarding original Host to web:3000. Redirect HTTP to HTTPS. Replace untrusted forwarded headers at ingress. Trust only the proxy network. Block direct origin access. Bypass caching for auth, API, tenant pages, artifacts and well-known responses. Allow operator egress back to both hosts and gate tester access without redirecting native API calls.

Check `curl -fsS https://staging.zaysine.online/api/ready` and HTTPS GETs to goldenrose and novatech subdomains. Expect 200 with valid SNI, correct tenant branding and no production redirects. Reject unknown tenants. The optional GitHub exchange needs reachable authenticated runner endpoints.

## Backup and rollback

Schedule encrypted snapshots daily from a protected Linux host with Docker, GnuPG, flock and a random protected file BACKUP_KEY_FILE mode 600 stored separately. Pause ingress and stop writers. Set PG_CONTAINER from `stage ps -q db`, PGUSER=staging, PGDATABASE=zaysine_staging, BACKUP_DIR to a protected absolute directory and UPLOAD_DIR to the mounted uploads data directory. Export these names. Keep object versions, private credentials and signing vault backups separately with restricted access.

```bash
bash scripts/snapshot.sh dry-run
archive=$(bash scripts/snapshot.sh backup)
bash scripts/snapshot.sh verify "$archive"
docker run -d --name staging-restore --network none --label zaysine.restore=isolated -e POSTGRES_USER=staging -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-bookworm
until docker exec staging-restore pg_isready -U staging; do sleep 2; done
PG_CONTAINER=staging-restore bash scripts/snapshot.sh restore "$archive"
```

Expect a new verified restore database and matching media checksums. Copy encrypted backups off-host and test retrieval. Local retention defaults to 14 days. The object manifest cannot restore remote objects by itself. On failure freeze writes and retain evidence. Roll back both images and config together if schema compatible. Otherwise restore to a fresh isolated stack, check ownership, orders, stock, evidence, assets and worker heartbeat, rerun smoke and only then switch staging routing. Never volume-reset a populated project. A partial initial provision needs a fresh empty project or a pre-init snapshot including the private volume.
