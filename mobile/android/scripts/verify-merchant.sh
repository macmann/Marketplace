#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$ANDROID_HOME/build-tools/35.0.0:$PATH"
mkdir -p merchant/build/artifacts
cd merchant/build/artifacts
base=ZaySine-Merchant-1.0.0-dev
cp ../outputs/apk/debug/merchant-debug.apk "$base.apk"
cp ../outputs/bundle/debug/merchant-debug.aab "$base.aab"
aapt dump badging "$base.apk" > identity.txt
grep -F "package: name='online.zaysine.merchant.debug' versionCode='10' versionName='1.0.0-dev'" identity.txt
grep -F "application-label:'ZaySine Merchant'" identity.txt
apksigner verify --verbose --print-certs "$base.apk" >> identity.txt
if ! unzip -Z1 "$base.aab" | grep -Fx "META-INF/MANIFEST.MF" >/dev/null; then
  jarsigner -keystore "${MERCHANT_DEBUG_KEYSTORE:-${ANDROID_USER_HOME:-$HOME/.android}/debug.keystore}" -storepass android -keypass android "$base.aab" androiddebugkey
fi
jarsigner -verify "$base.aab" >> identity.txt
grep -F 'jar verified.' identity.txt
keytool -printcert -jarfile "$base.aab" >> identity.txt
apk=$(awk '/certificate SHA-256 digest:/ {print $NF;exit}' identity.txt)
bundle=$(awk '/SHA256: /{print tolower($NF);exit}' identity.txt | tr -d :)
test "${#apk}" = 64
test "$apk" = "$bundle"
sha256sum "$base.apk" "$base.aab" > SHA256SUMS
sha256sum -c SHA256SUMS
