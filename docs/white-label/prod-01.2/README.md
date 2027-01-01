# PROD-01.2 · Recover a failed Coolify staging pull

Use this checklist when the running containers still belong to PROD-01 and the PROD-01.1 deployment stopped at image pull. [New installations](../START-HERE-STAGING.md) have a separate bootstrap procedure.

## Why this fixes the pull

Coolify 4.7.13 explicitly targeted every service in the deployment file. [Compose profiles allow explicit service targeting](https://docs.docker.com/compose/how-tos/profiles/#auto-starting-profiles-and-dependency-resolution). Even a disabled profile can therefore cause a registry request. The primary file now has only db, cache, web and worker. The operator and verifier each have their own standalone project. No placeholder image or fallback registry is needed.

## Upgrade in place

1. **Verify the running revision first.** In Coolify open the existing application, pause auto-deploy and record its project, successful revision, image references, domain assignments and protected environment version. Inspect the running containers rather than assuming pulled images are running. Confirm the old site is healthy. Do not initialize users or seed anything.
2. **Preserve storage.** Record the physical resources below. Quiesce writes and take a verified [encrypted backup](../prod-01/coolify-staging.md), plus protected backups of private credentials, Redis persistence and remote objects. Keep the existing pg, cache, uploads and private volumes. Do not rename the project, detach volumes, prune or run down -v.
3. **Choose the release.** After authorization select the reviewed PROD-01.2 revision in the same Coolify Git resource. Retain base directory / and set Compose location to `/compose.staging.yaml` only. Remove any extra Compose files, custom pull/start service lists and COMPOSE_PROFILES overrides. Keep the existing port 3000 web routing and TLS.
4. **Pin both images.** The [PROD-01.1 publication](https://github.com/macmann/Marketplace/actions/runs/53172786218) contains everything needed for this change. Use these exact image settings in Coolify and in the protected operator environment. Do not reuse the older PROD-01 images, which lack the startup gate.

```dotenv
MARKETPLACE_WEB_IMAGE=ghcr.io/macmann/marketplace-web@sha256:c04e8f70e7839cc4c0938a69e814213a1596bb6b1bcb6743465e7e5beaf41aec
MARKETPLACE_TOOLS_IMAGE=ghcr.io/macmann/marketplace-tools@sha256:0687c67c8a5c124a8b9bed1bc2e834520cbc336a50db3bd85a3b31fc8931eabe
```

5. **Keep the working database password.** Use STAGING_DB_PASSWORD matching the existing staging role. An initialized PostgreSQL volume ignores a new initialization password. Preserve old settings privately for rollback. Remove the separate DATABASE_URL, APP_URL and REDIS_URL overrides from the new deployment. Runtime derives the URL and fixes staging origin and Redis. Preserve existing storage and App Studio settings. No Android image, tools path or signing material belongs in the primary pull. Use prebuilt images and registry read access. Never pass secrets as build arguments or put environment files in the build context.
6. **Preflight the checkout.** Run the commands below from the approved repository root on the Docker host. Use a protected mode 600 environment file outside the repository. Export STAGING_PROJECT as the existing Compose project label. Require four service names, successful pulls and matching effective storage names in Coolify's preview. These pull commands do not start containers.
7. **Deploy through Coolify once.** Use the existing application's Deploy button. Check that the generated command targets exactly `docker compose pull --ignore-buildable db cache web worker` (order may vary). If operator, android or migrate appears, stop and check the selected commit, file and cached service list. Do not manually bring up a second copy from the checkout. For an unmanaged Compose installation only, the equivalent after preflight is `stage up -d --wait --wait-timeout 240 db cache web worker`.
8. **Verify before reopening.** Confirm db and cache healthy, then web and worker logs each show `Database schema ready.` Both run checksum-verified migrations under the same advisory lock before starting. Check existing merchant access, a known upload and saved record counts. Confirm no repeating restarts or obsolete migration job. Recheck resource names, readiness and the operator commands below. Resume traffic only after successful checks.

## Resource discovery and shell helpers

```bash
docker ps --format '{{.Names}} {{.Image}} {{.Label "com.docker.compose.project"}} {{.Label "com.docker.compose.service"}}'
docker network ls
docker volume ls
```

Set WEB_CONTAINER, WORKER_CONTAINER, DB_CONTAINER and CACHE_CONTAINER to those existing container names. Inspect only metadata, without printing secrets.

```bash
export STAGING_PROJECT=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$WEB_CONTAINER")
docker inspect -f '{{.Name}} {{range $n, $v := .NetworkSettings.Networks}}{{$n}} {{end}}{{range .Mounts}}{{.Name}}={{.Destination}} {{end}}' "$WEB_CONTAINER" "$WORKER_CONTAINER" "$DB_CONTAINER" "$CACHE_CONTAINER"
docker volume ls --filter "label=com.docker.compose.project=$STAGING_PROJECT" --filter label=com.docker.compose.volume=private
```

In /secure/staging.env set STAGING_APP_NETWORK to the existing application network used by web and worker, STAGING_SHARED_NETWORK to their private network with db and cache, STAGING_UPLOADS_VOLUME to the physical /app/uploads volume and STAGING_PRIVATE_VOLUME to the existing /var/staging-private volume. Verify names in Coolify storage if labels differ. Compose may omit the unused private volume from the primary render. Keep it even if Coolify marks it unused. The operator requires the existing external volume and fails if it is missing. Do not guess prefixes. A missing existing volume requires investigation. If this installation never provisioned a private volume, only provision an empty one after confirming there are no existing credentials to recover. Never regenerate credentials as an upgrade step.

```bash
stage() {
  docker compose -p "${STAGING_PROJECT:?}" --env-file /secure/staging.env -f compose.staging.yaml "$@"
}
stage_ops() {
  docker compose -p "${STAGING_PROJECT:?}-ops" --env-file /secure/staging.env -f compose.staging.operator.yaml "$@"
}
op() { stage_ops run --rm --no-deps operator "$@"; }

stage config --quiet
stage --profile '*' config --services
stage pull --ignore-buildable db cache web worker
stage_ops --profile operator config --quiet
op node --import tsx scripts/staging-check.ts --config-only
```

After deployment run the following. Operator jobs use external networks and volumes and have no primary service definitions or dependencies. The separate project prevents orphan reconciliation against Coolify's containers. Recheck the mappings if Coolify changes a network. Keep the operator project outside the Coolify deployment resource.

```bash
stage ps -a
op node --import tsx scripts/staging-check.ts --json
curl -fsS -o /dev/null -w '%{http_code}\\n' https://staging.zaysine.online/
curl -fsS https://staging.zaysine.online/api/ready
```

Expect exit 0, HTTP 200 and `{"status":"ready"}`. Review warnings separately. On authorized fictional fixtures only, run `op node --import tsx scripts/staging.ts smoke --authorize-fictional-data`. This writes commerce records. Follow [optional provider checks](../prod-01/smoke-test.md) for private storage and hosted builds.

## Rollback

A pull failure before replacement needs no database rollback. Leave the working deployment running and correct the revision or registry access. After replacement, freeze writes and check logs and migrations. This change adds no SQL. For an application rollback keep the four-service definition and matching PROD-01.1 images if possible. To return to PROD-01 use the saved known-good configuration, image pair and original URL settings together only after confirming the old one-shot restart policy and optional image pull hazards are controlled. Do not blindly retry the failing PROD-01.1 Compose file. Verify history, accounts, uploads and readiness. Restore backups only into an isolated recovery environment if data actually requires repair.

[Android verifier and hosted build setup](verifier.md) · [Validation evidence](validation.md)
