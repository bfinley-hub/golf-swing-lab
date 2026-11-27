import type { SwingEvents } from './types';
import { EVENT_NAMES } from './types';
import { argmax, argmin } from './math';
import type { Prepared } from './prep';

/**
 * Tunable thresholds. Tuned only on the GolfDB split-2 dev set (eval/LOOP.md);
 * split 1 is the held-out test set. Frame-rate independent: everything is relative to
 * the clip's own peak hand speed and downswing length, so slowed-down clips work too.
 */
export const PARAMS = {
  /** Address: hands count as "still" below this fraction of peak hand speed. */
  stillFrac: 0.01,
  /** Consecutive still frames needed for address. */
  stillRun: 2,
  /** Frames to shift address after the still run is found (negative = earlier). */
  addressShift: 0,
  /** Address must have hands below impact height + this fraction of the top-impact height range. */
  addressLowFrac: 0.6,
  /** Toe-up: hand height reaches this fraction of the address->top rise. */
  toeUpFrac: 0.12,
  /** Mid-backswing: hand height reaches this fraction of the address->top rise. */
  midBackFrac: 0.5,
  /** Mid-downswing: hands drop to impact height + this fraction of the top-impact range. */
  midDownFrac: 0.5,
  /** Mid-follow-through: hand height reaches this fraction of the impact->high rise. */
  midFollowFrac: 0.3,
  /** Finish: hands still (fraction of peak speed) after the post-impact high point... */
  finishStillFrac: 0.05,
  /** ...accepted only within this window after impact, in downswing lengths; */
  finishWindow: [2, 4] as [number, number],
  /** otherwise finish = impact + this × downswing length (GolfDB dev-split median ≈ 2.5–2.8). */
  finishRatio: 2.8,
  /** Club events lag the hands slightly: top and impact are shifted later by this × downswing length. */
  clubLagFrac: 0.05,
};

/**
 * Detect the 8 GolfDB events from hand (wrist-midpoint) trajectory heuristics.
 *
 * 1. Mid-downswing anchor q = fastest DROP in hand height (unique to the downswing).
 * 2. Top    = highest hands before q.
 * 3. Impact = lowest hands after q (within 1.5 downswing-lengths).
 * 4. Address = walking back from the top, the first run of still frames with the hands low.
 * 5. Finish = hands come to rest after their post-impact high point, if that lands in a
 *    plausible window; otherwise impact + finishRatio × downswing length.
 * 6. Toe-up, mid-backswing, mid-downswing, mid-follow-through = hand height crossing a
 *    fraction of the relevant rise/fall (GolfDB defines these by club/arm angles, which
 *    hand height tracks closely).
 */
export function detectEvents(p: Prepared): SwingEvents {
  const P = PARAMS;
  const { n, handHeight: h, handSpeed: v, handHeightVel: hv } = p;
  const zero = Object.fromEntries(EVENT_NAMES.map(k => [k, 0])) as SwingEvents;
  if (n < 5) {
    EVENT_NAMES.forEach((k, i) => (zero[k] = Math.min(n - 1, Math.max(0, Math.round(((n - 1) * i) / 7)))));
    return zero;
  }

  const q = argmin(hv);
  const top = argmax(h, 0, q);
  const half = Math.max(1, q - top);
  let impact = argmin(h, q, q + Math.max(3, Math.round(1.5 * half)));
  if (impact <= top) impact = Math.min(n - 1, top + 1);
  const down = Math.max(1, impact - top);

  const vmax = Math.max(...v) || 1e-6;
  const still = P.stillFrac * vmax;
  const range = Math.max(1e-6, h[top] - h[impact]);
  const lowLine = h[impact] + P.addressLowFrac * range;

  let address = -1;
  for (let i = top - 1, run = 0; i >= 0; i--) {
    run = v[i] < still && h[i] < lowLine ? run + 1 : 0;
    if (run >= P.stillRun) { address = i + P.stillRun - 1 + P.addressShift; break; }
  }
  if (address < 0) address = argmin(h, 0, top);
  address = Math.max(0, Math.min(address, top - 1));

  const highAfter = argmax(h, impact, n - 1);
  let finish = -1;
  const fStill = P.finishStillFrac * vmax;
  for (let i = highAfter; i < n; i++) {
    if (v[i] < fStill) { finish = i; break; }
  }
  if (finish < impact + P.finishWindow[0] * down || finish > impact + P.finishWindow[1] * down) {
    finish = Math.min(n - 1, Math.round(impact + P.finishRatio * down));
  }

  const firstWhere = (a: number, b: number, f: (i: number) => boolean, fb: number) => {
    for (let i = a; i <= b; i++) if (f(i)) return i;
    return fb;
  };
  const frac = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
  const riseTo = (a: number, b: number, t: number) => {
    const target = h[a] + t * (h[b] - h[a]);
    return firstWhere(a, b, i => h[i] >= target, frac(a, b, t));
  };

  const toeUp = riseTo(address, top, P.toeUpFrac);
  const midBackswing = riseTo(address, top, P.midBackFrac);
  const midDownswing = firstWhere(top, impact, i => h[i] <= h[impact] + P.midDownFrac * range, frac(top, impact, 0.5));
  const midFollowThrough = riseTo(impact, highAfter, P.midFollowFrac);

  const lag = Math.round(P.clubLagFrac * down);
  const ev: SwingEvents = { address, toeUp, midBackswing, top: top + lag, midDownswing, impact: impact + lag, midFollowThrough, finish };
  return enforceOrder(ev, n);
}

/** Clamp to [0, n-1] and make the event sequence non-decreasing. */
export function enforceOrder(ev: SwingEvents, n: number): SwingEvents {
  const out = { ...ev };
  let prev = 0;
  for (const k of EVENT_NAMES) {
    const v = Math.min(n - 1, Math.max(prev, Math.round(out[k])));
    out[k] = v;
    prev = v;
  }
  return out;
}
