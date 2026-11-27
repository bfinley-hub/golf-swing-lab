import type { Landmark, PoseFrame } from './types';

export interface Pt { x: number; y: number }

export const LM = {
  nose: 0,
  leftEar: 7,
  rightEar: 8,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
} as const;

export const MIN_VIS = 0.3;

/** Extract one landmark track (isotropic coords), linearly interpolating missing samples. */
export function track(frames: PoseFrame[], idx: number, aspect: number, world = false): Pt[] & { z?: number[] } {
  const n = frames.length;
  const xs: (number | null)[] = new Array(n).fill(null);
  const ys: (number | null)[] = new Array(n).fill(null);
  const zs: (number | null)[] = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    const f = frames[i];
    const arr: Landmark[] | undefined = (f ? (world ? f.world : f.landmarks) : undefined) ?? undefined;
    const l = arr?.[idx];
    if (!l || !isFinite(l.x) || !isFinite(l.y)) continue;
    // visibility is judged on the image landmark even for world tracks
    const vis = f?.landmarks?.[idx]?.visibility;
    if (vis !== undefined && vis < MIN_VIS) continue;
    xs[i] = world ? l.x : l.x * aspect;
    ys[i] = l.y;
    zs[i] = l.z ?? 0;
  }
  const fx = fillGaps(xs), fy = fillGaps(ys), fz = fillGaps(zs);
  const out = fx.map((x, i) => ({ x, y: fy[i] })) as Pt[] & { z?: number[] };
  out.z = fz;
  return out;
}

/** Fill nulls by linear interpolation; edges are held. All-null -> zeros. */
export function fillGaps(v: (number | null)[]): number[] {
  const n = v.length;
  const out = new Array<number>(n).fill(0);
  let prev = -1;
  for (let i = 0; i < n; i++) {
    if (v[i] === null) continue;
    if (prev === -1) {
      for (let j = 0; j < i; j++) out[j] = v[i] as number;
    } else {
      const a = v[prev] as number, b = v[i] as number;
      for (let j = prev + 1; j < i; j++) out[j] = a + ((b - a) * (j - prev)) / (i - prev);
    }
    out[i] = v[i] as number;
    prev = i;
  }
  if (prev !== -1) for (let j = prev + 1; j < n; j++) out[j] = v[prev] as number;
  return out;
}

/** Centred moving average with radius r (edge-shrinking window). */
export function smooth(v: number[], r: number): number[] {
  if (r <= 0) return v.slice();
  const n = v.length;
  const pre = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + v[i];
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - r), b = Math.min(n - 1, i + r);
    out[i] = (pre[b + 1] - pre[a]) / (b - a + 1);
  }
  return out;
}

export function smoothPts(p: Pt[], r: number): Pt[] {
  const x = smooth(p.map(q => q.x), r), y = smooth(p.map(q => q.y), r);
  return x.map((xx, i) => ({ x: xx, y: y[i] }));
}

/** Central-difference derivative per second. */
export function deriv(v: number[], fps: number): number[] {
  const n = v.length;
  if (n < 2) return new Array(n).fill(0);
  return v.map((_, i) => {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    return ((v[b] - v[a]) / (b - a)) * fps;
  });
}

export const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export const deg = (r: number) => (r * 180) / Math.PI;

export function median(v: number[]): number {
  const s = v.filter(isFinite).sort((a, b) => a - b);
  if (!s.length) return NaN;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function argmax(v: number[], a = 0, b = v.length - 1): number {
  a = Math.max(0, a); b = Math.min(v.length - 1, b);
  let best = a;
  for (let i = a; i <= b; i++) if (v[i] > v[best]) best = i;
  return best;
}

export function argmin(v: number[], a = 0, b = v.length - 1): number {
  a = Math.max(0, a); b = Math.min(v.length - 1, b);
  let best = a;
  for (let i = a; i <= b; i++) if (v[i] < v[best]) best = i;
  return best;
}

/** Interior angle at b (degrees) between a-b-c. */
export function angleAt(a: Pt, b: Pt, c: Pt): number {
  const v1 = { x: a.x - b.x, y: a.y - b.y }, v2 = { x: c.x - b.x, y: c.y - b.y };
  const d = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y);
  if (d === 0) return 180;
  return deg(Math.acos(Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / d))));
}

/** Wrap an angle difference to (-180, 180]. */
export function wrap180(a: number): number {
  let x = ((a + 180) % 360 + 360) % 360 - 180;
  if (x === -180) x = 180;
  return x;
}

export const round = (v: number, d = 1) => {
  const k = 10 ** d;
  return Math.round(v * k) / k;
};
