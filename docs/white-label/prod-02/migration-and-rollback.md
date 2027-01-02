# Existing PROD-01.4 staging upgrade

Future operator procedure only. Requires separate authorization and a reviewed protected main commit. Never point staging at the feature branch.

1. Drain build and exchange work, pause deployments, quiesce writes and record the working revision, three image digests, environment versions, mounts and project labels. Use [existing project discovery and stage, stage_ops and op functions](../prod-01.2/README.md#resource-discovery-and-shell-helpers) and the existing [verifier function](../prod-01.2/verifier.md). Stop the independent verifier with `stage_verifier stop android`. Verify encrypted PostgreSQL, Redis, uploads, private volume, R2 object versions and independent pilot key backups using the [staging procedure](../prod-01/coolify-staging.md). Preserve Golden Rose and Nova Tech IDs, packages, certificates, version history and environments. No seed or account initialization.
2. Complete [GitHub configuration](github-integration.md). Publish once from the approved main revision and check out that same revision on the operations host.

```bash
gh workflow run images.yml --repo macmann/Marketplace --ref main -f publish_verifier=true
gh run list --repo macmann/Marketplace --workflow images.yml --branch main --limit 3
gh run watch "${IMAGE_RUN:?}" --repo macmann/Marketplace --exit-status
git fetch origin main
git checkout --detach "${APPROVED_SHA:?}"
test "$(git rev-parse HEAD)" = "$(gh run view "$IMAGE_RUN" --repo macmann/Marketplace --json headSha --jq .headSha)"
```

3. Use all three new GHCR digest references from that run. Update MARKETPLACE_WEB_IMAGE and MARKETPLACE_TOOLS_IMAGE in Coolify and /secure/staging.env, MARKETPLACE_ANDROID_IMAGE in the latter only. Set BUILD_COMMIT to APPROVED_SHA (full 40 characters), BUILD_REF=main, BUILD_CONCURRENCY=1 and FACTORY_ENABLED=true in both runtime configurations. Keep all existing staging hostname, private bucket, shared networks, volumes, dispatch, SDK mount and ANDROID_SIGNERS settings. No additional public route, DNS, daemon or database. Generate the following once on a root-controlled host for a **new vault only**. Restore the original key on replacements. Confirm the verifier uses UID 1000 or adjust host mapping.

```bash
sudo sh -ec 'umask 077; set -C; openssl rand 32 > /secure/factory-v1; chown 1000:1000 /secure/factory-v1; chmod 0400 /secure/factory-v1'
```

4. Escrow that file separately. Add only FACTORY_ROOT_FILE=/secure/factory-v1 to the protected host env file. Replace the verifier function, retaining its original project name.

```bash
stage_verifier() {
  docker compose -p "${STAGING_PROJECT:?}-verifier" --env-file /secure/staging.env \
    -f compose.staging.android.yaml -f compose.staging.factory.yaml --profile android "$@"
}
stage config --quiet
test "$(stage --profile '*' config --services | sort | xargs)" = "cache db web worker"
stage pull --ignore-buildable db cache web worker
stage_ops pull operator
stage_verifier config --quiet
stage_verifier pull android
```

5. Deploy the approved checkout once via the existing Coolify resource with /compose.staging.yaml only. Confirm all four services healthy and migration gate successful. Migration 035_factory.sql adds factory_jobs, factory_events, factory_signers, merchant_releases, factory_grants and indexes and triggers. Check migration ledger and prior merchant counts. Never edit applied migration checksums.

```bash
stage ps
stage exec -T db psql -U staging zaysine_staging -c "select name from schema_migrations order by name desc limit 3"
stage_verifier run --rm --no-deps android node --import tsx scripts/factory-check.ts
stage_verifier up -d --no-deps --wait --wait-timeout 180 android
op node --import tsx scripts/staging-check.ts
```

6. Confirm verifier heartbeat, historical artifact access, private storage and App Studio readiness. [Approve the shared release](merchant-application-distribution.md) before offering Merchant downloads. Keep onboarding closed on failed checks. Check wildcard routing and an authorized isolated canary before reopening.

## Rollback

Stop intake, drain and stop the verifier. Disable FACTORY_ENABLED everywhere and keep the new schema, key, grants, audit trail and storage. Prefer a forward fix with the upgraded images. Older runner code cannot interpret managed unsigned jobs. If reverting binaries, first isolate all pending managed work, restore the recorded matching revision, environment, three digests and standalone verifier definition. Keep dispatch disabled until compatibility is confirmed. Never restore an old database over new orders or downgrade installed APKs. For disaster recovery restore a consistent snapshot in isolation with its matching key and objects, verify pins and reconcile subsequent writes before cutover.
