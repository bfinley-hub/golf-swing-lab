# Eval harness

Scores the app's swing analysis (`src/analysis` on `main`) offline, on this box, against labeled swings.

- **Test set 1: GolfDB split 1** (350 pro swings: 114 face-on, 149 down-the-line, 87 other; 159 slow-motion,
  191 real-time). The labels are GolfDB's 8 events. Primary score: **PCE**.
- **Dev set: GolfDB split 2** (350 swings). Tune thresholds here, never on split 1.
- **Test set 2: Ben's own clips** (slot ready, empty until he records some; see below).
- **Hand-labeled metric set**: 16 split-1 clips listed in [`labels/to_label.json`](labels/to_label.json) (8 face-on,
  8 DTL, real-time, distinct players). Needs a person to label them; see "Metric labels".

Nothing in `$GOLF_DATA` is committed. GolfDB is **CC BY-NC 4.0**: evaluation only, never train or ship weights on it.

## Setup (once)

```bash
cd eval
npm install
pip install --break-system-packages mediapipe opencv-python-headless pandas scipy gdown   # Python 3.10+
npm run fetch          # GolfDB repo + videos_160 (699 MB, Google Drive) + MediaPipe pose models -> $GOLF_DATA
```

`GOLF_DATA` defaults to `/workspace/golf-swing-data`. Pose extraction is cached per clip, so after the first run
(about 5 min for 350 clips on 6 CPU workers) an eval takes a few seconds.

## Run

```bash
npm run eval                                   # prepare manifest -> extract/cached poses -> score split 1 -> append SCOREBOARD.md
npm run eval -- --note "attempt 2: smoother top"      # note goes into the scoreboard row
npm run eval:only -- --set golfdb_split2_test --no-scoreboard   # dev set, no scoreboard row
npm run eval:only -- --limit 20 --no-scoreboard                 # quick smoke test
npm run eval:prior     # stub floor: fixed clip fractions, no vision
npm run eval:stub      # stub: wrist-height heuristic (the current baseline)
POSE_MODEL=heavy npm run eval   # other pose model (extract first: npm run poses -- --model heavy)
```

Which analysis is scored: `$ANALYSIS_MODULE` if set, else `../src/analysis/index.ts` (the app, once it's on
the checked-out branch), else the stub in `src/stub/`. `ANALYSIS_USE_STUB=1` forces the stub.

### The interface the app must export
[`src/contract.ts`](src/contract.ts): `analyzeSwing({ frames, fps, view }) -> { events, metrics }`.
- `frames[i].landmarks` = the 33 normalized landmarks from `@mediapipe/tasks-vision` PoseLandmarker (VIDEO mode),
  `frames[i].world` = world landmarks. The cache is produced by the Python MediaPipe Tasks API with the same
  `.task` model files the web app loads, so inputs match what the phone sees (except resolution: GolfDB clips are
  160×160).
- `events` = frame index (or `null`) for `address, toeUp, midBackswing, top, midDownswing, impact,
  midFollowThrough, finish` (GolfDB's 8 events).
- `metrics` = optional numbers (keys in `SwingMetrics`). Must be pure: no DOM, no MediaPipe import.
- `fps` = playback fps for GolfDB (29.97). Slow-motion clips are not real time, so absolute times (ms) are
  meaningless there, but **tempo ratio is still valid**.

## Scores
- **PCE** (GolfDB's metric): an event is correct if within `max(round((impact − address)/30), 1)` frames of
  the label; a missing event counts as wrong. Overall = mean over 8 events × clips. Broken down by event, view
  and real-time vs slow-mo.
- **MAE**: mean absolute frame error over detected events.
- **Tempo MAE**: predicted `tempoRatio` vs the ratio implied by GolfDB's address/top/impact labels. This works
  without any hand labels.
- **Metric MAE**: predicted metrics vs hand labels in `$GOLF_DATA/labels/metrics_labels.json` (format:
  [`labels/metrics_labels.example.json`](labels/metrics_labels.example.json)).

Each run writes full per-clip results to `$GOLF_DATA/results/<time>_<sha>.json` (and `latest.json`) and appends
one row to [`SCOREBOARD.md`](SCOREBOARD.md).

## Metric labels (still needed)
GolfDB has events but no body-angle labels, so metric accuracy needs a person:
```bash
npm run label-frames -- --pose     # PNGs of address/top/impact/finish for the 16 clips -> $GOLF_DATA/label_frames/<id>/
```
Measure the metrics described in the example file on those frames (any image tool with an angle or ruler), and
save them as `$GOLF_DATA/labels/metrics_labels.json`. Our own labels are not covered by GolfDB's license, but they
are tied to GolfDB clip ids, so keep them in `$GOLF_DATA` unless Ben decides otherwise. At 160 px these frames
are coarse. Ben's own 1080p clips are the better long-term metric set. Hip/shoulder turn can't be measured by eye
in 2D; validating those needs a 3D reference (e.g. GolfPose, by request) and is a known gap.

## Test set 2: Ben's clips
1. Put clips in `$GOLF_DATA/ben/clips/` (never in the repo).
2. Write `$GOLF_DATA/manifests/ben_test.json` like [`labels/ben_manifest.example.json`](labels/ben_manifest.example.json):
   hand-label the 8 event frames (GolfDB definitions) and set `capture_fps` (e.g. 240 for slow-mo).
3. `npm run poses -- $GOLF_DATA/manifests/ben_test.json` then `npm run eval:only -- --set ben_test`.
Start with ~10 clips (5 face-on, 5 DTL) and add more over time. Keep a held-out half that is never looked at
while tuning.
