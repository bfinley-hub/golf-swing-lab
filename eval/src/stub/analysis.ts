/**
 * Stand-in for the app's `src/analysis` module, used until `main` ships one.
 * It implements the SAME interface the harness expects from the real module (see ../contract.ts).
 *
 * Two strategies, chosen via ANALYSIS_STUB=prior|wrist (default: wrist):
 *  - prior: places events at fixed fractions of the clip (fractions measured on GolfDB splits 2-4,
 *           i.e. NOT the split-1 test set). A "no-vision" floor every real build must beat.
 *  - wrist: simple pose heuristic on wrist height (MediaPipe image y grows downward).
 */
import type { AnalysisInput, AnalysisResult, EventName, Landmark, SwingEvents } from "../contract.js";
import { EVENT_NAMES } from "../contract.js";

// Mean event position as a fraction of the GolfDB clip length (train splits 2-4).
const PRIOR_FRACTIONS = [0.345, 0.463, 0.505, 0.576, 0.613, 0.642, 0.662, 0.812];
// Mean event position normalized so address=0, impact=1 (train splits 2-4).
const PRIOR_ADDR_IMPACT = [0.0, 0.396, 0.538, 0.776, 0.9, 1.0, 1.068, 1.593];

const LW = 15, RW = 16, LS = 11, RS = 12, LH = 23, RH = 24, NOSE = 0;

function eventsFromFractions(n: number, fr: number[]): SwingEvents {
  const e = {} as SwingEvents;
  EVENT_NAMES.forEach((k, i) => (e[k] = Math.min(n - 1, Math.max(0, Math.round(fr[i] * (n - 1))))));
  return e;
}

function series(frames: AnalysisInput["frames"], f: (l: Landmark[]) => number): number[] {
  const out: number[] = new Array(frames.length).fill(NaN);
  frames.forEach((fr, i) => { if (fr.landmarks) out[i] = f(fr.landmarks); });
  // fill gaps by carrying neighbours
  let last = NaN;
  for (let i = 0; i < out.length; i++) { if (Number.isNaN(out[i])) out[i] = last; else last = out[i]; }
  last = NaN;
  for (let i = out.length - 1; i >= 0; i--) { if (Number.isNaN(out[i])) out[i] = last; else last = out[i]; }
  return out;
}

function smooth(x: number[], r = 2): number[] {
  return x.map((_, i) => {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - r); j <= Math.min(x.length - 1, i + r); j++) if (!Number.isNaN(x[j])) { s += x[j]; c++; }
    return c ? s / c : NaN;
  });
}

