#!/usr/bin/env bash
# Keep the fixture identifiers off the real network.
set -euo pipefail
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
test "$(adb shell settings get global airplane_mode_on | tr -d '\r')" = 1
pkg=online.zaysine.shops.riverfashion.preview
for step in 0 3; do
  adb install -r "$RUNNER_TEMP/evidence/riverfashion-$step.apk"
  adb shell am start -S -W -n "$pkg/online.zaysine.customer.MainActivity"
  sleep 4
  adb shell pidof "$pkg"
  if [[ "$step" == 0 ]]; then
    adb shell run-as "$pkg" touch update-marker
  else
    adb shell run-as "$pkg" test -f update-marker
  fi
done
adb install "$RUNNER_TEMP/evidence/merchant-staging.apk"
adb shell monkey -p online.zaysine.merchant.staging -c android.intent.category.LAUNCHER 1
sleep 4
adb shell pidof online.zaysine.merchant.staging
