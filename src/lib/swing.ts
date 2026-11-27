import { analyzeSwing, type PoseFrame, type SwingEvents } from '../analysis';
import type { SwingRecord } from './db';

export const sampleTime = (rec: Pick<SwingRecord, 'start' | 'step'>, i: number) => rec.start + i * rec.step;
export const sampleIndex = (rec: Pick<SwingRecord, 'start' | 'step' | 'frames'>, t: number) =>
  Math.max(0, Math.min(rec.frames.length - 1, Math.round((t - rec.start) / rec.step)));

export function analyzeRecord(rec: SwingRecord, poseFrames: PoseFrame[], events?: Partial<SwingEvents>) {
  return analyzeSwing({
    frames: poseFrames,
    fps: rec.sampleFps,
    view: rec.view,
    handedness: rec.handedness,
    aspect: rec.videoWidth / rec.videoHeight,
  }, events);
}

/** Real seconds relative to impact for a sample. */
export const relToImpact = (rec: SwingRecord, i: number) => (i - rec.events.impact) / rec.sampleFps;

export function exportJson(rec: SwingRecord) {
  const { thumbs: _t, thumb: _th, ...data } = rec;
  const blob = new Blob([JSON.stringify({ format: 'golf-swing-lab/v1', landmarkLayout: 'mediapipe-pose-33 [x,y,z,visibility]', ...data })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${rec.name.replace(/[^\w-]+/g, '_')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
