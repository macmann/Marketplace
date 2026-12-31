#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
adb reverse tcp:3030 tcp:3030
adb shell wm size 1080x2340
adb shell wm density 360
adb shell settings put secure show_ime_with_hard_keyboard 1
for shop in goldenrose novatech; do
  adb install -r "app/build/outputs/apk/$shop/debug/app-$shop-debug.apk"
done
adb install -r merchant/build/artifacts/ZaySine-Merchant-1.0.0-dev.apk
adb install -r sender/build/outputs/apk/debug/sender-debug.apk
pkg=online.zaysine.merchant.debug
component="$pkg/online.zaysine.merchant.MainActivity"
for id in "$pkg" online.zaysine.shops.goldenrose.debug online.zaysine.shops.novatech.debug; do
  adb shell pm list packages -U "$id" | grep -F "$id"
done
screen() {
  local mode="$1" label="$2"
  for _ in {1..20}; do
    if adb shell uiautomator dump /sdcard/merchant.xml >/dev/null && adb exec-out cat /sdcard/merchant.xml > "$RUNNER_TEMP/merchant.xml"; then
      if coords=$(python3 - "$RUNNER_TEMP/merchant.xml" "$label" "$mode" <<'PYTHON'
import re,sys,xml.etree.ElementTree as ET
nodes=list(ET.parse(sys.argv[1]).iter("node"))
label=sys.argv[2]
if label=="Sign in" and sys.argv[3]=="tap":
    # The heading has the same text. Require the enabled button or its clickable parent.
    matches=[n for n in nodes if n.get("clickable")=="true" and n.get("enabled")=="true"
             and any(child.get("text")==label for child in n.iter("node"))]
    if not matches:
        matches=sorted([n for n in nodes if n.get("text")==label and n.get("enabled")=="true"],
                       key=lambda n:int(re.findall(r'\d+',n.get("bounds"))[1]))
        if len(matches)<2: sys.exit(1)
elif label=="Sign out":
    matches=[n for n in nodes if n.get("text")==label]
elif label.startswith("field-"):
    matches=[n for n in nodes if n.get("class")=="android.widget.EditText"][int(label[-1]):int(label[-1])+1]
else:
    matches=[n for n in nodes if label in (n.get("text") or "")]
if not matches: sys.exit(1)
l,t,r,b=map(int,re.findall(r'\d+', matches[-1].get("bounds")))
print((l+r)//2,(t+b)//2)
PYTHON
      ); then
        if [[ "$mode" == tap ]]; then
          echo "Tapping $label at $coords"
          adb shell input tap $coords
        fi
        echo "Verified $label"
        return 0
      fi
    fi
    if [[ "$label" == "Cancel & clear" || "$label" == "Sign out" ]]; then adb shell input swipe 350 1150 350 450 250; fi
    sleep 1
  done
  echo "Timed out waiting for $label" >&2
  python3 - "$RUNNER_TEMP/merchant.xml" <<'PYTHON'
import sys,xml.etree.ElementTree as ET
nodes=list(ET.parse(sys.argv[1]).iter("node"))
for n in nodes:
    if n.get("text")=="Sign in" or n.get("class")=="android.widget.EditText":
        print("Form control",n.get("class"),n.get("bounds"),n.get("enabled"),n.get("focused"))
for label in ["Sign in","Choose your store","Connection interrupted","Check email","No active stores","Check your entries","AI product import","Offline","Store unavailable","Session interrupted","Could not continue","Limit reached","Cancel incoming share","Today","Product editor","Draft restored","Cover","Check submission"]:
    if any((n.get("text") or "").startswith(label) for n in nodes):
        print("Visible status",label)
PYTHON
  grep '"event":"mobile.request"' "$RUNNER_TEMP/merchant.log" | tail -10 | jq -c '{operation,status}' || true
  adb shell dumpsys activity activities | grep 'mResumedActivity' | cut -c1-160 || true
  return 1
}
trap 'adb shell rm -f /sdcard/merchant.xml; rm -f "$RUNNER_TEMP/merchant.xml"' EXIT
for shop in goldenrose novatech; do
  adb shell am start -S -W -n "online.zaysine.shops.$shop.debug/online.zaysine.customer.MainActivity"
  if [[ "$shop" == goldenrose ]]; then screen wait "Golden Rose Fashion"; else screen wait "Nova Tech"; fi
  python3 ../../scripts/android-account.py login
  adb shell run-as "online.zaysine.shops.$shop.debug" touch "$shop-marker"
done
adb shell run-as online.zaysine.shops.novatech.debug test ! -f goldenrose-marker
sender() {
  echo "Sending fixture $1"
  adb shell am start -W -n online.zaysine.sender.debug/online.zaysine.sender.Share --es sample "$1"
}
sender single
screen tap field-0
sleep 1
adb shell input text operator@wl.invalid
if adb shell dumpsys input_method | grep "mInputShown=true" >/dev/null; then adb shell input keyevent KEYCODE_BACK; fi
screen tap field-1
sleep 1
adb shell input text "$FIXTURE_PASSWORD"
if adb shell dumpsys input_method | grep "mInputShown=true" >/dev/null; then adb shell input keyevent KEYCODE_BACK; fi
sleep 1
screen tap "Sign in"
sleep 3
if ! tail -5 "$RUNNER_TEMP/merchant.log" | grep '"operation":"stores"' >/dev/null; then
  # The keyboard can consume a tap while collapsing. Retry only on an unchanged login form.
  adb shell uiautomator dump /sdcard/merchant.xml >/dev/null
  if adb exec-out cat /sdcard/merchant.xml | grep 'text="Sign in"' >/dev/null; then
    adb shell input swipe 500 1400 500 600 300
    screen tap "Sign in"
  fi
fi
screen tap goldenrose.localhost
screen wait "Cover"
screen wait "Korea Design"
screen tap "Cancel & clear"
screen tap "Add product"
screen tap field-0
sleep 1
adb shell input text PilotDraft
screen wait PilotDraft
adb install -r merchant/build/outputs/apk/debug/merchant-debug.apk
adb shell dumpsys package "$pkg" | grep 'versionCode=11 '
adb shell am start -W -n "$component"
screen tap goldenrose.localhost
screen tap "Add product"
screen wait PilotDraft
for mode in album document video; do
  sender "$mode"
  screen tap goldenrose.localhost
  screen wait "Cover"
  if [[ "$mode" == album ]]; then screen wait "↑"; fi
  screen tap "Cancel & clear"
done
for mode in invalid large denied; do
  sender "$mode"
  screen wait "reattach"
done
adb shell am start -W -n "$component" -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT https://www.tiktok.com/fictional
screen tap goldenrose.localhost
screen wait "AI product import"
screen wait "tiktok.com"
screen tap "Cancel & clear"
adb shell am start -S -W -n online.zaysine.shops.novatech.debug/online.zaysine.customer.MainActivity
python3 ../../scripts/android-account.py restore
screen tap "Sign out"
screen tap "Confirm"
screen wait "Sign in"
adb shell am start -S -W -n online.zaysine.shops.goldenrose.debug/online.zaysine.customer.MainActivity
python3 ../../scripts/android-account.py restore
adb shell am start -W -n "$component"
screen wait "Golden Rose Fashion"
screen wait "Add product"
echo "Verified account isolation, share grants and upgrade"
