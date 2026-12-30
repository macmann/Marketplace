#!/usr/bin/env bash
# Disposable runner only. Customer activities are FLAG_SECURE, so use accessibility assertions.
set -euo pipefail
cd "$(dirname "$0")/.."
adb reverse tcp:3030 tcp:3030
for shop in xyz abc; do
  adb install -r "app/build/outputs/apk/$shop/debug/app-$shop-debug.apk"
done
assert_screen() {
  for _ in {1..15}; do
    adb shell uiautomator dump /sdcard/screen.xml >/dev/null || { sleep 1; continue; }
    adb exec-out cat /sdcard/screen.xml >"$RUNNER_TEMP/window.xml"
    if grep -Fq "$1" "$RUNNER_TEMP/window.xml"; then echo "Found $1"; return 0; fi
    sleep 1
  done
  echo "Expected $1 on screen" >&2
  adb logcat -d -s StoreRefresh:W
  # This smoke path only visits public fixture screens before sign in.
  python3 - "$RUNNER_TEMP/window.xml" <<'PYTHON'
import sys, xml.etree.ElementTree as ET
for node in ET.parse(sys.argv[1]).iter("node"):
    label = node.get("text") or node.get("content-desc")
    if label and node.get("password") != "true":
        print(label[:60], node.get("bounds"))
PYTHON
  return 1
}
tap() {
  assert_screen "$1"
  read -r x y < <(python3 - "$RUNNER_TEMP/window.xml" "$1" <<'PY'
import re,sys,xml.etree.ElementTree as ET
for node in ET.parse(sys.argv[1]).iter('node'):
    if sys.argv[2] in [node.get('text'),node.get('content-desc')]:
        l,t,r,b=map(int,re.findall(r'\d+',node.get('bounds')))
        print((l+r)//2,(t+b)//2)
        break
PY
)
  adb shell input tap "$x" "$y"
}
launch() {
  adb shell am start -S -W -n "online.zaysine.shops.$1.debug/online.zaysine.customer.MainActivity"
}
launch abc
assert_screen "ABC Electronics"
assert_screen "အကောင့်"
launch xyz
assert_screen "Our collection is coming soon"
tap "Account"
assert_screen "Sign in"
tap "Settings"
assert_screen "Language"
tap "မြန်မာ"
assert_screen "ဆက်တင်များ"
assert_screen "ဘာသာစကား"
tap "English"
assert_screen "Settings"
tap "Sample stores"
tap "Market · Mango Basket"
assert_screen "Fresh picks"
tap "Back"
tap "Luxe · Avela Maison"
assert_screen "A quiet ritual"
tap "Back"
tap "Close"
assert_screen "Language"
adb reverse --remove tcp:3030
launch xyz
assert_screen "Try again"
adb reverse tcp:3030 tcp:3030
tap "Try again"
assert_screen "Our collection is coming soon"
if [[ "${CHECK_ABC_MARKET:-}" == true ]]; then
  adb reverse tcp:3030 tcp:3031
  launch abc
  assert_screen "ပစ္စည်းရှာရန်"
  # The first product label falls below the fold on the small API 35 device.
  read -r width height < <(adb shell wm size | tail -1 | tr -d "\r" | awk '{split($NF,d,"x"); print d[1],d[2]}')
  adb shell input swipe "$((width / 2))" "$((height * 4 / 5))" "$((width / 2))" "$((height / 5))" 450
  assert_screen "Orbit Phone"
fi
