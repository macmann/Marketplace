#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
adb reverse tcp:3030 tcp:3030
adb shell settings put secure show_ime_with_hard_keyboard 1
for shop in xyz abc; do
  adb install -r "app/build/outputs/apk/$shop/debug/app-$shop-debug.apk"
done
adb install -r merchant/build/artifacts/*.apk
pkg=online.zaysine.merchant.debug
component="$pkg/online.zaysine.merchant.MainActivity"
for id in "$pkg" online.zaysine.shops.xyz.debug online.zaysine.shops.abc.debug; do
  adb shell pm list packages -U "$id" | grep -F "$id"
done
screen() {
  local mode="$1" label="$2"
  for _ in {1..20}; do
    if adb shell uiautomator dump /sdcard/merchant.xml >/dev/null && adb exec-out cat /sdcard/merchant.xml > "$RUNNER_TEMP/merchant.xml"; then
      if coords=$(python3 - "$RUNNER_TEMP/merchant.xml" "$label" <<'PYTHON'
import re,sys,xml.etree.ElementTree as ET
nodes=list(ET.parse(sys.argv[1]).iter("node"))
label=sys.argv[2]
if label.startswith("field-"):
    matches=[n for n in nodes if n.get("class")=="android.widget.EditText"][int(label[-1]):]
else:
    matches=[n for n in nodes if label in (n.get("text") or "")]
if not matches: sys.exit(1)
l,t,r,b=map(int,re.findall(r'\d+', matches[-1].get("bounds")))
print((l+r)//2,(t+b)//2)
PYTHON
      ); then
        if [[ "$mode" == tap ]]; then adb shell input tap $coords; fi
        return 0
      fi
    fi
    sleep 1
  done
  echo "Timed out waiting for $label" >&2
  return 1
}
trap 'adb shell rm -f /sdcard/merchant.xml; rm -f "$RUNNER_TEMP/merchant.xml"' EXIT
adb shell am start -W -n "$component"
screen tap field-0
adb shell input text xyz@wl.invalid
screen tap field-1
adb shell input text "$FIXTURE_PASSWORD"
adb shell input keyevent KEYCODE_BACK
screen tap "Sign in"
screen tap "Add product"
screen tap field-0
adb shell input text PilotDraft
screen wait PilotDraft
adb install -r merchant/build/outputs/apk/debug/merchant-debug.apk
adb shell dumpsys package "$pkg" | grep 'versionCode=11 '
adb shell am start -W -n "$component"
screen tap "Add product"
screen wait PilotDraft
adb shell am start -W -n "$component" -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT https://www.tiktok.com/fictional
screen wait "AI product import"
screen wait "tiktok.com"
