import { forwardRef, ReactNode, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

export interface PlayerHandle {
  getTime: () => number;
  seek: (t: number) => void;
  pause: () => void;
  video: () => HTMLVideoElement | null;
}

type V = HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number; cancelVideoFrameCallback?: (h: number) => void };

export const RATES = [0.05, 0.1, 0.25, 0.5, 1];

/**
 * Video with a pixel-aligned overlay canvas and frame-accurate transport controls.
 * `rateScale` converts the shown "real-time" speed to video playbackRate (slowdown factor).
 */
export const Player = forwardRef<PlayerHandle, {
  url: string;
  aspect: number;
  step: number;
  range?: [number, number];
  overlay?: (ctx: CanvasRenderingContext2D, t: number, w: number, h: number) => void;
  overlayKey?: unknown;
  readout?: (t: number) => string;
  rateScale?: number;
  children?: ReactNode;
  maxHeightVh?: number;
}>(function Player({ url, aspect, step, range, overlay, overlayKey, readout, rateScale = 1, children, maxHeightVh = 56 }, ref) {
  const vRef = useRef<V>(null);
  const cRef = useRef<HTMLCanvasElement>(null);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(0.25);
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;
  const lo = range?.[0] ?? 0;
  const hi = range?.[1] ?? dur;

  const redraw = useCallback(() => {
    const c = cRef.current, v = vRef.current;
    if (!c || !v) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);
    overlayRef.current?.(ctx, v.currentTime, w, h);
  }, []);

  useEffect(() => { redraw(); }, [overlayKey, redraw]);
  useEffect(() => {
    const ro = new ResizeObserver(() => redraw());
    if (cRef.current) ro.observe(cRef.current);
    return () => ro.disconnect();
  }, [redraw]);

  // Animation loop while playing.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const v = vRef.current;
      if (v) {
        if (range && v.currentTime >= range[1]) v.currentTime = range[0];
        setT(v.currentTime);
        redraw();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, range, redraw]);

  useEffect(() => {
    const v = vRef.current;
    if (v) v.playbackRate = Math.min(16, Math.max(0.0625, rate * rateScale));
  }, [rate, rateScale]);

  const seek = useCallback((time: number) => {
    const v = vRef.current;
    if (!v) return;
    const x = Math.max(lo, Math.min(hi || v.duration || 0, time));
    v.currentTime = x;
    setT(x);
  }, [lo, hi]);

  useImperativeHandle(ref, () => ({
    getTime: () => vRef.current?.currentTime ?? 0,
    seek,
    pause: () => { vRef.current?.pause(); },
    video: () => vRef.current,
  }), [seek]);

  const toggle = async () => {
    const v = vRef.current;
    if (!v) return;
    if (v.paused) {
      if (v.currentTime >= hi - step) v.currentTime = lo;
      v.playbackRate = Math.min(16, Math.max(0.0625, rate * rateScale));
      try { await v.play(); } catch { /* ignore */ }
    } else v.pause();
  };

  const stepBy = (k: number) => {
    vRef.current?.pause();
    seek((vRef.current?.currentTime ?? 0) + k * step);
  };

  return (
    <div className="player">
      <div className="stage" style={{ ['--ar' as string]: String(aspect), ['--mh' as string]: `${maxHeightVh}vh` }}>
        <video
          ref={vRef}
          src={url}
          playsInline
          muted
          preload="auto"
          onLoadedMetadata={e => { setDur(e.currentTarget.duration); if (range) e.currentTarget.currentTime = range[0]; }}
          onLoadedData={redraw}
          onSeeked={() => { setT(vRef.current?.currentTime ?? 0); redraw(); }}
          onPlay={() => setPlaying(true)}
          onPause={() => { setPlaying(false); setT(vRef.current?.currentTime ?? 0); redraw(); }}
          onEnded={() => setPlaying(false)}
          onClick={toggle}
        />
        <canvas ref={cRef} className="overlay" />
        {children}
      </div>
      <div className="transport">
        <input
          className="scrub"
          type="range"
          min={lo}
          max={hi || 0.001}
          step={step / 4}
          value={Math.min(Math.max(t, lo), hi || t)}
          onChange={e => { vRef.current?.pause(); seek(parseFloat(e.target.value)); }}
          aria-label="Scrub"
        />
        <div className="row between">
          <div className="row tight">
            <button className="ctl" onClick={() => stepBy(-1)} aria-label="Previous frame">◀︎</button>
            <button className="ctl play" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>{playing ? '❚❚' : '▶'}</button>
            <button className="ctl" onClick={() => stepBy(1)} aria-label="Next frame">▶︎</button>
          </div>
          <span className="readout">{readout ? readout(t) : `${t.toFixed(2)} s`}</span>
          <select className="rate" value={rate} onChange={e => setRate(parseFloat(e.target.value))} aria-label="Playback speed">
            {RATES.map(r => <option key={r} value={r}>{r}×</option>)}
          </select>
        </div>
      </div>
    </div>
  );
});
