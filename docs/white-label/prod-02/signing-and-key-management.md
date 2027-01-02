# Preview signing custody

The verifier creates a unique RSA 3072 PKCS12 with a random password per new application. AES-256-GCM protects password and container together with a fresh 96-bit nonce. Authenticated context includes profile, origin, application, store, package and certificate. PostgreSQL holds ciphertext and immutable public metadata. The 32-byte root exists only on the signing host and in independent escrow. GitHub never receives a managed private key. Use separate custody for release, Play upload and legacy preview assets.

[Install](migration-and-rollback.md) the verifier overlay. It mounts the root read-only and uses private tmpfs for temporary key files. No exposed ports. Existing 1 GiB and half-core limits apply. Keep signing host access restricted and disable core dumps. A host compromise can affect every managed preview. Suspend signing, revoke grants and dispatch access, preserve evidence and compare pins with an independent record. Root rotation cannot reverse disclosure of an Android key.

## Recovery rehearsal and rotation

Keep encrypted database snapshots, object versions and corresponding root version inventory. Restore to a disconnected clone with the same logical APP_URL, no dispatch credentials or public ingress. Run factory-check as below and compare the number and public fingerprints against the inventory. Zero identities is valid only on initial setup. Never create replacements for lost keys. Missing signing material blocks compatible updates.

For planned rotation drain builds, snapshot and generate /secure/factory-v2 as in the installation step. Escrow both versions. With v1 mounted run once.

```bash
stage_verifier stop android
stage_verifier run --rm --no-deps android node --import tsx scripts/factory-check.ts
stage_verifier run --rm --no-deps -v /secure/factory-v2:/run/factory-next:ro android node --import tsx scripts/factory-rotate.ts /run/factory-next
# After successful commit set FACTORY_ROOT_FILE=/secure/factory-v2 in /secure/staging.env
stage_verifier run --rm --no-deps android node --import tsx scripts/factory-check.ts
stage_verifier up -d --no-deps --force-recreate --wait android
```

Rotation rewraps records transactionally. On uncertain completion test each candidate read-only with factory-check before resuming. Keep prior roots available for historical snapshots.
