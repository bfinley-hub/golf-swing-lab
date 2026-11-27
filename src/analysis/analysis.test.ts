import { describe, expect, it } from 'vitest';
import { analyzeSwing, judgeMetric, EVENT_NAMES, type Norms } from './index';
import { syntheticSwing } from './synthetic';
import { fillGaps, smooth, wrap180 } from './math';

const tol = (fps: number, sec: number) => Math.round(fps * sec);

describe('math helpers', () => {
  it('fills gaps linearly and holds edges', () => {
    expect(fillGaps([null, 1, null, 3, null])).toEqual([1, 1, 2, 3, 3]);
    expect(fillGaps([null, null])).toEqual([0, 0]);
  });
  it('smooths with a centred window', () => {
    expect(smooth([0, 0, 3, 0, 0], 1)).toEqual([0, 1, 1, 1, 0]);
  });
  it('wraps angles', () => {
    expect(wrap180(190)).toBe(-170);
    expect(wrap180(-190)).toBe(170);
  });
});

describe('event detection on synthetic swings', () => {
  for (const fps of [240, 120, 60]) {
    it(`finds address/top/impact/finish at ${fps} fps`, () => {
      const s = syntheticSwing({ fps });
      const r = analyzeSwing({ frames: s.frames, fps, view: 'face-on' });
      expect(Math.abs(r.events.top - s.truth.top)).toBeLessThanOrEqual(tol(fps, 0.04));
      expect(Math.abs(r.events.impact - s.truth.impact)).toBeLessThanOrEqual(tol(fps, 0.02) + 1);
      expect(Math.abs(r.events.address - s.truth.address)).toBeLessThanOrEqual(tol(fps, 0.1));
      expect(Math.abs(r.events.finish - s.truth.finish)).toBeLessThanOrEqual(tol(fps, 0.15));
    });
  }

  it('returns all 8 events in non-decreasing order', () => {
    const s = syntheticSwing();
    const r = analyzeSwing({ frames: s.frames, fps: s.fps });
    const idx = EVENT_NAMES.map(k => r.events[k]);
    for (let i = 1; i < idx.length; i++) expect(idx[i]).toBeGreaterThanOrEqual(idx[i - 1]);
    expect(r.events.midBackswing).toBeGreaterThan(r.events.address);
    expect(r.events.midBackswing).toBeLessThan(r.events.top);
    expect(r.events.midDownswing).toBeGreaterThan(r.events.top);
    expect(r.events.midDownswing).toBeLessThan(r.events.impact);
  });

  it('is robust to noise and dropped frames', () => {
    const s = syntheticSwing({ noise: 0.003, dropout: 0.2, seed: 42 });
    const r = analyzeSwing({ frames: s.frames, fps: s.fps });
    expect(Math.abs(r.events.top - s.truth.top)).toBeLessThanOrEqual(tol(240, 0.06));
    expect(Math.abs(r.events.impact - s.truth.impact)).toBeLessThanOrEqual(tol(240, 0.03));
    expect(r.warnings.join(' ')).toMatch(/not detected/);
  });

  it('handles left-handed golfers', () => {
    const s = syntheticSwing({ handedness: 'left' });
    const r = analyzeSwing({ frames: s.frames, fps: s.fps, handedness: 'left' });
    expect(Math.abs(r.events.top - s.truth.top)).toBeLessThanOrEqual(tol(240, 0.04));
    expect(Math.abs(r.events.impact - s.truth.impact)).toBeLessThanOrEqual(6);
    expect(r.metrics.headSwayTopPct).toBeLessThan(0);
  });

  it('does not crash on tiny or empty inputs', () => {
    expect(() => analyzeSwing({ frames: [], fps: 240 })).not.toThrow();
    expect(() => analyzeSwing({ frames: [null, null, null], fps: 240 })).not.toThrow();
  });
});

