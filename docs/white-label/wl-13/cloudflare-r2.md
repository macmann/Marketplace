# Private storage and migration

Use the [R2 S3 compatibility table](https://developers.cloudflare.com/r2/api/s3/api/) for supported operations. Configure the account endpoint, region auto and independent private credentials. An SDK success does not prove anonymous access is impossible. Test anonymous denial separately. Do not assign a public development URL.

Media includes listing WebP renditions and sources plus commercial derivatives and MP4. Existing upload handlers enforce file formats, pixels and limits. New object writes carry SHA-256 metadata verified on read when present. Legacy files remain readable. Build artifacts use per-build object keys, conditional creation and read-back integrity. Downloads reauthorize administrator, active app, store and expiry. Verification JSON is generated on demand. Authorized branding originals, order evidence, receipts, short-lived runner archive and audit records stay in PostgreSQL behind domain authorization. The private evidence ACL must never be replaced with public object URLs.

With writes quiesced, a protected shell, UPLOAD_DIR pointing at the source and S3 settings targeting an empty private bucket, run the following. Choose a new manifest path outside public directories.

```sh
node --import tsx scripts/media-transfer.ts plan /secure/media.json
node --import tsx scripts/media-transfer.ts copy /secure/media.json
node --import tsx scripts/media-transfer.ts verify /secure/media.json
```

Planning reads supported regular files only and creates a mode 0600 manifest exclusively. Copy resumes by checking remote hashes. Only missing keys are created. A mismatch or permission error stops migration. Correct the destination, rerun copy then verify, switch the environment and test protected reads. Rollback restores the old environment and volume. Reconcile intervening writes before rollback. No automatic source deletion. Keep a separate encrypted object copy. The manifest contains references, not payloads.

For orphan review compare bucket inventory against retained android_artifacts.object_key and active shop_media IDs. Include in-flight uploads and retained backups. Run node --import tsx scripts/android-worker.ts --dry-run before retention cleanup. Reconcile failed deletes before any manual remediation.
