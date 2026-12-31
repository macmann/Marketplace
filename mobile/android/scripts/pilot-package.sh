#!/usr/bin/env bash
# Run after verify-merchant.sh, the v11 upgrade build and pilot-customers.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$ANDROID_HOME/build-tools/35.0.0:$PATH"
out=merchant/build/artifacts
cp merchant/build/outputs/apk/debug/merchant-debug.apk "$out/ZaySine-Merchant-1.0.1-dev.apk"
cp app/build/outputs/apk/goldenrose/debug/app-goldenrose-debug.apk "$out/Golden-Rose.apk"
cp app/build/outputs/apk/novatech/debug/app-novatech-debug.apk "$out/Nova-Tech.apk"
cd "$out"
check_package() {
  local name="$1" id="$2" version="$3"
  aapt dump badging "$name" | grep -E '^package:|^application-label:|^application-icon-' > current.txt
  grep -F "package: name='$id.debug' versionCode='$version'" current.txt
  apksigner verify --verbose --print-certs "$name" >> current.txt
  cat current.txt >> identity.txt
}
check_package ZaySine-Merchant-1.0.1-dev.apk online.zaysine.merchant 11
test "$(grep 'certificate SHA-256 digest:' identity.txt | head -2 | sort -u | wc -l)" = 1
check_package Golden-Rose.apk online.zaysine.shops.goldenrose 10
check_package Nova-Tech.apk online.zaysine.shops.novatech 10
rm current.txt
sha256sum *.apk *.aab > SHA256SUMS
sha256sum -c SHA256SUMS