describe('metrics on synthetic swings', () => {
  it('measures tempo near 3:1 regardless of sample rate', () => {
    for (const fps of [240, 120]) {
      const s = syntheticSwing({ fps });
      const m = analyzeSwing({ frames: s.frames, fps }).metrics;
      expect(m.tempoRatio).toBeGreaterThan(2.6);
      expect(m.tempoRatio).toBeLessThan(3.3);
      expect(m.downswingSec).toBeCloseTo(0.25, 1);
    }
  });

  it('estimates face-on shoulder/hip turn and X-factor from projection', () => {
    const s = syntheticSwing({ shoulderTurn: 80, hipTurn: 40 });
    const m = analyzeSwing({ frames: s.frames, fps: s.fps, view: 'face-on' }).metrics;
    expect(m.turnMethod).toBe('projection');
    expect(m.shoulderTurnTopDeg!).toBeGreaterThan(72);
    expect(m.shoulderTurnTopDeg!).toBeLessThan(85);
    expect(m.hipTurnTopDeg!).toBeGreaterThan(35);
    expect(m.hipTurnTopDeg!).toBeLessThan(45);
    expect(m.xFactorTopDeg!).toBeCloseTo(m.shoulderTurnTopDeg! - m.hipTurnTopDeg!, 6);
  });

  it('measures head sway away from target at the top', () => {
    const s = syntheticSwing({ headSwayTop: -0.025 });
    const m = analyzeSwing({ frames: s.frames, fps: s.fps }).metrics;
    // torso length 0.25 -> -0.025 is -10 %
    expect(m.headSwayTopPct).toBeLessThan(-8);
    expect(m.headSwayTopPct).toBeGreaterThan(-11);
    expect(m.headMaxMovePct).toBeGreaterThanOrEqual(Math.abs(m.headSwayTopPct) - 0.01);
  });

  it('reports lead arm above horizontal at the top and spine tilt change', () => {
    const s = syntheticSwing();
    const m = analyzeSwing({ frames: s.frames, fps: s.fps }).metrics;
    expect(m.leadArmAngleTopDeg).toBeGreaterThan(30);
    expect(m.spineAngleAddressDeg).toBeCloseTo(0, 0);
    expect(m.spineAngleImpactDeg).toBeGreaterThan(5);
  });

  it('honours user-nudged events', () => {
    const s = syntheticSwing();
    const base = analyzeSwing({ frames: s.frames, fps: s.fps });
    const moved = analyzeSwing({ frames: s.frames, fps: s.fps }, { top: base.events.top - 24 });
    expect(moved.events.top).toBe(base.events.top - 24);
    expect(moved.metrics.downswingSec).toBeCloseTo(base.metrics.downswingSec + 0.1, 5);
  });

  it('returns null turns down-the-line without world landmarks', () => {
    const s = syntheticSwing();
    const r = analyzeSwing({ frames: s.frames, fps: s.fps, view: 'down-the-line' });
    expect(r.metrics.turnMethod).toBe('none');
    expect(r.metrics.shoulderTurnTopDeg).toBeNull();
  });
});

describe('norms', () => {
  it('uses sourced pro ranges from norms.json and reports metrics without a norm', () => {
    expect(judgeMetric('tempoRatio', 3, 'face-on').status).toBe('in-range');
    expect(judgeMetric('tempoRatio', 2, 'face-on').status).toBe('low');
    expect(judgeMetric('spineAngleChangeDeg', -5, 'down-the-line').status).toBe('none');
    expect(judgeMetric('leadArmAngleTopDeg', 20, 'face-on').status).toBe('none');
  });
  it('never judges against placeholder ranges', () => {
    const norms: Norms = { version: 1, metrics: { tempoRatio: { label: 't', unit: ':1', min: 2.5, max: 3.5, views: ['face-on'], source: 'placeholder - pending research' } } };
    expect(judgeMetric('tempoRatio', 3, 'face-on', norms).status).toBe('pending');
  });
  it('accepts the eval-contract frame shape', () => {
    const s = syntheticSwing();
    const frames = s.frames.map((f, i) => ({ t: i / s.fps, landmarks: f ? f.landmarks : null, world: null }));
    const r = analyzeSwing({ frames, fps: s.fps, view: 'unknown' });
    expect(Math.abs(r.events.impact - s.truth.impact)).toBeLessThanOrEqual(6);
    expect(r.metrics.backswingMs).toBeCloseTo(r.metrics.backswingSec * 1000, 6);
    expect(typeof r.metrics.headSwayPctShoulderWidth).toBe('number');
  });
  it('judges against sourced ranges', () => {
    const norms: Norms = { version: 1, metrics: { tempoRatio: { label: 't', unit: ':1', min: 2.5, max: 3.5, views: ['face-on'], source: 'Test source 2024' } } };
    expect(judgeMetric('tempoRatio', 3, 'face-on', norms).status).toBe('in-range');
    expect(judgeMetric('tempoRatio', 2, 'face-on', norms).status).toBe('low');
    expect(judgeMetric('tempoRatio', 4, 'face-on', norms).status).toBe('high');
    expect(judgeMetric('tempoRatio', 3, 'down-the-line', norms).status).toBe('not-applicable');
  });
});
