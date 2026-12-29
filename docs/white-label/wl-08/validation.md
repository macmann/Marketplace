# Reproducing validation

Use isolated development PostgreSQL 17 databases, localhost Redis, Node dependencies from npm ci, a writable UPLOAD_DIR, Chromium, FFmpeg and ffprobe. Use the existing fixture password mechanism. Never point development scripts at merchant data. Set APP_URL and MOBILE_API_ORIGIN to http://localhost:3030, PLATFORM_ROOT_DOMAIN to localhost, COOKIE_SECURE to false and WHITE_LABEL_ENABLED, MOBILE_API_ENABLED and CATALOGUE_ENABLED to true. Use STORE_TEST_PORT and PORT 3030. The development builder workflow documents the remaining Android fixture and signing setup.

```sh
npm run db:migrate
npm run db:seed
npm run db:migrate
node --import tsx scripts/store-fixtures.ts
node --import tsx scripts/android-demo.ts
node --import tsx scripts/catalogue-check.ts
```

With the application serving the same database, run the following in sequence. The browser script expects an empty Mya Beauty catalogue for its first capture. The gallery script adds extra development stock for rendering. Regenerate on a fresh fixture database.

```sh
node --import tsx scripts/catalogue-browser.ts
node --import tsx scripts/catalogue-browser.ts recovery
node --import tsx scripts/catalogue-gallery.ts
node --import tsx scripts/catalogue-http.ts
node --import tsx scripts/catalogue-cleanup.ts
```

Restart a separate instance with CATALOGUE_ENABLED=false and point APP_URL to it for `node --import tsx scripts/catalogue-http.ts --disabled`. Use a separate database for [scale checks](performance.md) and the existing CI environment for the destructive integration fixtures.

| Check | Result |
|---|---|
| [Validate](https://github.com/macmann/Marketplace/actions/runs/52488169200) | PASSED 50 unit, 40 integration, 26 Playwright. Both new migrations applied and repeat migration passed. Includes accounts, listings, giveaway regression paths, media, release, TypeScript, formatting and production build |
| Contract and mobile suite | PASSED 18 operations and 10 tests via npm run mobile:test |
| Store browser and services | PASSED 15 of 16 on first combined run. Duplicate homepage heading fixed. All four browser tests passed on rerun. Five additional flag and onboarding checks passed against standalone servers |
| Catalogue service | PASSED stale revision, wrong role, foreign draft, media, variant, bulk and collection denial, lifecycle, eligibility, receipt replay, sale race, hold expiry and movements |
| Chromium and API | PASSED creation, editing screen, recovery, storefront, video playback, range response, metadata, enabled and disabled routes |
| Release checks | PASSED npm run build, npm run typecheck, npm run format:check, docker compose config -q and docker compose -f compose.dev.yaml config -q |
| [Android customer](https://github.com/macmann/Marketplace/actions/runs/52488169196) | PASSED compilation, debug packaging, tests and lint. Inspected reports had 30 tests and eight lint warnings per flavor, zero failures or lint errors |
| Compose with live data | PASSED dedicated local ScreenTest.liveCatalogue run with rendering environment configured |
| Physical phone and Burmese editorial signoff | DEFERRED TO UAT |
| Private HTTPS artwork, stable signing and R2 | DEFERRED TO PRODUCTION SETUP |

The audit threshold passed with three moderate dependency findings. Existing lint and infrastructure warnings remain. See [status](status.md) for the installed application result and scenario coverage.
