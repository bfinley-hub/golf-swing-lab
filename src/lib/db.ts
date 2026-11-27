import { createStore, del, get, keys, set } from 'idb-keyval';
import type { EventName, Handedness, SwingEvents, SwingMetrics, View } from '../analysis';

/** Landmarks per frame flattened as [x,y,z,visibility]*33, or null if no pose. */
export type FlatFrame = number[] | null;

export interface Shape {
  kind: 'line' | 'circle' | 'angle';
  /** Normalized 0..1 points. line: [a,b]; circle: [center, edge]; angle: [a, vertex, c]. */
  pts: { x: number; y: number }[];
}

export interface SwingMeta {
  id: string;
  createdAt: number;
  name: string;
  view: View;
  handedness: Handedness;
  tempoRatio: number;
  thumb: string;
}

export interface SwingRecord extends SwingMeta {
  notes: string;
  captureFps: number;
  fileFps: number;
  /** Video seconds per real second (8 for 240 fps baked into a 30 fps file, 1 for a true 240 fps file). */
  slowdown: number;
  /** Sampling in video seconds: sample i is at start + i * step. */
  start: number;
  step: number;
  /** Samples per real second (fed to analysis). */
  sampleFps: number;
  videoWidth: number;
  videoHeight: number;
  duration: number;
  trimStart: number;
  trimEnd: number;
  frames: FlatFrame[];
  world: FlatFrame[];
  autoEvents: SwingEvents;
  events: SwingEvents;
  metrics: SwingMetrics;
  warnings: string[];
  confidence: number;
  thumbs: Partial<Record<EventName, string>>;
  shapes: Shape[];
  delegate: string;
  model: string;
}

const store = createStore('golf-swing-lab', 'kv');

export async function listSwings(): Promise<SwingMeta[]> {
  const ks = (await keys(store)).filter(k => typeof k === 'string' && k.startsWith('meta:')) as string[];
  const metas = await Promise.all(ks.map(k => get<SwingMeta>(k, store)));
  return metas.filter(Boolean).sort((a, b) => b!.createdAt - a!.createdAt) as SwingMeta[];
}

export const getSwing = (id: string) => get<SwingRecord>(`swing:${id}`, store);
export const getVideo = (id: string) => get<Blob>(`video:${id}`, store);

export async function saveSwing(rec: SwingRecord, video?: Blob) {
  if (video) await set(`video:${rec.id}`, video, store);
  await set(`swing:${rec.id}`, rec, store);
  const meta: SwingMeta = { id: rec.id, createdAt: rec.createdAt, name: rec.name, view: rec.view, handedness: rec.handedness, tempoRatio: rec.metrics.tempoRatio, thumb: rec.thumb };
  await set(`meta:${rec.id}`, meta, store);
}

export async function deleteSwing(id: string) {
  await Promise.all([del(`meta:${id}`, store), del(`swing:${id}`, store), del(`video:${id}`, store)]);
}

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (!navigator.storage?.estimate) return null;
  const e = await navigator.storage.estimate();
  return { usage: e.usage ?? 0, quota: e.quota ?? 0 };
}

export async function requestPersist() {
  try { await navigator.storage?.persist?.(); } catch { /* ignore */ }
}
