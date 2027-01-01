# Repeatable smoke checks

Use [installation helpers](../START-HERE-STAGING.md) after initialization.

```bash
op node --import tsx scripts/staging.ts smoke --authorize-fictional-data
```

Expect health and readiness, both tenant GETs and Merchant native login over HTTPS. Credentials including the administrator are checked through the password service and database role. Commerce uses the real service layer, without driving a browser. Verify PASS for media upload, product publication, search, cart, quote and order, merchant receipt, dispatch, delivery and cash completion, POS, two-unit decrement and report attribution. Fail closed on nonzero. The temporary product is unpublished during cleanup. Audit records, financial entries and fixture accounts remain. Reset only by replacing an isolated disposable project after archiving evidence.

## Optional probes

Use only approved test resources. Inject named environment values through the protected job runner. Never pass literal secrets as command arguments. Keep regular notifications and imports disabled. Run only the individually authorized command.

- For media set S3_BUCKET, S3_ENDPOINT, S3_REGION, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY for an isolated bucket. Append --storage to both init and smoke for explicit write consent. Confirm retrieval and expiry separately.
- For [hosted builds](staging-builds.md) set STAGING_SHOP=goldenrose or novatech and STAGING_REQUEST_ID to a new UUID. Reuse this UUID on connection loss. Allow 30 minutes for polling. Require verified private artifacts then run the download check. It requires operator access and buyer denial.
- For Telegram use a private tester chat with the dedicated bot, numeric chat ID and matching username without @. Never target a merchant.
- For AI approve one fictional extraction and provider cost before supplying an isolated test key.

```bash
stage_ops run --rm --no-deps -e STAGING_SHOP -e STAGING_REQUEST_ID operator node --import tsx scripts/staging-providers.ts --dispatch-private-preview
op node --import tsx scripts/staging.ts smoke --authorize-fictional-data --artifacts
stage_ops run --rm --no-deps -e STAGING_BOT_TOKEN -e STAGING_TEST_CHAT -e STAGING_TEST_USERNAME operator node --import tsx scripts/staging-providers.ts --send-test-telegram
stage_ops run --rm --no-deps -e STAGING_OPENAI_KEY operator node --import tsx scripts/staging-providers.ts --authorize-one-test-extraction
```

An explicit SKIP or pending status provides no external validation. Retain sanitized job IDs, hashes, timestamps and conclusions. Remove secrets from the runner after use.
