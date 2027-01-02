# Private Android transfer and PROD-01.3 upgrade

## Incident and design

[Run 53293301993](https://github.com/macmann/Marketplace/actions/runs/53293301993) at ea881062066459f4f24e6a34d142f141e44c34c3 failed with PRIVATE_TRANSFER. The supplied controller evidence shows a successful GET, Next's 10 MB body warning, PUT 403 and no transient result. In 16.5.3 proxy request cloning defaults to 10 MiB. The old exchange checked length and SHA-256 after reading the cloned body and mapped every exception to 403. The original signed bytes and live signing material were never retrieved for this investigation.

Only the exact /api/studio/runner pathname skips proxy cloning. The handler applies the shared Host classifier before exchange and requires the configured APP_URL hostname when hosted. It ignores forwarded hosts and store-view overrides. All other paths retain proxy routing. The Server Actions limit is unrelated. No global proxy setting changes.

After GitHub JWT, source, run, actor, app, store, branding, manifest and artwork checks, PUT requires a positive decimal Content-Length up to 120,000,000 bytes. It hashes incoming chunks into one bounded allocation for the PostgreSQL bytea parameter. The final INSERT rechecks eligibility and digest under a build row lock and retains unique-build conflict protection. No file spool, new public URL or direct runner access to R2. The database driver can still allocate protocol buffers. Keep BUILD_CONCURRENCY=1. The transfer ceiling applies to the combined ZIP, independently of downstream archive inspection limits.

### Troubleshooting

Read studio.exchange by build UUID, method and time. Expected and received bytes are application stream counts. A disconnected peer may never receive a response. Malformed HTTP framing can be rejected by the HTTP parser before the handler. Keep raw traffic, JWTs, request bodies, manifests, keys and headers out of logs.

|Status|Safe codes and response|
|---|---|
|404|HOST_INVALID. Check the original Host and canonical controller.|
|401 / 403|AUTH_MISSING, IDENTITY_INVALID, BUILD_INVALID or ASSOCIATION_INVALID. Check OIDC audience, repository, workflow, SHA, attempt 1 and manifest binding.|
|409|ASSOCIATION_INVALID, BUILD_CANCELLED, BUILD_EXPIRED or ARCHIVE_DUPLICATE. Inspect run registration and terminal state. Never overwrite an accepted result.|
|400 / 411 / 413|LENGTH_INVALID, LENGTH_MISSING or ARCHIVE_OVERSIZED. Verify framing and combined ZIP size.|
|422|BODY_TRUNCATED or CHECKSUM_MISMATCH. Compare counts and upstream limits.|
|503|DATABASE_FAILURE or PERSISTENCE_FAILURE. Check database availability, statement latency and capacity.|
|200 / 204|ARTWORK_READ or ARCHIVE_ACCEPTED. Acceptance precedes independent verifier checks.|

Runner diagnostics separate PACKAGE_FAILED, NETWORK_FAILED, HTTP_REJECTED and INTEGRITY_REJECTED. A missing controller log suggests an upstream rejection or connection problem. The verifier reports STORAGE_FAILURE during upload. Check the private backend and readback before retry. Never weaken signature or tenant checks.

## Operator checklist after approval and merge

1. Pause build admission at /admin/operations and drain all jobs. Preserve the existing protected settings and image digests for rollback. Confirm the failed Golden Rose request has no active or successful successor. Keep protected main stable throughout.
2. Resolve the merged revision and verify passing CI and publication for that revision. Use the existing [operator helpers](../prod-01.2/README.md) and [verifier workflow and helper](../prod-01.2/verifier.md) with the same project and resource bindings.

```bash
SHA=$(gh api repos/macmann/Marketplace/commits/main --jq .sha)
printf '%s\n' "$SHA"
gh run list -R macmann/Marketplace --commit "$SHA" --workflow images.yml
stage_verifier stop android
```

3. Update the protected Coolify settings and /secure/staging.env consistently.

|Setting|Required action|
|---|---|
|BUILD_COMMIT|Set the full merged main SHA on web, operator and verifier. Retain BUILD_REF=main. The runner executes from protected main.|
|MARKETPLACE_WEB_IMAGE|Required. Pin the new matching web digest containing both the matcher and handler.|
|MARKETPLACE_TOOLS_IMAGE|Existing PROD-01.3 tools are compatible. No operator or ordinary worker change required.|
|MARKETPLACE_ANDROID_IMAGE|Compatible protocol. Pin the matching new verifier digest for structured worker diagnostics. Existing digest can perform the transfer and verification without those logs.|
|Existing verifier|Recreate even if retaining the digest so it receives BUILD_COMMIT.|
|Other Coolify variables, GitHub environment secrets, signing identities, R2, database schema|No change. No migration, seed, account reset or volume replacement required.|
|Traefik and Cloudflare|No change indicated by this incident. Verify the actual edge plan and buffering rules permit the intended size and timeout. A 100 MB upstream cap would reject some valid controller uploads. Do not disable authentication or expose the origin.|

4. From the approved checkout validate configuration, deploy only compose.staging.yaml once through the existing Coolify resource, then recreate the isolated verifier.

```bash
stage config --quiet
stage config --services | sort
stage_ops --profile operator config --quiet
stage_verifier config --quiet
op node --import tsx scripts/staging-check.ts --config-only
# Expect cache, db, web, worker. Deploy through Coolify here.
stage ps -a
curl -fsS https://staging.zaysine.online/api/ready
stage_verifier pull android
stage_verifier up -d --no-deps --force-recreate --wait --wait-timeout 180 android
stage_verifier ps
op node --import tsx scripts/staging-check.ts --json
test "$(stage exec -T web printenv BUILD_COMMIT)" = "$SHA"
test "$(stage_verifier exec -T android printenv BUILD_COMMIT)" = "$SHA"
test "$(op printenv BUILD_COMMIT)" = "$SHA"
test "$(gh api repos/macmann/Marketplace/commits/main --jq .sha)" = "$SHA"
```

5. Stop on any failed check. Verify original published branding, active signer metadata, package online.zaysine.shops.goldenrose and protected preview environment preview-33ec914a-eb01-4068-bb31-f9d71da2cb55. Resume admission. Open [the failed request in staging App Studio](https://staging.zaysine.online/admin/app-studio#builds/c48f3fb2-bbfe-4926-a594-1c222a784169). Only if still the latest failure with no successor, select Retry once. Record the new UUID, allocated version and new Actions run. Never rerun the old job, manually dispatch, edit counters or change database state. On a lost response inspect history before taking another action.
6. Approve only the matching new workflow run on the pinned main SHA, attempt 1. Require GET 200, PUT 204 with equal counts, VERIFYING, UPLOADING, SUCCEEDED and both private, authorized downloads with expected signer and digests. On failure capture only safe diagnostics. For rollback pause and drain, restore previous image and configuration pins together, recreate the verifier and keep builds paused until the source pin matches protected main again.
