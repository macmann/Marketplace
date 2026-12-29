# Automated validation

## Reproduce locally

Use Node 24, npm ci, Docker PostgreSQL 17 with database wl_test on loopback, Redis, a writable development upload directory, FFmpeg and ffprobe, Chromium and a strong temporary FIXTURE_PASSWORD. Use an isolated workspace. The scripts change test memberships and configuration. Do not run them against shared data.

Set PLATFORM_ROOT_DOMAIN to localhost, APP_URL and MOBILE_API_ORIGIN to http://localhost:3030 and COOKIE_SECURE to false. Enable WHITE_LABEL_ENABLED, CATALOGUE_ENABLED, MOBILE_API_ENABLED, PRODUCT_IMPORTS_ENABLED, IMPORT_SIMULATION and TELEGRAM_INGEST_ENABLED for this fixture only. Generate a temporary 32-byte random key in base64 for IMPORT_SECRET_KEY. Use the existing development builder workflow to supply the Android demo fixtures.

```sh
npm run db:migrate
npm run db:migrate
npm run db:seed
node --import tsx scripts/store-fixtures.ts
node --import tsx scripts/android-demo.ts
node --import tsx scripts/catalogue-check.ts --live
node --import tsx scripts/import-check.ts
npm test
npm run mobile:contracts
npm run typecheck
npm run format:check
npm run build
docker compose config -q
docker compose -f compose.dev.yaml config -q
```

With a local server on port 3030, run `node --import tsx scripts/import-browser.ts`. Leave the separate worker stopped during these two scripts because they advance the actual processing function explicitly. The video fixture accepts IMPORT_SPEECH_FILE pointing to a local WAV. Without it, the script uses a tone. The local speech run used eSpeak NG with voice my and the phrase “ပန်းရောင် အင်္ကျီ သုံးသောင်းခွဲ ကျပ်ပါ”.

Use a second fresh database for the previous mobile tests. Run migrations, seed, store fixtures and npm run mobile:fixtures. Start the standalone build with matching app URL, mobile origin and STORE_TEST_PORT. Run npm run mobile:test and `node --import tsx --test --test-concurrency=1 tests/commerce/{browser,stores,merchants}.test.ts`. A reused onboarding database had extra memberships and an initial standalone launch encountered an occupied port. The isolated rerun on port 3041 passed 10 mobile API and 16 commerce tests with the import gate off. The disabled endpoint returned 404.

## Evidence

- PASSED local unit suite, 53 tests including parser, strict schema and simulated SDK transport. Contract checks cover 20 mobile and commerce operations.
- PASSED migration 021 and repeatability, TypeScript, formatting, production build and both Compose configurations.
- PASSED import and browser scripts, admin sample, invalid response, synthetic audio, private draft, explicit review, publication, Telegram simulator, quota races and recovery. See [measurements](performance.md).
- PASSED WL-08 catalogue script including 12 identical receipts, 25 simultaneous sales and isolation checks.
- PASSED [first hosted emulator run](https://github.com/macmann/Marketplace/actions/runs/52498675240). Assisted publication was rejected before review. The same installed app displayed 32,000 and then 45,000 MMK with sold-out state.
- The initial expanded hosted check exposed a test fixture with WebP bytes labelled as JPEG. The transport fixture now encodes real JPEG bytes before ingestion. See [Android customer](https://github.com/macmann/Marketplace/actions/runs/52538594904) and [Validate](https://github.com/macmann/Marketplace/actions/runs/52538594920) for the application revision.
- NOT RUN live OpenAI, real Telegram messages, third-party social retrieval and invoice comparison. DEFERRED TO UAT real device behavior and native editorial evaluation. DEFERRED TO PRODUCTION SETUP approved HTTPS, storage, signing and provider credentials.
