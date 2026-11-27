# Self-improving build loop

Goal: every change to the swing analysis has to prove itself on data before it's kept. An agent (or a person) runs
rounds of up to **5 attempts**. Nothing ships to Ben's phone and nothing costs money without **Ben's OK**.

## Sets
| set | role | rule |
|---|---|---|
| GolfDB split 2 (`golfdb_split2_test`) | **dev**: tune and iterate freely | look as much as you like |
| GolfDB split 1 (`golfdb_split1_test`) | **test 1**: decides keep/reject | run **once per attempt**, at the end. Never tune on it or read its per-clip failures while designing the change |
| Ben's clips (`ben_test`) | **test 2**: real phone, real Ben | once it exists (≥10 clips), an attempt must also not regress here. Hold out half the clips |
| hand-labeled metrics | metric accuracy | must not regress on any metric with n ≥ 5 |

## One round
1. **Baseline**: the current best on `main` (or the last kept attempt). Its split-1 score is the latest kept row in
   `SCOREBOARD.md`.
2. **Attempt k (k ≤ 5)**: branch `loop/<round>-<k>-<short-name>` off the current best. Make **one** idea per attempt
   (e.g. "smooth wrist path before finding top", "use lead-wrist only", "view-specific thresholds").
3. Iterate on **dev** (`npm run eval:only -- --set golfdb_split2_test --no-scoreboard`) until it looks better.
4. Run **once** on test 1: `npm run eval -- --note "round R attempt k: <idea>"` (appends the scoreboard row).
5. **Keep** the attempt only if ALL of:
   - overall split-1 PCE improves by **≥ 0.5 points** over the baseline (smaller is noise at n=350 clips × 8 events);
   - no camera view (face-on, down-the-line) and no speed group (real-time, slow-mo) drops more than **1.0 point**;
   - no single event's PCE drops more than **3.0 points**;
   - tempo MAE does not get worse by more than **0.05**;
   - hand-labeled metric MAE does not get worse on any metric with n ≥ 5; test 2 (Ben) does not regress once it exists;
   - typecheck and the app's unit tests pass; on-phone runtime does not get noticeably slower.
   Otherwise **reject**: leave the branch unmerged, mark the scoreboard row's note with `REJECTED`, and record why.
6. A kept attempt becomes the new baseline for attempt k+1. After 5 attempts, or 2 rejections in a row with no
   new idea, the round stops.
7. **Ship gate**: open a PR from the best kept branch with the before/after scoreboard rows. **Ben approves** before
   it merges to `main` / deploys to GitHub Pages. No paid services, accounts or store publishing without his
   explicit OK.

## Guard rails
- Never train or fit model weights on GolfDB (CC BY-NC). Tuning a handful of thresholds on the dev split is
  evaluation-driven design, and fine; fitting a learned model is not.
- Never commit data, videos, frames, pose caches or results JSON (`$GOLF_DATA` only; the repo is public).
- Don't change the scorer and the analysis in the same attempt. A scorer change resets the baseline: re-run the
  current best and note `SCORER CHANGE` in the row.
- Report every round to Ben in one short message: baseline → best, attempts kept/rejected, and what's ready to ship.

## Current baseline (2026-11-27, commit d2b1efc)
`main` has no `src/analysis` yet, so the baseline is the eval stub (`eval/src/stub/analysis.ts`):

| impl | split-1 test PCE | face-on | DTL | real-time | slow-mo | MAE frames | tempo MAE / median | split-2 dev PCE |
|---|---|---|---|---|---|---|---|---|
| stub prior (no vision, floor) | 5.8 | 6.0 | 5.5 | 2.4 | 9.8 | 39.9 | 0.70 / 0.54 | n/a |
| stub wrist heuristic (**bar to beat**) | **54.7** | 56.4 | 57.4 | 59.6 | 48.8 | 11.5 | 2.20 / 0.83 | 49.9 |

Per event (wrist stub, split 1): address 21.4, toeUp 44.0, midBackswing 77.1, top 73.4, midDownswing 91.4,
impact 79.7, midFollowThrough 37.7, finish 12.6. The weak spots are **address and finish** (the start and end of motion are
ambiguous, and GolfDB's definitions are club-based), which also drives the poor tempo error: tempo needs an accurate address.
Good first-round ideas: club/hands-based takeaway detection, view-specific logic, and using the lead wrist only.
Reference ceiling: SwingNet 71.5–76.1% PCE (GolfDB paper and repo, a trained video model).
