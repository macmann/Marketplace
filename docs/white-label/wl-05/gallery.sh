#!/usr/bin/env bash
# Publish compact copies of the real native-graphics renders.
set -euo pipefail
cd "$(dirname "$0")"
root=../../../mobile/android/app/build/screens
for name in boutique catalog luxe market; do
  mkdir -p "screens/$name"
  for view in home my categories listing detail search dark empty small medium large wide; do
    flavor=xyz
    if [[ $name == catalog && $view == empty ]]; then flavor=abc; fi
    convert "$root/$flavor/$name/$view.png" -resize '960x1688>' -strip -quality 90 "screens/$name/$view.webp"
  done
done
for view in market/missing market/long loading OFFLINE rebrand home; do
  convert "$root/xyz/$view.png" -strip -quality 90 "screens/$view.webp"
done
