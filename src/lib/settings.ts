import type { Handedness, View } from '../analysis';

export type ModelQuality = 'full' | 'lite';
export type Detail = 'balanced' | 'max';
export interface Settings {
  view: View;
  handedness: Handedness;
  captureFps: number;
  model: ModelQuality;
  detail: Detail;
}
const KEY = 'gsl-settings-v1';
export const DEFAULT_SETTINGS: Settings = { view: 'face-on', handedness: 'right', captureFps: 240, model: 'full', detail: 'balanced' };

export function loadSettings(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}
export function saveSettings(s: Settings) {
  localStorage.setItem(KEY, JSON.stringify(s));
}
