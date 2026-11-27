import { EVENT_NAMES, type EventName, type AnalysisResult } from "./contract.js";

export interface ClipScore {
  id: number | string; view: string; slow: boolean; nFrames: number; tol: number;
  gt: Record<EventName, number>; pred: Record<EventName, number | null>;
  delta: Record<EventName, number | null>; correct: Record<EventName, 0 | 1>;
  tempo: { gt: number; pred: number | null };
  metrics: Record<string, { gt: number; pred: number | null }>;
  error?: string;
}

/** GolfDB tolerance (util.correct_preds): max(round((impact - address)/30), 1) frames. */
export const golfdbTolerance = (gt: Record<EventName, number>) => Math.max(Math.round((gt.impact - gt.address) / 30), 1);

export function scoreClip(c: { id: any; view: string; slow: boolean; events: Record<EventName, number> }, nFrames: number,
  res: AnalysisResult, labels?: Record<string, number>): ClipScore {
  const tol = golfdbTolerance(c.events);
  const delta = {} as ClipScore["delta"], correct = {} as ClipScore["correct"], pred = {} as ClipScore["pred"];
  for (const k of EVENT_NAMES) {
    const p = res.events?.[k];
    pred[k] = typeof p === "number" && Number.isFinite(p) ? Math.round(p) : null;
    delta[k] = pred[k] == null ? null : Math.abs((pred[k] as number) - c.events[k]);
    correct[k] = delta[k] != null && (delta[k] as number) <= tol ? 1 : 0;   // missing = incorrect
  }
  const g = c.events;
  const tempoGt = (g.top - g.address) / (g.impact - g.top);   // ratio is valid even for slow-mo clips
  const tp = res.metrics?.tempoRatio;
  const metrics: ClipScore["metrics"] = {};
  for (const [m, v] of Object.entries(labels ?? {})) metrics[m] = { gt: v, pred: typeof res.metrics?.[m] === "number" ? (res.metrics[m] as number) : null };
  return { id: c.id, view: c.view, slow: c.slow, nFrames, tol, gt: c.events, pred, delta, correct,
    tempo: { gt: tempoGt, pred: typeof tp === "number" && Number.isFinite(tp) ? tp : null }, metrics,
    error: (res.meta as any)?.error };
}

const median = (x: number[]) => { if (!x.length) return null; const s = [...x].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const mean = (x: number[]) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : null);

function group(s: ClipScore[]) {
  const all: number[] = [], absErr: number[] = [];
  for (const c of s) for (const k of EVENT_NAMES) { all.push(c.correct[k]); if (c.delta[k] != null) absErr.push(c.delta[k] as number); }
  return { n: s.length, pce: mean(all), mae: mean(absErr) };
}

export function aggregate(s: ClipScore[]) {
  const events = {} as Record<EventName, { pce: number | null; mae: number | null; detected: number | null }>;
  for (const k of EVENT_NAMES) {
    events[k] = {
      pce: mean(s.map((c) => c.correct[k])),
      mae: mean(s.filter((c) => c.delta[k] != null).map((c) => c.delta[k] as number)),
      detected: mean(s.map((c) => (c.pred[k] == null ? 0 : 1))),
    };
  }
  const byView: Record<string, ReturnType<typeof group>> = {};
  for (const v of [...new Set(s.map((c) => c.view))]) byView[v] = group(s.filter((c) => c.view === v));
  const tempoPairs = s.filter((c) => c.tempo.pred != null);
  const labeled: Record<string, { mae: number | null; n: number }> = {};
  const names = [...new Set(s.flatMap((c) => Object.keys(c.metrics)))];
  for (const m of names) {
    const errs = s.map((c) => c.metrics[m]).filter((x) => x && x.pred != null).map((x) => Math.abs((x!.pred as number) - x!.gt));
    labeled[m] = { mae: mean(errs), n: errs.length };
  }
  return {
    ...group(s), events, byView,
    bySpeed: { realtime: group(s.filter((c) => !c.slow)), slow: group(s.filter((c) => c.slow)) },
    tempo: { mae: mean(tempoPairs.map((c) => Math.abs((c.tempo.pred as number) - c.tempo.gt))),
      medianAe: median(tempoPairs.map((c) => Math.abs((c.tempo.pred as number) - c.tempo.gt))), n: tempoPairs.length },
    labeledMetrics: labeled,
  };
}
