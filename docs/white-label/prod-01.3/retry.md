# Staging upgrade and controlled Golden Rose retry

These are future operator actions requiring approval. No live retry, environment edit or deployment is part of the investigation. Never rerun the original Actions job. GitHub run attempts other than 1 are deliberately denied. Use a new App Studio retry after the checks below.

## Configuration decisions

|Setting or service|Action after approved merge|
|---|---|
|BUILD_COMMIT|Required. Pin the complete current protected main SHA in Coolify and /secure/staging.env for web, operator and verifier. Neither the old dispatch SHA nor the feature branch SHA will work. Keep BUILD_REF=main.|
|MARKETPLACE_WEB_IMAGE|Update to the matching post-merge web digest to install the App Studio retry key and controller guard. The diagnostics themselves run from GitHub source.|
|MARKETPLACE_TOOLS_IMAGE|Existing tools can run the standard worker. Update both Coolify and operator to the matching tools digest for the complete release, especially if submitting requests via operator scripts.|
|MARKETPLACE_ANDROID_IMAGE|The old hosted verifier can consume the same APK/AAB protocol. Publish and pin the new verifier for the full release to enforce the additional private-file archive checks independently on the VPS.|
|Existing verifier container|Recreate it with the updated environment even if retaining a compatible image temporarily. Restart alone keeps the old BUILD_COMMIT. Drain work first.|
|GitHub secrets|No automatic changes. Retain the protected environment and original signer. Correct only a confirmed mismatch using the approved original credentials. Never issue a replacement identity to silence diagnostics.|
|Coolify|Update source pin and image settings, deploy the existing four-service resource. No new services, fields, ports, network, volume, DNS or database changes.|
|R2 and authentication|Keep the working private bucket, access policy, OIDC audience, signing profile, app ID, canonical package and tenant unchanged.|

## Before release

1. In staging administration pause new builds under /admin/operations. Wait for in-flight work to drain. Save private configuration versions and previous image references. Confirm the [original failed run](https://github.com/macmann/Marketplace/actions/runs/53204948858) belongs to the correct app. If a later attempt exists, inspect it first. Never resubmit a successful build.
2. After an approved merge, get the actual revision and publication results. Keep main stable during this procedure.

```bash
SHA=$(gh api repos/macmann/Marketplace/commits/main --jq .sha)
printf '%s\n' "$SHA"
gh run list -R macmann/Marketplace --commit "$SHA" --workflow images.yml
```

3. Require passing checks and published web and tools digests. Follow the [verifier publication workflow](../prod-01.2/verifier.md) on the same SHA for full parity. Verify image revisions. The verifier must have JDK 17 including jarsigner, build-tools 35.0.0 and the approved bundletool jar. Use authenticated registry access and protected runtime settings.
4. In GitHub Settings → Environments inspect the configuration of `preview-33ec914a-eb01-4068-bb31-f9d71da2cb55`. Require protected main and designated review. Check STUDIO_RUNNER_ORIGIN=https://staging.zaysine.online. Keep PREVIEW_STORE as standard Base64 of the original binary, PREVIEW_PASSWORD as the actual single-line password and PREVIEW_ALIAS as goldenrose-preview. Do not copy secret values into chat, terminal history or logs.
5. The signing custodian can inspect the original file offline with the following command and interactive password prompt. Check the PrivateKeyEntry type, alias and RSA-3072 public key. Compare the SHA256 line after removing separators and lowercasing against the [authoritative value](README.md). Never pass a password on the command line.

```bash
keytool -list -v -storetype PKCS12 -keystore /secure/goldenrose-preview.p12 -alias goldenrose-preview
```

6. Confirm exactly one unexpired ACTIVE MERCHANT_PREVIEW entry in ANDROID_SIGNERS for app 33ec914a-eb01-4068-bb31-f9d71da2cb55 and canonical package online.zaysine.shops.goldenrose. The installed package ends in .preview. Require the same approved certificate on the controller and verifier. Stop on any discrepancy. Avoid logging the full registry or keystore listing.

## Apply the approved revision

7. From the approved checkout load [stage, stage_ops and op](../prod-01.2/README.md) and [stage_verifier](../prod-01.2/verifier.md). Retain physical resource mappings. Stop the drained verifier. Update the protected settings in the table. Use the existing Coolify project with only compose.staging.yaml and deploy through Coolify once. Do not attach optional Compose projects or run seed or init.

```bash
stage_verifier stop android
# After setting the new revision and image references
stage config --quiet
stage_ops --profile operator config --quiet
stage_verifier config --quiet
op node --import tsx scripts/staging-check.ts --config-only
# Deploy the primary resource through Coolify, then verify it
stage ps -a
curl -fsS https://staging.zaysine.online/api/ready
stage_verifier pull android
stage_verifier up -d --no-deps --force-recreate --wait --wait-timeout 180 android
stage_verifier ps
op node --import tsx scripts/staging-check.ts --json
```

8. Require healthy web, worker, db and cache, ready response, verifier heartbeat, preflight exit 0 and matching SHA. Check public revision values without dumping environments.

```bash
test "$(stage exec -T web printenv BUILD_COMMIT)" = "$SHA"
test "$(stage_verifier exec -T android printenv BUILD_COMMIT)" = "$SHA"
test "$(op printenv BUILD_COMMIT)" = "$SHA"
test "$(gh api repos/macmann/Marketplace/commits/main --jq .sha)" = "$SHA"
```

## Retry once

9. Confirm Golden Rose's published branding, app identity and payment/store state have not changed. Resume build admission. Open `/admin/app-studio#builds/97cefaf8-e370-468f-ac74-270d48db3581` on staging. Only if it is still the latest failed build with no active successor, select Retry once. Record the new build UUID, allocated version and associated new Actions run. Never edit version counters or status rows.
10. Approve only the matching preview environment, protected workflow, new build UUID and exact SHA. A new run uses attempt 1. On a lost response check build history first. A repeated click by the same administrator resolves the same retry key. If a successor failed, investigate that job before retrying it. Other actors and stale retries cannot allocate another successor from the old failure.
11. Expect RUNNING, VERIFYING, UPLOADING and SUCCEEDED. Require both expected artifact entries, authorized downloads, matching approved signer and R2 integrity. No private binary should appear as a GitHub Actions artifact. If failure recurs collect the stage and [safe code](diagnostics.md). A runner-side code is in the script step. A downstream VERIFY or UPLOAD failure requires verifier or storage investigation instead.
12. For rollback pause submissions and drain. Restore the prior compatible image and configuration set together. Keep builds paused if the restored pin differs from current protected main. Use a reviewed forward fix or revert on main with a matching pin before resuming. Preserve all history and existing accounts, keys and volumes.
