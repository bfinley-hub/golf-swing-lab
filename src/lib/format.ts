import type { EventName, SwingMetrics, View } from '../analysis';

export const EVENT_LABELS: Record<EventName, string> = {
  address: 'Address', toeUp: 'Toe-up', midBackswing: 'Mid-back', top: 'Top',
  midDownswing: 'Mid-down', impact: 'Impact', midFollowThrough: 'Mid-follow', finish: 'Finish',
};

export interface MetricDef {
  key: keyof SwingMetrics;
  label: string;
  unit: string;
  digits: number;
  estimate?: boolean;
  hint: (view: View) => string;
  group: 'Tempo' | 'Head' | 'Rotation' | 'Posture' | 'Arms';
}

export const METRICS: MetricDef[] = [
  { key: 'tempoRatio', label: 'Tempo', unit: ':1', digits: 1, group: 'Tempo', hint: () => 'Backswing time ÷ downswing time.' },
  { key: 'backswingSec', label: 'Backswing', unit: 's', digits: 2, group: 'Tempo', hint: () => 'Address to top, real time.' },
  { key: 'downswingSec', label: 'Downswing', unit: 's', digits: 2, group: 'Tempo', hint: () => 'Top to impact, real time.' },
  { key: 'headSwayTopPct', label: 'Head sway at top', unit: '%', digits: 0, group: 'Head', hint: v => v === 'face-on' ? '% of torso length. − = away from target.' : '% of torso length. + = toward the ball.' },
  { key: 'headSwayImpactPct', label: 'Head sway at impact', unit: '%', digits: 0, group: 'Head', hint: v => v === 'face-on' ? '% of torso length vs address. + = toward target.' : '% of torso length vs address. + = toward the ball.' },
  { key: 'headLiftImpactPct', label: 'Head lift at impact', unit: '%', digits: 0, group: 'Head', hint: () => '% of torso length. + = head rose, − = dipped.' },
  { key: 'headMaxMovePct', label: 'Max head movement', unit: '%', digits: 0, group: 'Head', hint: () => 'Largest distance from the address position, address→impact.' },
  { key: 'shoulderTurnTopDeg', label: 'Shoulder turn (top)', unit: '°', digits: 0, estimate: true, group: 'Rotation', hint: v => v === 'face-on' ? '2D estimate from shoulder width. Caps at 90°.' : 'Estimate from 3D pose depth. Noisy.' },
  { key: 'hipTurnTopDeg', label: 'Hip turn (top)', unit: '°', digits: 0, estimate: true, group: 'Rotation', hint: v => v === 'face-on' ? '2D estimate from hip width.' : 'Estimate from 3D pose depth. Noisy.' },
  { key: 'xFactorTopDeg', label: 'X-factor (top)', unit: '°', digits: 0, estimate: true, group: 'Rotation', hint: () => 'Shoulder turn minus hip turn. Estimate.' },
  { key: 'hipTurnImpactDeg', label: 'Hips open (impact)', unit: '°', digits: 0, estimate: true, group: 'Rotation', hint: () => 'Hip rotation vs address at impact. Estimate.' },
  { key: 'spineAngleAddressDeg', label: 'Spine angle (address)', unit: '°', digits: 0, group: 'Posture', hint: v => v === 'down-the-line' ? 'Forward bend from vertical.' : 'Side tilt away from target.' },
  { key: 'spineAngleChangeDeg', label: 'Spine change →impact', unit: '°', digits: 0, group: 'Posture', hint: v => v === 'down-the-line' ? '− = stood up (lost posture).' : '+ = more tilt away from target.' },
  { key: 'leadArmAngleTopDeg', label: 'Lead arm (top)', unit: '°', digits: 0, group: 'Arms', hint: () => 'Above horizontal. + = hands above lead shoulder.' },
  { key: 'leadElbowTopDeg', label: 'Lead elbow (top)', unit: '°', digits: 0, group: 'Arms', hint: () => '180° = straight arm.' },
];

export function fmt(v: number | null | undefined, digits: number, unit: string) {
  if (v === null || v === undefined || !isFinite(v)) return '—';
  const s = v.toFixed(digits);
  if (unit === ':1') return `${s}:1`;
  if (unit === '%') return `${v > 0 ? '+' : ''}${s}%`;
  return `${s}${unit === 's' ? ' s' : unit}`;
}

export function fmtDate(t: number) {
  return new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
export function fmtBytes(b: number) {
  if (b > 1e9) return `${(b / 1e9).toFixed(1)} GB`;
  if (b > 1e6) return `${(b / 1e6).toFixed(0)} MB`;
  return `${(b / 1e3).toFixed(0)} KB`;
}
