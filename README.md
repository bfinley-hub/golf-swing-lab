# Swing Lab — golf swing analysis on your phone

**Live app:** https://bfinley-hub.github.io/golf-swing-lab/

An installable web app (PWA) that analyses a slow-motion golf swing video entirely on your phone:

- Import a slow-mo clip from the gallery, trim it, pick the camera view and handedness, set the capture frame rate.
- On-device pose detection (MediaPipe Pose Landmarker, GPU with CPU fallback) with a skeleton and hand-path overlay.
- Automatic key positions (address, top, impact, finish + the other 4 GolfDB events) with thumbnails you can nudge.
- Metrics: tempo, head sway/lift, shoulder & hip turn and X-factor (2D estimates), spine angle, lead arm at the top,
  compared against sourced pro reference ranges where one exists.
- Compare two swings side by side or as a ghost overlay synced at impact; draw lines, circles and angles.
- Swing history stored locally in IndexedDB. **Videos never leave the phone** and are never committed here.

## Develop
```bash
npm install
npm run dev        # fetches MediaPipe wasm + pose models into public/ (gitignored), starts Vite
npm test           # vitest unit tests for src/analysis
npm run build      # typecheck + production build into dist/
```
Deploy: `scripts/deploy-gh-pages.sh` tests, builds and publishes `dist/` to the `gh-pages` branch (Pages serves it).
An equivalent GitHub Actions workflow is ready in `ci/github-pages-workflow.yml`; move it to `.github/workflows/`
once the pushing token has the `workflow` scope, then switch Pages to "GitHub Actions".

## Layout
- `src/analysis/` — framework-free analysis module (events + metrics), the API the eval harness scores. See its README.
- `src/components/`, `src/lib/` — React UI, pose runner, IndexedDB storage, drawing.
- `research/`, `eval/` — research norms and the eval harness (maintained on the `eval` branch).

Pose model: [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) (Apache-2.0).
