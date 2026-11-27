import type { AnalyzeInput, Handedness, View } from './types';
import { LM, Pt, deriv, dist, median, mid, smooth, smoothPts, track } from './math';

/** Smoothed tracks and derived series shared by event detection and metrics. */
export interface Prepared {
  n: number;
  fps: number;
  view: View;
  handedness: Handedness;
  /** +1 if "toward target" (face-on) / "toward ball" (DTL) is +x in the image. */
  dir: 1 | -1;
  /** Median torso length (shoulder-mid to hip-mid), isotropic image units. */
  torso: number;
  nose: Pt[];
  lShoulder: Pt[]; rShoulder: Pt[];
  lElbow: Pt[]; rElbow: Pt[];
  lWrist: Pt[]; rWrist: Pt[];
  lHip: Pt[]; rHip: Pt[];
  shoulderMid: Pt[]; hipMid: Pt[]; hands: Pt[];
  /** World tracks (meters) if provided. */
  world?: { lShoulder: number[][]; rShoulder: number[][]; lHip: number[][]; rHip: number[][] };
  /** Hand height above hip centre, torso lengths. */
  handHeight: number[];
  /** Hand speed, torso lengths per real second. */
  handSpeed: number[];
  /** d(handHeight)/dt, torso lengths per second. */
  handHeightVel: number[];
  /** Mean visibility of key landmarks over detected frames (0..1), and detected-frame fraction. */
  visibility: number;
  detectedFraction: number;
}

const KEY = [LM.nose, LM.leftShoulder, LM.rightShoulder, LM.leftWrist, LM.rightWrist, LM.leftHip, LM.rightHip];

export function prepare(input: AnalyzeInput): Prepared {
  const { frames } = input;
  const fps = input.fps > 0 ? input.fps : 30;
  const aspect = input.aspect && input.aspect > 0 ? input.aspect : 1;
  const view: View = input.view ?? 'face-on';
  const handedness: Handedness = input.handedness === 'left' ? 'left' : 'right';
  // Face-on: a right-hander facing the camera has the target on image-right (+x).
  // Down-the-line (camera behind the hands): a right-hander faces image-right toward the ball.
  const dir: 1 | -1 = handedness === 'right' ? 1 : -1;
  const n = frames.length;
  // ~12 ms smoothing radius in real time keeps impact sharp at 240 fps.
  const r = Math.max(1, Math.round(fps * 0.012));
  const t = (i: number) => smoothPts(track(frames, i, aspect), r);

  const nose = t(LM.nose);
  const lShoulder = t(LM.leftShoulder), rShoulder = t(LM.rightShoulder);
  const lElbow = t(LM.leftElbow), rElbow = t(LM.rightElbow);
  const lWrist = t(LM.leftWrist), rWrist = t(LM.rightWrist);
  const lHip = t(LM.leftHip), rHip = t(LM.rightHip);
  const shoulderMid = lShoulder.map((p, i) => mid(p, rShoulder[i]));
  const hipMid = lHip.map((p, i) => mid(p, rHip[i]));
  const hands = lWrist.map((p, i) => mid(p, rWrist[i]));

  let torso = median(shoulderMid.map((p, i) => dist(p, hipMid[i])));
  if (!isFinite(torso) || torso <= 1e-6) torso = 0.3;

  const handHeight = hands.map((p, i) => (hipMid[i].y - p.y) / torso);
  const vx = deriv(hands.map(p => p.x / torso), fps);
  const vy = deriv(hands.map(p => p.y / torso), fps);
  const handSpeed = smooth(vx.map((v, i) => Math.hypot(v, vy[i])), r);
  const handHeightVel = smooth(deriv(handHeight, fps), r);

  let world: Prepared['world'];
  if (frames.some(f => f?.world && f.world.length >= 25)) {
    const wt = (i: number) => {
      const tr = track(frames, i, 1, true);
      const x = smooth(tr.map(p => p.x), r), y = smooth(tr.map(p => p.y), r), z = smooth(tr.z ?? [], r);
      return x.map((xx, k) => [xx, y[k], z[k] ?? 0]);
    };
    world = { lShoulder: wt(LM.leftShoulder), rShoulder: wt(LM.rightShoulder), lHip: wt(LM.leftHip), rHip: wt(LM.rightHip) };
  }

  let visSum = 0, visCount = 0, detected = 0;
  for (const f of frames) {
    if (!f || !f.landmarks?.length) continue;
    detected++;
    for (const k of KEY) {
      visSum += f.landmarks[k]?.visibility ?? 1;
      visCount++;
    }
  }

  return {
    n, fps, view, handedness, dir, torso,
    nose, lShoulder, rShoulder, lElbow, rElbow, lWrist, rWrist, lHip, rHip,
    shoulderMid, hipMid, hands, world,
    handHeight, handSpeed, handHeightVel,
    visibility: visCount ? visSum / visCount : 0,
    detectedFraction: n ? detected / n : 0,
  };
}
