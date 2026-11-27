# Scoreboard

One row per `npm run eval` (appended automatically; don't hand-edit rows). Primary score = **PCE** on the
GolfDB split-1 test set (% of the 8 events within GolfDB's tolerance, `max(round((impact-address)/30),1)` frames;
a missing event counts as wrong). MAE = mean absolute frame error over detected events. Tempo MAE (and median abs error, robust to outliers) = |predicted
backswing:downswing ratio − ratio from GolfDB's labeled address/top/impact|. Pose model: MediaPipe
PoseLandmarker *full* (float16) on GolfDB `videos_160` clips unless the note says otherwise.

Reference points: SwingNet (GolfDB paper baseline, a trained CNN-LSTM on raw video): 76.1% PCE with augmentation
(paper), 71.5% without (repo). Not directly comparable to a pose-only heuristic, but a useful ceiling-ish target.

| date (ET) | git sha | branch | analysis impl | set | PCE % | PCE face-on | PCE DTL | MAE frames | tempo MAE / median AE | hand-labeled metric MAE | note |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-11-27 18:35 ET | `d2b1efc` | eval | eval/src/stub (prior) | golfdb_split1_test n=350 | **5.8** | 6.0 | 5.5 | 39.94 | 0.70 / 0.54 | no labels yet | baseline floor: stub prior (fixed clip fractions, no vision) |
| 2026-11-27 18:35 ET | `d2b1efc+dirty` | eval | eval/src/stub (wrist) | golfdb_split1_test n=350 | **54.7** | 56.4 | 57.4 | 11.47 | 2.20 / 0.83 | no labels yet | BASELINE: no src/analysis on main yet -> stub wrist heuristic (thresholds tuned on split 2 only) |
