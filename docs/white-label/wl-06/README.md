# WL-06 · Development Android builder

[Architecture and manifest](architecture.md) · [Operator API and WL-07](api.md) · [Providers and signing](build-providers.md) · [Evidence and limitations](validation.md) · [Production inventory](../production-setup.md)

The builder produces test-signed Android customer applications from disposable WL-03 publications. It runs only with a loopback database named wl_test, localhost tenant routing and non-production Node. Existing mobile API preview denial and Android release prohibition remain in effect. Never use these APKs or AABs for real customers.

## Reproduce locally

Start with Node 24, JDK 17, Python 3, PostgreSQL 17 with an empty wl_test database, and the [WL-04 Android prerequisites](../wl-04/build.md). Use a clean checkout and keep the same engine commit and development key across the update. The [workflow](../../../.github/workflows/android-white-label-build.yml) provisions a runner without an IDE. From the repository root, adjust the PostgreSQL port and credentials if necessary.

```bash
export DATABASE_URL=postgres://postgres@127.0.0.1:5432/wl_test
export WHITE_LABEL_ENABLED=true PLATFORM_ROOT_DOMAIN=localhost MOBILE_API_ENABLED=true
export APP_URL=http://localhost:3030 MOBILE_API_ORIGIN=http://localhost:3030 PORT=3030
export FIXTURE_PASSWORD="$(openssl rand -hex 18)"
export BUILD_COMMIT="$(git rev-parse HEAD)" BUILD_DIRECTORY="$(mktemp -d)"
export ANDROID_USER_HOME="$(mktemp -d)" BUNDLETOOL="$BUILD_DIRECTORY/bundle.jar"
keytool -genkeypair -keystore "$ANDROID_USER_HOME/debug.keystore" -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 30 -dname "CN=Android Debug,O=Android,C=US"
curl -fsSL https://github.com/google/bundletool/releases/download/1.18.1/bundletool-all-1.18.1.jar -o "$BUNDLETOOL"
echo "675786493983787ffa11550bdb7c0715679a44e1643f3ff980a529e9c822595c  $BUNDLETOOL" | sha256sum -c -
npm ci
npm run db:migrate
npm run db:seed
node --import tsx scripts/store-fixtures.ts
node --import tsx scripts/android-demo.ts
node --import tsx scripts/android-worker.ts --once
node --import tsx scripts/android-worker.ts --once
node --import tsx scripts/android-demo.ts --update
node --import tsx scripts/android-worker.ts --once
node --import tsx scripts/android-acceptance.ts
node --import tsx scripts/android-worker.ts --dry-run
node --import tsx scripts/android-screens.ts
```

The generated demo uses the fixture administrator as the owner. It changes fixture stores and publishes revisions, including an icon replacement for Golden Rose. Acceptance switches the runtime template to Catalog and back and cancels one pending request. Use a fresh database for the numbered emulator scenario. To exercise the operator API in a separate terminal, run npm run dev with the same environment, then run scripts/android-http-test.ts with node --import tsx. The test creates temporary local sessions and removes them afterward.

The worker processes one request at a time. Omit --once for polling and run multiple processes up to BUILD_CONCURRENCY (default two). Use adb reverse tcp:3030 tcp:3030 for a disposable device. The client uses the canonical application record in the local database and a separate .preview installation ID. No production service is needed.
