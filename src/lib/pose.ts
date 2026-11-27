import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { Landmark, PoseFrame } from '../analysis';
import type { FlatFrame } from './db';
import type { ModelQuality } from './settings';

const BASE = import.meta.env.BASE_URL;
let cached: { key: string; lm: PoseLandmarker; delegate: 'GPU' | 'CPU' } | null = null;

export async function getLandmarker(model: ModelQuality, onStatus?: (s: string) => void) {
  const key = model;
  if (cached?.key === key) return cached;
  cached?.lm.close();
  cached = null;
  onStatus?.('Loading pose engine…');
  const fileset = await FilesetResolver.forVisionTasks(`${BASE}mediapipe/wasm`);
  const opts = (delegate: 'GPU' | 'CPU') => ({
    baseOptions: { modelAssetPath: `${BASE}models/pose_landmarker_${model}.task`, delegate },
    runningMode: 'VIDEO' as const,
    numPoses: 1,
    minPoseDetectionConfidence: 0.4,
    minPosePresenceConfidence: 0.4,
    minTrackingConfidence: 0.4,
  });
  let lm: PoseLandmarker;
  let delegate: 'GPU' | 'CPU' = 'GPU';
  try {
    onStatus?.('Loading pose model (GPU)…');
    lm = await PoseLandmarker.createFromOptions(fileset, opts('GPU'));
  } catch (e) {
    console.warn('GPU delegate failed, falling back to CPU', e);
    delegate = 'CPU';
    onStatus?.('Loading pose model (CPU)…');
    lm = await PoseLandmarker.createFromOptions(fileset, opts('CPU'));
  }
  cached = { key, lm, delegate };
  return cached;
}

export const flatten = (l?: Landmark[]): FlatFrame =>
  l && l.length ? l.flatMap(p => [round4(p.x), round4(p.y), round4(p.z ?? 0), round4(p.visibility ?? 1)]) : null;
const round4 = (v: number) => Math.round(v * 1e4) / 1e4;

export function unflatten(f: FlatFrame): Landmark[] | null {
  if (!f) return null;
  const out: Landmark[] = [];
  for (let i = 0; i + 3 < f.length; i += 4) out.push({ x: f[i], y: f[i + 1], z: f[i + 2], visibility: f[i + 3] });
  return out;
}

export function toPoseFrames(frames: FlatFrame[], world: FlatFrame[]): PoseFrame[] {
  return frames.map((f, i) => {
    const l = unflatten(f);
    if (!l) return null;
    const w = unflatten(world[i] ?? null);
    return w ? { landmarks: l, world: w } : { landmarks: l };
  });
}

export function seek(video: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const v = video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onErr);
      resolve();
    };
    const onSeeked = () => {
      // Wait for the decoded frame to be ready for drawing where supported.
      if (v.requestVideoFrameCallback) {
        v.requestVideoFrameCallback(() => done());
        setTimeout(done, 120);
      } else done();
    };
    const onErr = () => reject(new Error('Video could not be decoded at this point.'));
    video.addEventListener('seeked', onSeeked);
    video.addEventListener('error', onErr);
    if (Math.abs(video.currentTime - t) < 1e-6) { video.currentTime = t + 1e-4; } else video.currentTime = t;
  });
}

export interface PoseRun {
  frames: FlatFrame[];
  world: FlatFrame[];
  delegate: string;
}

/**
 * Seek-based pose sampling: step through the video, draw each frame to a canvas and run the
 * landmarker on it. Everything stays on the device.
 */
export async function runPose(opts: {
  url: string;
  start: number;
  step: number;
  count: number;
  sampleFps: number;
  model: ModelQuality;
  signal: AbortSignal;
  onStatus: (s: string) => void;
  onProgress: (i: number, n: number, preview?: { canvas: HTMLCanvasElement; landmarks: Landmark[] | null }) => void;
}): Promise<PoseRun> {
  const { lm, delegate } = await getLandmarker(opts.model, opts.onStatus);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = opts.url;
  await new Promise<void>((res, rej) => {
    video.onloadeddata = () => res();
    video.onerror = () => rej(new Error('This video format could not be opened.'));
  });
  const maxDim = 720;
  const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: false })!;

  // Each run needs a fresh timestamp range; the landmarker requires increasing timestamps.
  const tsBase = (performance.now() | 0) + 1000;
  const frames: FlatFrame[] = [];
  const world: FlatFrame[] = [];
  opts.onStatus('Finding your body in each frame…');
  for (let i = 0; i < opts.count; i++) {
    if (opts.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    const t = Math.min(video.duration - 1e-3, opts.start + i * opts.step);
    await seek(video, t);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const ts = tsBase + Math.round((i * 1000) / opts.sampleFps) + i;
    const r = lm.detectForVideo(canvas, ts);
    const l = r.landmarks?.[0];
    frames.push(flatten(l));
    world.push(flatten(r.worldLandmarks?.[0]));
    opts.onProgress(i + 1, opts.count, { canvas, landmarks: l ?? null });
    // Yield so the UI can paint.
    if (i % 2 === 0) await new Promise(r2 => setTimeout(r2, 0));
  }
  video.removeAttribute('src');
  video.load();
  return { frames, world, delegate };
}

/** Grab small JPEG thumbnails at the given video times. */
export async function captureThumbs(url: string, times: number[], width = 240): Promise<string[]> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  await new Promise<void>((res, rej) => { video.onloadeddata = () => res(); video.onerror = () => rej(new Error('thumb load failed')); });
  const c = document.createElement('canvas');
  c.width = width;
  c.height = Math.round((width * video.videoHeight) / video.videoWidth);
  const ctx = c.getContext('2d')!;
  const out: string[] = [];
  for (const t of times) {
    await seek(video, Math.max(0, Math.min(video.duration - 1e-3, t)));
    ctx.drawImage(video, 0, 0, c.width, c.height);
    out.push(c.toDataURL('image/jpeg', 0.72));
  }
  video.removeAttribute('src');
  video.load();
  return out;
}
