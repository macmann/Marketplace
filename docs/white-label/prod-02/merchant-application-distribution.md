# Universal Merchant release

One staging-connected Merchant APK serves every participating shop. Session membership determines store access and switching. Publishing a new shop does not compile another Merchant APK. Keep the staging, development and future production channels isolated.

## Once per approved platform version

A release custodian must verify and authorize binary provenance because the shared client handles privileged business operations. Use [the existing isolated signer](../prod-01/signing.md) and a fresh export after [installation](migration-and-rollback.md).

```bash
op node --import tsx scripts/stage-export.ts merchant /var/staging-private/merchant-"${CODE:?}"
```

Transfer just that export to /secure/inputs on the isolated signing host. Check the binding, origin, approved checkout and next monotonic version. Keep the existing separate direct and upload keys in /secure/vault.

```bash
python3 scripts/stage-sign.py /secure/inputs /secure/vault "$CODE" --check
python3 scripts/stage-sign.py /secure/inputs /secure/vault "$CODE"
```

Retain AAB metadata and signed bundle in the offline release history. The distribution registry serves only APKs. Obtain the expected SHA-256 and direct signer SHA-256 independently from the approved report and certificate inventory as lowercase hex. Copy the approved APK to /secure/merchant.apk on the verifier host with read access for its UID. Set MINIMUM to the approved version floor. Use the independent verifier helper.

```bash
stage_verifier run --rm --no-deps -v /secure/merchant.apk:/run/merchant.apk:ro \
  -e MERCHANT_APPROVED_SHA256="${APPROVED_DIGEST:?}" -e MERCHANT_APPROVED_CERT="${DIRECT_PIN:?}" \
  android node --import tsx scripts/merchant-release.ts approve /run/merchant.apk "${MINIMUM:?}"
stage exec -T db psql -U staging zaysine_staging -c 'select id,version,minimum,status,digest from merchant_releases order by version desc'
```

The importer checks signature, digest, non-debuggable package online.zaysine.merchant.staging, version, application UUID and origin strings in DEX, certificate continuity and object readback. DEX strings are a consistency check. Independent release review and an authorized connected smoke test remain essential. Keep the mobile backend minimum build policy aligned separately. The registry floor limits approval.

## Retirement

```bash
stage_verifier run --rm --no-deps android node --import tsx scripts/merchant-release.ts retire "${RELEASE_UUID:?}"
```

Previous and retired releases cannot be redeemed. Retiring the only current binary leaves handovers partially ready. Fix forward with the last known good source, higher version and same signing key, then regenerate links. Never distribute fixture binaries to real users.
