# Optional hosted Android verification

Keep Android compilation on GitHub Actions. The verifier claims jobs, coordinates the private exchange, validates APK and AAB signatures and manifests, and transfers artifacts to private storage. The normal tools image lacks Python and Android verification tooling. The android target now installs Python, unzip and JDK 17 including jarsigner. It needs a separate image only when this operation is enabled.

1. After approval and merge, a maintainer can dispatch **Publish images** on protected main with publish_verifier enabled. This dispatch builds only the Linux amd64 verifier and publishes a SHA tag and immutable digest. Ordinary push builds continue publishing web and tools only.

```bash
gh workflow run images.yml --repo macmann/Marketplace --ref main -f publish_verifier=true
gh run list --repo macmann/Marketplace --workflow images.yml --event workflow_dispatch --limit 3
```

2. Check the successful job summary and use its MARKETPLACE_ANDROID_IMAGE digest in /secure/staging.env. Pin ANDROID_TOOLS_DIR to an existing absolute, read-only SDK directory with build-tools/35.0.0 including aapt and apksigner, plus verified bundletool 1.18.1 as bundle.jar. Keep SDK and signing credentials out of the image. Verify host architecture and mount permissions.
3. Use the [existing networks](README.md) and [hosted build configuration](../prod-01/staging-builds.md). Configure web, operator and verifier consistently. For Cloudflare R2 use BUILD_STORAGE=s3, BUILD_REGION=auto, BUILD_PATH_STYLE=true, BUILD_ENDPOINT=https://ACCOUNT_ID.r2.cloudflarestorage.com, separate private BUILD_BUCKET, BUILD_ACCESS_KEY and BUILD_SECRET_KEY. Preserve STUDIO_HOSTED=true, BUILD_PROVIDER=github, BUILD_REF=main, approved BUILD_COMMIT, BUILD_GITHUB_TOKEN and ANDROID_SIGNERS. Keep staging preview secrets in protected GitHub environments. Enable these settings only for authorized hosted operations.
4. From the approved checkout with STAGING_PROJECT already set, use the separate project below. Do not append this file to Coolify's primary Compose list.

```bash
stage_verifier() {
  docker compose -p "${STAGING_PROJECT:?}-verifier" --env-file /secure/staging.env -f compose.staging.android.yaml --profile android "$@"
}
stage_verifier config --services
stage_verifier pull android
stage_verifier run --rm --no-deps android sh -ec 'jarsigner -help >/dev/null && "$ANDROID_HOME/build-tools/35.0.0/aapt" version && "$ANDROID_HOME/build-tools/35.0.0/apksigner" version && java -jar "$BUNDLETOOL" version'
stage_verifier up -d --no-deps --wait --wait-timeout 180 android
stage_verifier ps
op node --import tsx scripts/staging-check.ts --json
```

Expect only android in the verifier project. The migration gate runs before polling. Check heartbeat, approved private dispatch, R2 write and authorized retrieval before accepting real builds. To pause after draining jobs use `stage_verifier stop android`. The external networks are retained. The verifier never mounts uploads or the operator credential volume.
