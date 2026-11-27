#!/usr/bin/env bash
# Downloads GolfDB annotations + preprocessed 160x160 clips + MediaPipe pose models into $GOLF_DATA.
# Nothing here is committed. GolfDB = CC BY-NC 4.0: evaluation only, never train or ship weights on it.
set -euo pipefail
DATA="${GOLF_DATA:-/workspace/golf-swing-data}"
mkdir -p "$DATA/models"
cd "$DATA"
[ -d golfdb ] || git clone --depth 1 https://github.com/wmcnally/golfdb.git
if [ ! -d videos_160 ]; then
  command -v gdown >/dev/null || pip install gdown
  # Google Drive link from the GolfDB README (~699 MB)
  [ -f videos_160.zip ] || gdown 1uBwRxFxW04EqG87VCoX3l6vXeV5T5JYJ -O videos_160.zip
  unzip -q videos_160.zip
fi
for v in lite full heavy; do
  f="models/pose_landmarker_$v.task"
  [ -f "$f" ] || curl -sSL -o "$f" "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_$v/float16/latest/pose_landmarker_$v.task"
done
echo "GolfDB + models ready in $DATA"
