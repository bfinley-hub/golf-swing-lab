/**
 * Synthetic swing generator: a parametric stick figure with known event times.
 * Used by unit tests (and handy for smoke-testing the eval harness).
 */
import type { Handedness, Landmark, PoseFrame } from './types';
import { LM } from './math';

export interface SyntheticOptions {
  fps?: number;
  handedness?: Handedness;
  /** Gaussian-ish landmark noise, normalized units. */
  noise?: number;
  /** Fraction of frames dropped (null). */
  dropout?: number;
  seed?: number;
  /** Phase durations in seconds. */
  still?: number; backswing?: number; downswing?: number; follow?: number; hold?: number;
  /** Max shoulder / hip turn at the top, degrees. */
  shoulderTurn?: number; hipTurn?: number;
  /** Head sway at the top (normalized x, negative = away from target). */
  headSwayTop?: number;
}

export interface SyntheticSwing {
  frames: PoseFrame[];
  fps: number;
  /** Ground-truth frame indices. */
  truth: { address: number; top: number; impact: number; finish: number };
  params: Required<Omit<SyntheticOptions, 'handedness' | 'seed'>> & { handedness: Handedness };
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return ((s >>> 0) / 4294967296);
  };
}

export function syntheticSwing(o: SyntheticOptions = {}): SyntheticSwing {
  const p = {
    fps: o.fps ?? 240, noise: o.noise ?? 0, dropout: o.dropout ?? 0,
    still: o.still ?? 0.5, backswing: o.backswing ?? 0.75, downswing: o.downswing ?? 0.25,
    follow: o.follow ?? 0.65, hold: o.hold ?? 0.6,
    shoulderTurn: o.shoulderTurn ?? 90, hipTurn: o.hipTurn ?? 45, headSwayTop: o.headSwayTop ?? -0.02,
    handedness: o.handedness ?? 'right',
  };
  const rand = rng(o.seed ?? 7);
  const gauss = () => (rand() + rand() + rand() - 1.5) * 0.8;
  const T = p.still + p.backswing + p.downswing + p.follow + p.hold;
  const n = Math.round(T * p.fps);
  const tTop = p.still + p.backswing, tImp = tTop + p.downswing, tFin = tImp + p.follow;
  const frames: PoseFrame[] = [];
  const rad = (d: number) => (d * Math.PI) / 180;

  for (let i = 0; i < n; i++) {
    const t = i / p.fps;
    let phi: number, turnS: number, turnH: number, sway: number;
    if (t < p.still) { phi = 0; turnS = 0; turnH = 0; sway = 0; }
    else if (t < tTop) {
      const u = (t - p.still) / p.backswing, f = 3 * u * u - 2 * u * u * u;
      phi = -160 * f; turnS = p.shoulderTurn * f; turnH = p.hipTurn * f; sway = p.headSwayTop * f;
    } else if (t < tImp) {
      const u = (t - tTop) / p.downswing, f = u * u;
      phi = -160 + 160 * f; turnS = p.shoulderTurn + (20 - p.shoulderTurn) * f; turnH = p.hipTurn + (40 - p.hipTurn) * f;
      sway = p.headSwayTop * (1 - f) + 0.005 * f;
    } else if (t < tFin) {
      const u = (t - tImp) / p.follow, f = 1 - (1 - u) * (1 - u);
      phi = 170 * f; turnS = 20 + 70 * f; turnH = 40 + 40 * f; sway = 0.005 + 0.03 * f;
    } else { phi = 170; turnS = 90; turnH = 80; sway = 0.035; }

    const lm: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.95 }));
    const set = (k: number, x: number, y: number) => { lm[k] = { x, y, z: 0, visibility: 0.95 }; };
    const tilt = t >= tTop ? -0.03 * Math.min(1, (t - tTop) / p.downswing) : 0;
    const sm = { x: 0.5 + tilt, y: 0.35 }, hm = { x: 0.5, y: 0.6 };
    const R = 0.3;
    const hands = { x: sm.x + R * Math.sin(rad(phi)), y: sm.y + R * Math.cos(rad(phi)) };
    set(LM.nose, 0.5 + sway, 0.25);
    set(LM.leftEar, 0.52 + sway, 0.24); set(LM.rightEar, 0.48 + sway, 0.24);
    // Golfer faces the camera: person's left is image right.
    set(LM.leftShoulder, sm.x + 0.1 * Math.cos(rad(turnS)), sm.y);
    set(LM.rightShoulder, sm.x - 0.1 * Math.cos(rad(turnS)), sm.y);
    set(LM.leftHip, hm.x + 0.08 * Math.cos(rad(turnH)), hm.y);
    set(LM.rightHip, hm.x - 0.08 * Math.cos(rad(turnH)), hm.y);
    set(LM.leftWrist, hands.x + 0.005, hands.y);
    set(LM.rightWrist, hands.x - 0.005, hands.y + 0.01);
    set(LM.leftElbow, (lm[LM.leftShoulder].x + hands.x) / 2, (sm.y + hands.y) / 2);
    set(LM.rightElbow, (lm[LM.rightShoulder].x + hands.x) / 2, (sm.y + hands.y) / 2 + 0.02);
    set(25, 0.46, 0.8); set(26, 0.54, 0.8); set(27, 0.45, 0.97); set(28, 0.55, 0.97);

    if (p.noise > 0) for (const l of lm) { l.x += gauss() * p.noise; l.y += gauss() * p.noise; }
    if (p.handedness === 'left') {
      // Mirror image and swap left/right landmark identities.
      const m = lm.map(l => ({ ...l, x: 1 - l.x }));
      const swap = [[7, 8], [11, 12], [13, 14], [15, 16], [23, 24], [25, 26], [27, 28]];
      for (const [a, b] of swap) { const tmp = m[a]; m[a] = m[b]; m[b] = tmp; }
      lm.splice(0, 33, ...m);
    }
    frames.push(p.dropout > 0 && rand() < p.dropout ? null : { landmarks: lm });
  }
  const fr = (s: number) => Math.round(s * p.fps);
  return { frames, fps: p.fps, truth: { address: fr(p.still), top: fr(tTop), impact: fr(tImp), finish: fr(tFin) }, params: p };
}
