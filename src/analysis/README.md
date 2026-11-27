# `src/analysis` — framework-free swing analysis

Pure TypeScript (no DOM, no React), so the app, unit tests and the eval harness (`eval/` on the `eval` branch) all
import the same code. Conforms to `eval/src/contract.ts`.

```ts
import { analyzeSwing } from './src/analysis';

const r = analyzeSwing({
  frames,            // PoseFrame[]: { landmarks: 33 MediaPipe landmarks | null, world?: ..., t?: number } | null
  fps: 240,          // samples per second of REAL time (capture fps ÷ sampling stride)
  view: 'face-on',   // 'face-on' | 'down-the-line' | 'unknown'
  handedness: 'right',
  aspect: 9 / 16,    // optional: image width / height (makes x and y isotropic)
});
r.events   // { address, toeUp, midBackswing, top, midDownswing, impact, midFollowThrough, finish } -> frame index
r.metrics  // tempoRatio, backswingMs/downswingMs, head sway/lift, shoulder/hip turn, X-factor, spine angle, lead arm...
r.meta     // { confidence, warnings, turnMethod }
```

Recompute metrics for user-adjusted key frames: `analyzeSwing(input, { top: 123 })`.

## How events are found
Hand (wrist-midpoint) height above the hip centre, normalized by torso length, drives everything. The fastest
drop in hand height anchors the downswing; top is the highest hands before it, impact the lowest after it;
address and finish come from where the hands are still. Thresholds are relative to each clip's own peak hand speed
and downswing length, so 30 fps, 240 fps and baked-in slow motion behave the same. Tunables live in
`PARAMS` in `events.ts` and were tuned on the GolfDB split-2 dev set only (see `eval/LOOP.md`).

## Metrics caveats
- Rotation (shoulder/hip turn, X-factor) is a single-camera estimate: face-on uses projected width (`acos`, so it
  caps near 90°); down-the-line needs MediaPipe world landmarks.
- Reference ranges in `norms.json` come from `research/norms.json`: pro 3D motion-capture / sensor studies.
  The app's values are 2D estimates, so comparisons are indicative. Metrics without a published norm are marked
  `refType: "none"` and never judged.
