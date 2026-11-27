/**
 * Framework-free golf swing analysis.
 *
 *   import { analyzeSwing } from './src/analysis';
 *   const result = analyzeSwing({ frames, fps: 240, view: 'face-on', handedness: 'right', aspect: w / h });
 *   result.events.impact   // sample index of impact
 *   result.metrics.tempoRatio
 *
 * No DOM, no React: safe to import from Node (vitest, tsx) for the eval harness.
 * Conforms to eval/src/contract.ts: analyzeSwing({ frames, fps, view, handedness }) -> { events, metrics, meta }.
 */
import type { AnalyzeInput, SwingAnalysis, SwingEvents } from './types';
import { EVENT_NAMES } from './types';
import { prepare } from './prep';
import { detectEvents, enforceOrder } from './events';
import { computeMetrics } from './metrics';

export * from './types';
export { judgeMetric, isPlaceholder, hasNoReference, NORMS, REF_LABEL } from './norms';
export type { Norms, NormEntry, Judgment, RefType } from './norms';
export { prepare } from './prep';
export { detectEvents, enforceOrder } from './events';
export { computeMetrics } from './metrics';

/**
 * Full pipeline. Pass `events` to recompute metrics for user-adjusted key frames
 * (they are clamped and ordered, not re-detected).
 */
export function analyzeSwing(input: AnalyzeInput, events?: Partial<SwingEvents>): SwingAnalysis {
  const p = prepare(input);
  if (p.n < 2) return emptyAnalysis(p.n);
  const detected = detectEvents(p);
  const ev = events ? enforceOrder({ ...detected, ...events }, Math.max(1, p.n)) : detected;
  const metrics = computeMetrics(p, ev);

  const warnings: string[] = [];
  let confidence = Math.min(1, p.visibility) * p.detectedFraction;
  if (p.n < 10) { warnings.push('Very few frames analysed - results are unreliable.'); confidence *= 0.3; }
  if (p.detectedFraction < 0.9) warnings.push(`Body not detected in ${Math.round((1 - p.detectedFraction) * 100)}% of frames.`);
  const rise = p.handHeight[ev.top] - p.handHeight[ev.address];
  if (rise < 0.5) { warnings.push('Could not find a clear backswing - check the trim covers the whole swing.'); confidence *= 0.5; }
  if (metrics.downswingSec > 0 && (metrics.downswingSec < 0.12 || metrics.downswingSec > 0.8)) {
    warnings.push('Swing timing looks unusual - check the capture frame rate setting.');
    confidence *= 0.7;
  }
  if (metrics.turnMethod === 'none') warnings.push('Turn angles need 3D landmarks in this view.');

  return {
    events: ev,
    metrics,
    confidence: Math.max(0, Math.min(1, confidence)),
    warnings,
    series: { handHeight: p.handHeight, handSpeed: p.handSpeed },
    meta: { confidence, warnings, turnMethod: metrics.turnMethod },
  };
}

function emptyAnalysis(n: number): SwingAnalysis {
  const events = Object.fromEntries(EVENT_NAMES.map(k => [k, 0])) as SwingEvents;
  return {
    events,
    metrics: {
      backswingSec: 0, downswingSec: 0, tempoRatio: 0, backswingMs: 0, downswingMs: 0,
      headSwayTopPct: 0, headSwayImpactPct: 0, headLiftImpactPct: 0, headMaxMovePct: 0, headSwayPctShoulderWidth: 0,
      shoulderTurnTopDeg: null, hipTurnTopDeg: null, xFactorTopDeg: null, hipTurnImpactDeg: null, turnMethod: 'none',
      spineAngleAddressDeg: 0, spineAngleImpactDeg: 0, spineAngleChangeDeg: 0,
      leadArmAngleTopDeg: 0, leadElbowTopDeg: 0, leadElbowAngleTopDeg: 0,
    },
    confidence: 0,
    warnings: [n === 0 ? 'No frames to analyse.' : 'Too few frames to analyse.'],
    series: { handHeight: new Array(n).fill(0), handSpeed: new Array(n).fill(0) },
    meta: { confidence: 0 },
  };
}
