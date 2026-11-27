import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSwing, getVideo, type SwingRecord } from '../lib/db';
import { STYLE_A, STYLE_B, drawSkeleton } from '../lib/draw';
import { METRICS, fmt } from '../lib/format';
import { unflatten } from '../lib/pose';
import { sampleIndex, sampleTime } from '../lib/swing';
import { RATES } from './Player';
import { Segmented, TopBar } from './ui';

interface Loaded { rec: SwingRecord; url: string; lms: ReturnType<typeof unflatten>[] }

const impactTime = (r: SwingRecord) => sampleTime(r, r.events.impact);
const videoTimeAt = (r: SwingRecord, rel: number) => impactTime(r) + rel * r.slowdown;
const relAt = (r: SwingRecord, vt: number) => (vt - impactTime(r)) / r.slowdown;

export function Compare({ a, b, onBack }: { a: string; b: string; onBack: () => void }) {
  const [A, setA] = useState<Loaded | null>(null);
  const [B, setB] = useState<Loaded | null>(null);
  const [error, setError] = useState(false);
  const [mode, setMode] = useState<'side' | 'ghost'>('side');
  const [opacity, setOpacity] = useState(0.5);
  const [rel, setRel] = useState(0);
  const [rate, setRate] = useState(0.25);
  const [playing, setPlaying] = useState(false);
  const [skel, setSkel] = useState(true);
  const va = useRef<HTMLVideoElement>(null);
  const vb = useRef<HTMLVideoElement>(null);
  const ca = useRef<HTMLCanvasElement>(null);
  const cb = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const urls: string[] = [];
    (async () => {
      const load = async (id: string): Promise<Loaded | null> => {
        const [rec, v] = await Promise.all([getSwing(id), getVideo(id)]);
        if (!rec || !v) return null;
        const url = URL.createObjectURL(v);
        urls.push(url);
        return { rec, url, lms: rec.frames.map(f => unflatten(f)) };
      };
      const [x, y] = await Promise.all([load(a), load(b)]);
      if (!x || !y) { setError(true); return; }
      setA(x); setB(y);
    })();
    return () => urls.forEach(u => URL.revokeObjectURL(u));
  }, [a, b]);

  const bounds = useMemo(() => {
    if (!A || !B) return [-1, 1] as [number, number];
    const pre = (r: SwingRecord) => r.events.impact / r.sampleFps;
    const post = (r: SwingRecord) => (r.frames.length - 1 - r.events.impact) / r.sampleFps;
    return [-Math.max(pre(A.rec), pre(B.rec)), Math.max(post(A.rec), post(B.rec))] as [number, number];
  }, [A, B]);
  const stepSec = A && B ? 1 / Math.min(A.rec.sampleFps, B.rec.sampleFps) : 0.01;

  const paint = useCallback(() => {
    if (!A || !B) return;
    const prep = (c: HTMLCanvasElement | null) => {
      if (!c) return null;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, w, h);
      return { ctx, w, h };
    };
    const ta = va.current?.currentTime ?? 0, tb = vb.current?.currentTime ?? 0;
    const ia = sampleIndex(A.rec, ta), ib = sampleIndex(B.rec, tb);
    const x = prep(ca.current);
    if (!skel) { if (x) x.ctx.clearRect(0, 0, x.w, x.h); prep(cb.current); return; }
    if (mode === 'side') {
      if (x) drawSkeleton(x.ctx, A.lms[ia], x.w, x.h, STYLE_A, A.rec.handedness === 'right');
      const y = prep(cb.current);
      if (y) drawSkeleton(y.ctx, B.lms[ib], y.w, y.h, STYLE_B, B.rec.handedness === 'right');
    } else if (x) {
      drawSkeleton(x.ctx, A.lms[ia], x.w, x.h, STYLE_A, A.rec.handedness === 'right');
      drawSkeleton(x.ctx, B.lms[ib], x.w, x.h, { ...STYLE_B, alpha: Math.max(0.35, opacity) }, B.rec.handedness === 'right');
    }
  }, [A, B, mode, opacity, skel]);

  const seekBoth = useCallback((r: number) => {
    if (!A || !B) return;
    const clamp = (rec: SwingRecord, t: number) => Math.max(rec.start, Math.min(sampleTime(rec, rec.frames.length - 1), t));
    if (va.current) va.current.currentTime = clamp(A.rec, videoTimeAt(A.rec, r));
    if (vb.current) vb.current.currentTime = clamp(B.rec, videoTimeAt(B.rec, r));
    setRel(r);
  }, [A, B]);

  useEffect(() => { if (A && B) { const t = setTimeout(() => seekBoth(0), 50); return () => clearTimeout(t); } }, [A, B, mode, seekBoth]);
  useEffect(() => { paint(); }, [paint, rel]);

  // Synced playback: A drives, B is corrected when it drifts.
  useEffect(() => {
    if (!playing || !A || !B) return;
    const a1 = va.current!, b1 = vb.current!;
    a1.playbackRate = Math.min(16, Math.max(0.0625, rate * A.rec.slowdown));
    b1.playbackRate = Math.min(16, Math.max(0.0625, rate * B.rec.slowdown));
    a1.play().catch(() => setPlaying(false));
    b1.play().catch(() => undefined);
    let raf = 0;
    const tick = () => {
      const r = relAt(A.rec, a1.currentTime);
      const want = videoTimeAt(B.rec, r);
      if (Math.abs(b1.currentTime - want) > 2 * B.rec.step) b1.currentTime = want;
      setRel(r);
      paint();
      if (r >= bounds[1] - stepSec || a1.ended) { setPlaying(false); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); a1.pause(); b1.pause(); };
  }, [playing, A, B, rate, bounds, stepSec, paint]);

  if (error) return <div className="screen"><TopBar title="Compare" onBack={onBack} /><main className="content"><div className="empty"><p>One of these swings is no longer on this phone.</p><button className="btn primary" onClick={onBack}>Back</button></div></main></div>;
  if (!A || !B) return <div className="screen"><TopBar title="Compare" onBack={onBack} /><main className="content"><div className="loading">Loading…</div></main></div>;

  const arA = A.rec.videoWidth / A.rec.videoHeight, arB = B.rec.videoWidth / B.rec.videoHeight;
  const onSeekedPaint = () => paint();

  return (
    <div className="screen">
      <TopBar title="Compare" onBack={onBack} />
      <main className="content">
        <Segmented label="Compare mode" value={mode} onChange={m => { setPlaying(false); setMode(m); }} options={[{ value: 'side', label: 'Side by side' }, { value: 'ghost', label: 'Ghost overlay' }]} />
        {mode === 'side' ? (
          <div className="side">
            <div className="stage" style={{ ['--ar' as string]: String(arA), ['--mh' as string]: '46vh' }}>
              <video ref={va} src={A.url} playsInline muted preload="auto" onSeeked={onSeekedPaint} onLoadedData={onSeekedPaint} />
              <canvas ref={ca} className="overlay" />
              <span className="stage-tag a">A</span>
            </div>
            <div className="stage" style={{ ['--ar' as string]: String(arB), ['--mh' as string]: '46vh' }}>
              <video ref={vb} src={B.url} playsInline muted preload="auto" onSeeked={onSeekedPaint} onLoadedData={onSeekedPaint} />
              <canvas ref={cb} className="overlay" />
              <span className="stage-tag b">B</span>
            </div>
          </div>
        ) : (
          <>
            <div className="stage" style={{ ['--ar' as string]: String(arA), ['--mh' as string]: '56vh' }}>
              <video ref={va} src={A.url} playsInline muted preload="auto" onSeeked={onSeekedPaint} onLoadedData={onSeekedPaint} />
              <video ref={vb} src={B.url} playsInline muted preload="auto" className="ghost" style={{ opacity }} onSeeked={onSeekedPaint} onLoadedData={onSeekedPaint} />
              <canvas ref={ca} className="overlay" />
              <span className="stage-tag a">A</span><span className="stage-tag b right">B</span>
            </div>
            <label className="field">
              <span>Ghost (B) opacity</span>
              <input type="range" min={0} max={1} step={0.05} value={opacity} onChange={e => setOpacity(parseFloat(e.target.value))} aria-label="Ghost opacity" />
            </label>
          </>
        )}

        <div className="transport">
          <input className="scrub" type="range" min={bounds[0]} max={bounds[1]} step={stepSec / 2} value={rel}
            onChange={e => { setPlaying(false); seekBoth(parseFloat(e.target.value)); }} aria-label="Scrub both swings" />
          <div className="row between">
            <div className="row tight">
              <button className="ctl" onClick={() => { setPlaying(false); seekBoth(Math.max(bounds[0], rel - stepSec)); }} aria-label="Previous frame">◀︎</button>
              <button className="ctl play" onClick={() => { if (!playing && rel >= bounds[1] - stepSec) seekBoth(bounds[0]); setPlaying(!playing); }} aria-label={playing ? 'Pause' : 'Play'}>{playing ? '❚❚' : '▶'}</button>
              <button className="ctl" onClick={() => { setPlaying(false); seekBoth(Math.min(bounds[1], rel + stepSec)); }} aria-label="Next frame">▶︎</button>
            </div>
            <span className="readout">{rel >= 0 ? '+' : ''}{(rel * 1000).toFixed(0)} ms</span>
            <select className="rate" value={rate} onChange={e => setRate(parseFloat(e.target.value))} aria-label="Playback speed">
              {RATES.map(r => <option key={r} value={r}>{r}×</option>)}
            </select>
          </div>
          <div className="row gap wrap">
            <button className="btn small" onClick={() => { setPlaying(false); seekBoth(0); }}>Jump to impact</button>
            <button className="btn small" onClick={() => { setPlaying(false); seekBoth((A.rec.events.top - A.rec.events.impact) / A.rec.sampleFps); }}>Jump to A's top</button>
            <button className={`chip ${skel ? 'on' : ''}`} onClick={() => setSkel(!skel)}>Skeletons</button>
          </div>
          <p className="muted small">Both swings are lined up at impact (0 ms). Time is real time.</p>
        </div>

        <section className="card">
          <div className="card-title">Numbers</div>
          <table className="cmp">
            <thead><tr><th></th><th className="a">A</th><th className="b">B</th></tr></thead>
            <tbody>
              {METRICS.map(m => (
                <tr key={m.key}>
                  <td>{m.label}</td>
                  <td>{fmt(A.rec.metrics[m.key] as number | null, m.digits, m.unit)}</td>
                  <td>{fmt(B.rec.metrics[m.key] as number | null, m.digits, m.unit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">A: {A.rec.name}<br />B: {B.rec.name}</p>
        </section>
      </main>
    </div>
  );
}
