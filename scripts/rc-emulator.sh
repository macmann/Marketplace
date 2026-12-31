#!/usr/bin/env bash
# Installed checks use an offline test origin. Real checkout runs separately in previews.
set -euo pipefail
export PATH="$ANDROID_HOME/build-tools/35.0.0:$PATH"
for shop in goldenrose novatech merchant; do
  pkg="online.zaysine.shops.$shop"
  activity="online.zaysine.customer.MainActivity"
  if [[ "$shop" == merchant ]]; then
    pkg=online.zaysine.merchant
    activity=online.zaysine.merchant.MainActivity
  fi
  folder="$RC_DIRECTORY/artifacts/$shop"
  adb install "$folder/14/$shop-TEST.apk"
  adb shell am start -W -n "$pkg/$activity"
  sleep 2
  adb shell pidof "$pkg"
  if adb shell run-as "$pkg" id; then echo "Debuggable candidate" >&2; exit 1; fi
  apksigner sign --ks "$ANDROID_USER_HOME/debug.keystore" --ks-key-alias androiddebugkey --ks-pass pass:android --out "$RC_DIRECTORY/wrong.apk" "$folder/15/$shop-TEST.apk"
  if adb install -r "$RC_DIRECTORY/wrong.apk" >"$RC_DIRECTORY/denied" 2>&1; then exit 1; fi
  grep -Ei 'INSTALL_FAILED_UPDATE_INCOMPATIBLE|signatures do not match' "$RC_DIRECTORY/denied"
  adb install -r "$folder/15/$shop-TEST.apk"
  adb shell dumpsys package "$pkg" >"$RC_DIRECTORY/package.txt"
  grep 'versionCode=15 ' "$RC_DIRECTORY/package.txt"
done
