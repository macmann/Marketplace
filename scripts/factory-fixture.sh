#!/usr/bin/env bash
set -euo pipefail
export FACTORY_ENABLED=true
mkdir -p "$RUNNER_TEMP/evidence"
node --import tsx scripts/factory-fixture.ts
id=$(cat "$RUNNER_TEMP/merchant-id")
(cd mobile/android && ./gradlew --no-daemon :merchant:assembleRelease -PmerchantCode=15 -PmerchantUuid="$id" -PmerchantOrigin="$APP_URL" -PrcOrigin="$APP_URL")
apk="$RUNNER_TEMP/evidence/merchant-staging.apk"
key="$RUNNER_TEMP/disposable.p12"
openssl rand -hex 30 > "$RUNNER_TEMP/pass"
keytool -genkeypair -storetype PKCS12 -keystore "$key" -storepass:file "$RUNNER_TEMP/pass" -alias fixture -keyalg RSA -keysize 3072 -dname CN=Disposable -validity 30
"$ANDROID_HOME/build-tools/35.0.0/apksigner" sign --ks "$key" --ks-pass file:"$RUNNER_TEMP/pass" --out "$apk" mobile/android/merchant/build/outputs/apk/release/merchant-release-unsigned.apk
export MERCHANT_APPROVED_SHA256=$(sha256sum "$apk"|cut -d' ' -f1)
export MERCHANT_APPROVED_CERT=$(keytool -exportcert -alias fixture -keystore "$key" -storepass:file "$RUNNER_TEMP/pass"|sha256sum|cut -d' ' -f1)
node --import tsx scripts/merchant-release.ts approve "$apk" 1
