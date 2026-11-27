import type { SwingEvents, SwingMetrics } from './types';
import { angleAt, deg, dist, wrap180 } from './math';
import type { Prepared } from './prep';

/** Compute swing metrics for given (possibly user-nudged) event indices. */
export function computeMetrics(p: Prepared, ev: SwingEvents): SwingMetrics {
  const { fps, torso, dir } = p;
  const a = ev.address, t = ev.top, im = ev.impact;

  const backswingSec = Math.max(0, t - a) / fps;
  const downswingSec = Math.max(0, im - t) / fps;
  const tempoRatio = downswingSec > 0 ? backswingSec / downswingSec : 0;

  // Head (nose) movement relative to address, normalized by torso length.
  const h0 = p.nose[a];
  const pct = (v: number) => (v / torso) * 100;
  const headSwayTopPct = pct((p.nose[t].x - h0.x) * dir);
  const headSwayImpactPct = pct((p.nose[im].x - h0.x) * dir);
  const headLiftImpactPct = pct(h0.y - p.nose[im].y);
  let maxMove = 0;
  for (let i = a; i <= im; i++) maxMove = Math.max(maxMove, dist(p.nose[i], h0));
  const headMaxMovePct = pct(maxMove);
  const sw0 = Math.abs(p.rShoulder[a].x - p.lShoulder[a].x);
  const headSwayPctShoulderWidth = sw0 > 1e-6 ? (Math.abs(p.nose[t].x - h0.x) / sw0) * 100 : 0;

  // Turn estimates.
  let turnMethod: SwingMetrics['turnMethod'] = 'none';
  let shoulderTurnTopDeg: number | null = null;
  let hipTurnTopDeg: number | null = null;
  let hipTurnImpactDeg: number | null = null;
  if (p.view === 'face-on' || (p.view === 'unknown' && !p.world)) {
    // Projected width shrinks with cos(turn) when the golfer faces the camera.
    const proj = (l: { x: number }[], r: { x: number }[], i: number) => {
      const w0 = Math.abs(r[a].x - l[a].x);
      if (w0 <= 1e-6) return null;
      const ratio = Math.min(1, Math.abs(r[i].x - l[i].x) / w0);
      return deg(Math.acos(ratio));
    };
    shoulderTurnTopDeg = proj(p.lShoulder, p.rShoulder, t);
    hipTurnTopDeg = proj(p.lHip, p.rHip, t);
    hipTurnImpactDeg = proj(p.lHip, p.rHip, im);
    turnMethod = 'projection';
  } else if (p.world) {
    // Rotation of the left->right line about the vertical axis in MediaPipe world space.
    const ang = (l: number[][], r: number[][], i: number) => deg(Math.atan2(r[i][2] - l[i][2], r[i][0] - l[i][0]));
    const turn = (l: number[][], r: number[][], i: number) => Math.abs(wrap180(ang(l, r, i) - ang(l, r, a)));
    shoulderTurnTopDeg = turn(p.world.lShoulder, p.world.rShoulder, t);
    hipTurnTopDeg = turn(p.world.lHip, p.world.rHip, t);
    hipTurnImpactDeg = turn(p.world.lHip, p.world.rHip, im);
    turnMethod = 'world';
  }
  const xFactorTopDeg = shoulderTurnTopDeg !== null && hipTurnTopDeg !== null ? shoulderTurnTopDeg - hipTurnTopDeg : null;

  // Spine angle from vertical (hip-mid -> shoulder-mid).
  const spine = (i: number) => {
    const vx = p.shoulderMid[i].x - p.hipMid[i].x;
    const vy = p.shoulderMid[i].y - p.hipMid[i].y;
    const lateral = p.view === 'down-the-line' ? vx * dir : -vx * dir;
    return deg(Math.atan2(lateral, -vy));
  };
  const spineAngleAddressDeg = spine(a);
  const spineAngleImpactDeg = spine(im);

  // Lead arm at the top.
  const ls = p.handedness === 'right' ? p.lShoulder : p.rShoulder;
  const le = p.handedness === 'right' ? p.lElbow : p.rElbow;
  const lw = p.handedness === 'right' ? p.lWrist : p.rWrist;
  const leadArmAngleTopDeg = deg(Math.atan2(ls[t].y - lw[t].y, Math.abs(lw[t].x - ls[t].x)));
  const leadElbowTopDeg = angleAt(ls[t], le[t], lw[t]);

  return {
    backswingSec, downswingSec, tempoRatio, backswingMs: backswingSec * 1000, downswingMs: downswingSec * 1000,
    headSwayTopPct, headSwayImpactPct, headLiftImpactPct, headMaxMovePct, headSwayPctShoulderWidth,
    shoulderTurnTopDeg, hipTurnTopDeg, xFactorTopDeg, hipTurnImpactDeg, turnMethod,
    spineAngleAddressDeg, spineAngleImpactDeg, spineAngleChangeDeg: spineAngleImpactDeg - spineAngleAddressDeg,
    leadArmAngleTopDeg, leadElbowTopDeg, leadElbowAngleTopDeg: leadElbowTopDeg,
  };
}
