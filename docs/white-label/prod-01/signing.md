# Protected signing

1. Use a protected JDK 17 builder and clean trusted checkout at binding.source. Set ANDROID_HOME and BUNDLETOOL to the SDK and verified bundletool jar. Set STAGING_ORIGIN=https://staging.zaysine.online. Never run unreviewed Gradle code on a key-bearing host. Use a dedicated mode 700 vault per app outside both checkout and inputs, accessible only to the signing identity.
2. Import two independent, backed-up PKCS12 credentials from the staging secret manager as STAGING_DIRECT.p12 and STAGING_UPLOAD.p12. Supply corresponding .pass files with the matching single-line store/key password, all mode 600. Never reuse preview or production keys. For each role run the following in the vault and compare with the separately approved SHA-256 pin.

```bash
set -o pipefail
keytool -exportcert -keystore STAGING_DIRECT.p12 -storepass:file STAGING_DIRECT.pass -alias stage | sha256sum
keytool -exportcert -keystore STAGING_UPLOAD.p12 -storepass:file STAGING_UPLOAD.pass -alias upload | sha256sum
```

3. Write profile.json mode 600. Copy exact app, package and customer store UUID from binding.json. Omit store for Merchant. Replace every placeholder, set an approved short expiry, and raise floor to the highest previously issued code.

```json
{
  "app":"APP_UUID","package":"online.zaysine.merchant.staging",
  "origin":"https://staging.zaysine.online","state":"ACTIVE",
  "expires":"YYYY-MM-DDTHH:MM:SSZ","floor":10,
  "STAGING_DIRECT":{"purpose":"STAGING_DIRECT","alias":"stage","certificate":"DIRECT_LOWERCASE_HEX_SHA256"},
  "STAGING_UPLOAD":{"purpose":"STAGING_UPLOAD","alias":"upload","certificate":"UPLOAD_LOWERCASE_HEX_SHA256"}
}
```

4. From repository root select an unused code exceeding the floor, published version and all history. Run checks and then build.

```bash
python3 scripts/stage-sign.py /secure/inputs /secure/vault 16 --check
python3 scripts/stage-sign.py /secure/inputs /secure/vault 16
```

5. Compare history/16/report.json to the approved package, version, certificates and file hashes. Verify APK with apksigner verify --print-certs, bundle with jarsigner and bundletool. Preserve immutable history and key backups together under access controls. Never regenerate to bypass mismatch. Stop, revoke access and investigate any discrepancy. Install via adb install -r on test phones, then repeat with a higher code to verify upgrades.
6. ANDROID_SIGNERS in protected staging settings is a JSON array of unique public records with app, package, profile, certificate (64 lowercase SHA-256 hex), expires (UTC ISO Z), state ACTIVE. For Merchant staging links use DIRECT_DISTRIBUTION_RELEASE with online.zaysine.merchant.staging and the direct staging pin only. Enable MERCHANT_APP_LINKS=true and check /.well-known/assetlinks.json and adb shell pm get-app-links online.zaysine.merchant.staging. Never publish an upload certificate for links.
7. For a future approved production flow, independently authorize package ownership, vault references, expiry and recovery custodians. Register DIRECT_DISTRIBUTION_RELEASE, PLAY_UPLOAD and the Console PLAY_APP_SIGNING_REFERENCE separately per final app. Keep Play-managed app signing distinct from the upload key. Require reviewed production release enablement and internal-track upgrade verification first. The current signer accepts staging identities only. Nothing here issues a production artifact.
