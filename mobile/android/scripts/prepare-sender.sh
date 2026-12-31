#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p sender/build/samples
cp ../../public/studio/shop{3,4}.webp sender/build/samples/
ffmpeg -v error -y -loop 1 -i sender/build/samples/shop3.webp -t 2 -vf scale=320:-2,format=yuv420p -c:v libx264 -threads 2 sender/build/samples/sample.mp4
