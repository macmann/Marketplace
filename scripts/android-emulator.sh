#!/usr/bin/env bash
# The app protects its window. Assert public content through accessibility.
set -euo pipefail
adb reverse tcp:3030 tcp:3030
launch() {
  local package="online.zaysine.shops.$1.preview"
  adb install -r "$(find "$BUILD_DIRECTORY" -name "$1-preview-$2.apk")"
  adb shell am start -S -W -n "$package/online.zaysine.customer.MainActivity"
  for _ in {1..20}; do
    if adb shell uiautomator dump /sdcard/screen.xml >/dev/null &&
      adb exec-out cat /sdcard/screen.xml >"$RUNNER_TEMP/screen.xml" &&
      grep -Fq "$3" "$RUNNER_TEMP/screen.xml" && ! grep -Fq "$4" "$RUNNER_TEMP/screen.xml"; then
      echo "Verified $package version $2"
      return 0
    fi
    sleep 1
  done
  return 1
}
launch goldenrose 1 "Golden Rose Fashion" "Nova Tech"
adb shell run-as online.zaysine.shops.goldenrose.preview touch upgrade-check
launch novatech 1 "Nova Tech" "Golden Rose Fashion"
launch goldenrose 2 "Golden Rose Fashion" "Nova Tech"
adb shell run-as online.zaysine.shops.goldenrose.preview test -f upgrade-check