const argmin = (x: number[], a: number, b: number) => { let k = a; for (let i = a; i <= b; i++) if (x[i] < x[k]) k = i; return k; };
const argmax = (x: number[], a: number, b: number) => { let k = a; for (let i = a; i <= b; i++) if (x[i] > x[k]) k = i; return k; };
const angle = (ax: number, ay: number, bx: number, by: number) => (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;

function wristHeuristic(input: AnalysisInput): SwingEvents {
  const n = input.frames.length;
  if (n < 10 || input.frames.every((f) => !f.landmarks)) return eventsFromFractions(n, PRIOR_FRACTIONS);
  const hx = smooth(series(input.frames, (l) => (l[LW].x + l[RW].x) / 2));
  const hy = smooth(series(input.frames, (l) => (l[LW].y + l[RW].y) / 2));        // hand height (down = bigger)
  const hipY = smooth(series(input.frames, (l) => (l[LH].y + l[RH].y) / 2));
  const shY = smooth(series(input.frames, (l) => (l[LS].y + l[RS].y) / 2));
  const torsoLen = Math.max(1e-3, median(hipY.map((h, i) => Math.abs(h - shY[i]))));
  // hand speed in torso-lengths per frame
  const v = smooth(hx.map((x, i) => (i === 0 ? 0 : Math.hypot(x - hx[i - 1], hy[i] - hy[i - 1]) / torsoLen)), 1);
  const peak = argmax(v, 1, n - 1);                     // fastest hands ~ late downswing / impact
  const top = argmin(hy, 0, Math.max(0, peak - 1));     // highest hands before the fastest point
  const impact = argmax(hy, top, Math.min(n - 1, peak + Math.max(2, Math.round((peak - top) / 2))));
  const vmax = v[peak] || 1e-3, still = STILL_FRAC * vmax;
  // address: walk back from top until the hands have been still for a few frames
  let address = 0;
  for (let i = top - 1, run = 0; i >= 0; i--) {
    run = v[i] < still ? run + 1 : 0;
    if (run >= STILL_RUN) { address = i + STILL_RUN - 1 + ADDRESS_SHIFT; break; }
  }
  address = Math.max(0, Math.min(address, top - 1));
  // finish: after the hands' high point post-impact, first frame where they come to rest
  const hiAfter = argmin(hy, impact, n - 1);
  let finish = n - 1;
  if (FINISH_AT_HIGH) finish = hiAfter;
  else for (let i = hiAfter; i < n; i++) if (v[i] < still) { finish = i; break; }
  const ai = Math.max(1, impact - address);
  const at = (f: number) => Math.min(n - 1, Math.max(0, Math.round(address + f * ai)));
  let toeUp = at(PRIOR_ADDR_IMPACT[1]), midBack = at(PRIOR_ADDR_IMPACT[2]);
  for (let i = address; i <= top; i++) if (hy[i] <= hipY[i]) { toeUp = i; break; }
  for (let i = toeUp; i <= top; i++) if (hy[i] <= (hipY[i] + shY[i]) / 2 - 0.25 * torsoLen) { midBack = i; break; }
  let midDown = Math.round((top + impact) / 2);
  for (let i = top; i <= impact; i++) if (hy[i] >= (hipY[i] + shY[i]) / 2 - 0.25 * torsoLen) { midDown = i; break; }
  let midFT = Math.min(n - 1, impact + Math.max(1, Math.round(0.07 * ai)));
  for (let i = impact + 1; i <= hiAfter; i++) if (hy[i] <= hipY[i]) { midFT = i; break; }
  const e: SwingEvents = { address, toeUp, midBackswing: midBack, top, midDownswing: midDown, impact, midFollowThrough: midFT, finish };
  let prev = -1;
  for (const k of EVENT_NAMES) { if ((e[k] as number) <= prev) e[k] = Math.min(n - 1, prev + 1); prev = e[k] as number; }
  return e;
}

// Tunables (tuned on GolfDB split 2 = dev set only; never on the split-1 test set).
const STILL_FRAC = Number(process.env.STUB_STILL_FRAC ?? 0.03);
const STILL_RUN = Number(process.env.STUB_STILL_RUN ?? 4);
const FINISH_AT_HIGH = (process.env.STUB_FINISH_AT_HIGH ?? "0") === "1";
const ADDRESS_SHIFT = Number(process.env.STUB_ADDRESS_SHIFT ?? -3);
function median(x: number[]) { const s = x.filter((v) => !Number.isNaN(v)).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : NaN; }

export function analyzeSwing(input: AnalysisInput): AnalysisResult {
  const mode = process.env.ANALYSIS_STUB ?? "wrist";
  const n = input.frames.length;
  const events = mode === "prior" ? eventsFromFractions(n, PRIOR_FRACTIONS) : wristHeuristic(input);
  const dt = 1000 / input.fps;
  const metrics: AnalysisResult["metrics"] = {};
  const { address, top, impact } = events;
  if (address != null && top != null && impact != null && impact > top && top > address) {
    metrics.backswingMs = (top - address) * dt;
    metrics.downswingMs = (impact - top) * dt;
    metrics.tempoRatio = (top - address) / (impact - top);
  }
  const fa = address != null ? input.frames[address]?.landmarks : null;
  const ft = top != null ? input.frames[top]?.landmarks : null;
  if (fa && ft) {
    const shoulderW = Math.hypot(fa[LS].x - fa[RS].x, fa[LS].y - fa[RS].y) || 1e-3;
    metrics.headSwayPctShoulderWidth = (100 * (ft[NOSE].x - fa[NOSE].x)) / shoulderW;
    const spine = (l: Landmark[]) => angle((l[LH].x + l[RH].x) / 2, (l[LH].y + l[RH].y) / 2, (l[LS].x + l[RS].x) / 2, (l[LS].y + l[RS].y) / 2);
    metrics.spineAngleChangeDeg = spine(ft) - spine(fa);
  }
  return { events, metrics, meta: { impl: `eval-stub:${mode}` } };
}
