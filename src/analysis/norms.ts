import type { SwingMetrics, View } from './types';
import defaultNorms from './norms.json';

/** Where a reference range comes from. Ranges are pro references; the app's values are 2D estimates. */
export type RefType = '3d-mocap-pro' | 'sensor-pro' | 'video-pro' | 'none' | 'placeholder';

export interface NormEntry {
  label: string;
  unit: string;
  min: number | null;
  max: number | null;
  views: View[];
  refType?: RefType;
  population?: string;
  method?: string;
  source: string;
  url?: string;
  note?: string;
}
export interface Norms { version: number; metrics: Record<string, NormEntry> }

export type Judgment =
  | { status: 'pending'; entry?: NormEntry }
  | { status: 'none'; entry: NormEntry }
  | { status: 'not-applicable'; entry: NormEntry }
  | { status: 'in-range' | 'low' | 'high'; entry: NormEntry };

export const NORMS = defaultNorms as unknown as Norms;

export const isPlaceholder = (e?: NormEntry) =>
  !e || !e.source || e.refType === 'placeholder' || /^placeholder/i.test(e.source.trim());
export const hasNoReference = (e?: NormEntry) => !!e && (e.refType === 'none' || /^none\b/i.test(e.source.trim()));

export const REF_LABEL: Record<RefType, string> = {
  '3d-mocap-pro': 'pro 3D motion-capture reference',
  'sensor-pro': 'pro sensor-study reference',
  'video-pro': 'pro video reference',
  none: 'no published reference',
  placeholder: 'reference pending',
};

/** Compare a metric to its reference range. Never judges against placeholder or missing ranges. */
export function judgeMetric(key: keyof SwingMetrics | string, value: number | null | undefined, view: View, norms: Norms = NORMS): Judgment {
  const entry = norms.metrics[key as string];
  if (entry && hasNoReference(entry)) return { status: 'none', entry };
  if (!entry || isPlaceholder(entry) || (entry.min === null && entry.max === null) || value === null || value === undefined || !isFinite(value)) {
    return { status: 'pending', entry };
  }
  if (entry.views?.length && !entry.views.includes(view)) return { status: 'not-applicable', entry };
  if (entry.min !== null && value < entry.min) return { status: 'low', entry };
  if (entry.max !== null && value > entry.max) return { status: 'high', entry };
  return { status: 'in-range', entry };
}
