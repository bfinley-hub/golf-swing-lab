import { useEffect, useMemo, useRef, useState } from 'react';
import type { Handedness, Landmark, View } from '../analysis';
import { EVENT_NAMES } from '../analysis';
import { newId, requestPersist, saveSwing, type SwingRecord } from '../lib/db';
import { STYLE_A, drawSkeleton } from '../lib/draw';
import { fmtDate } from '../lib/format';
import { estimateFpsByPlayback, readVideoInfo } from '../lib/mp4';
import { captureThumbs, runPose, toPoseFrames } from '../lib/pose';
import type { Settings } from '../lib/settings';
import { analyzeRecord } from '../lib/swing';
import { Player, type PlayerHandle } from './Player';
import { Segmented, TopBar } from './ui';

const FPS_OPTIONS = [30, 60, 120, 240, 480, 960];
const nearestFps = (f: number) => FPS_OPTIONS.reduce((a, b) => (Math.abs(b - f) < Math.abs(a - f) ? b : a));

export function NewSwing({ file, settings, onDone, onCancel }: {
  file: File; settings: Settings; onDone: (id: string) => void; onCancel: () => void;
}) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const player = useRef<PlayerHandle>(null);
  const [meta, setMeta] = useState<{ w: number; h: number; dur: number } | null>(null);
  const [fileFps, setFileFps] = useState<number | null>(null);
  const [fpsSource, setFpsSource] = useState('');
  const [view, setView] = useState<View>(settings.view);
  const [hand, setHand] = useState<Handedness>(settings.handedness);
  const [captureFps, setCaptureFps] = useState(settings.captureFps);
  const [slowed, setSlowed] = useState(false);
  const [trim, setTrim] = useState<[number, number]>([0, 0]);
  const [detail, setDetail] = useState(settings.detail);
  const [busy, setBusy] = useState<{ status: string; i: number; n: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const t0 = useRef(0);

  // Frame-rate detection: MP4 header first, then playback timing.
  useEffect(() => {
    let live = true;
    (async () => {
      const info = await readVideoInfo(file);
      if (!live) return;
      if (info && isFinite(info.fps) && info.fps > 1) {
        setFileFps(info.fps);
        setFpsSource('read from file');
        return;
      }
      const v = player.current?.video();
      const est = v ? await estimateFpsByPlayback(v) : null;
      if (!live) return;
      setFileFps(est ?? 30);
      setFpsSource(est ? 'estimated from playback' : 'unknown - assumed 30');
    })();
    return () => { live = false; };
  }, [file]);

  useEffect(() => {
    if (!fileFps) return;
    if (fileFps >= 100) { setCaptureFps(nearestFps(fileFps)); setSlowed(false); }
    else setSlowed(captureFps > fileFps * 1.5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileFps]);

  const fps = fileFps ?? 30;
  const slowdown = slowed ? captureFps / fps : 1;
  const span = Math.max(0, trim[1] - trim[0]);
  const fileFrames = Math.floor(span * fps);
  const stride = detail === 'max' ? 1 : Math.max(1, Math.ceil(fileFrames / 300));
  const step = stride / fps;
  const count = Math.max(0, Math.floor(span / step) + 1);
  const sampleFps = slowdown / step;
  const realSpan = span / slowdown;

  const start = async () => {
    if (!meta || !fileFps) return;
    setError(null);
    const ac = new AbortController();
    abort.current = ac;
    t0.current = performance.now();
    setBusy({ status: 'Starting…', i: 0, n: count });
    try {
      const run = await runPose({
        url, start: trim[0] + 0.5 / fps, step, count, sampleFps, model: settings.model, signal: ac.signal,
        onStatus: s => setBusy(b => (b ? { ...b, status: s } : b)),
        onProgress: (i, n, prev) => {
          setBusy(b => (b ? { ...b, i, n } : b));
          if (prev && previewRef.current && i % 3 === 0) paintPreview(previewRef.current, prev.canvas, prev.landmarks, hand);
        },
      });
      setBusy(b => (b ? { ...b, status: 'Detecting swing positions…' } : b));
      const id = newId();
      const createdAt = Date.now();
      const base: SwingRecord = {
        id, createdAt, name: `Swing · ${fmtDate(createdAt)}`, view, handedness: hand, tempoRatio: 0, thumb: '',
        notes: '', captureFps, fileFps: fps, slowdown, start: trim[0] + 0.5 / fps, step, sampleFps,
        videoWidth: meta.w, videoHeight: meta.h, duration: meta.dur, trimStart: trim[0], trimEnd: trim[1],
        frames: run.frames, world: run.world,
        autoEvents: {} as SwingRecord['events'], events: {} as SwingRecord['events'],
        metrics: {} as SwingRecord['metrics'], warnings: [], confidence: 0, thumbs: {}, shapes: [],
        delegate: run.delegate, model: settings.model,
      };
      const res = analyzeRecord(base, toPoseFrames(run.frames, run.world));
      base.autoEvents = res.events; base.events = res.events; base.metrics = res.metrics;
      base.warnings = res.warnings; base.confidence = res.confidence; base.tempoRatio = res.metrics.tempoRatio;
      setBusy(b => (b ? { ...b, status: 'Saving key frames…' } : b));
      const thumbs = await captureThumbs(url, EVENT_NAMES.map(k => base.start + res.events[k] * step));
      EVENT_NAMES.forEach((k, i) => (base.thumbs[k] = thumbs[i]));
      base.thumb = base.thumbs.top ?? thumbs[0];
      await requestPersist();
      await saveSwing(base, file);
      onDone(id);
    } catch (e) {
      if ((e as Error).name === 'AbortError') { setBusy(null); return; }
      console.error(e);
      const msg = (e as Error).name === 'QuotaExceededError'
        ? 'Your phone is out of storage for this app. Delete a few old swings and try again.'
        : `Analysis failed: ${(e as Error).message || e}`;
      setError(msg);
      setBusy(null);
    }
  };

  const eta = busy && busy.i > 3 ? ((performance.now() - t0.current) / busy.i) * (busy.n - busy.i) / 1000 : null;

  return (
    <div className="screen">
      <TopBar title="New swing" onBack={busy ? undefined : onCancel} />
      <main className="content">
        <Player
          ref={player}
          url={url}
          aspect={meta ? meta.w / meta.h : 9 / 16}
          step={1 / fps}
          rateScale={slowdown}
          readout={t => `${t.toFixed(2)} s · f${Math.round(t * fps)}`}
          maxHeightVh={48}
        >
          <VideoMetaProbe url={url} onMeta={m => { setMeta(m); setTrim([0, m.dur]); }} />
        </Player>

        <section className="card">
          <div className="card-title">Trim to the swing</div>
          <p className="muted small">Scrub to just before address and tap <b>Set start</b>, then to after the finish and tap <b>Set end</b>. Shorter clips analyse faster.</p>
          <div className="row between wrap gap">
            <button className="btn" onClick={() => { const t = player.current?.getTime() ?? 0; setTrim(([, b]) => [Math.min(t, b - 0.05), b]); }}>Set start</button>
            <div className="trim-chip">{trim[0].toFixed(2)}s → {trim[1].toFixed(2)}s</div>
            <button className="btn" onClick={() => { const t = player.current?.getTime() ?? 0; setTrim(([a]) => [a, Math.max(t, a + 0.05)]); }}>Set end</button>
          </div>
          <TrimBar dur={meta?.dur ?? 1} trim={trim} />
          <div className="row end"><button className="btn ghost small" onClick={() => meta && setTrim([0, meta.dur])}>Reset trim</button></div>
        </section>

        <section className="card">
          <div className="card-title">Camera view</div>
          <Segmented label="Camera view" value={view} onChange={setView} options={[{ value: 'face-on', label: 'Face-on' }, { value: 'down-the-line', label: 'Down-the-line' }]} />
          <div className="card-title mt">Golfer</div>
          <Segmented label="Handedness" value={hand} onChange={setHand} options={[{ value: 'right', label: 'Right-handed' }, { value: 'left', label: 'Left-handed' }]} />
        </section>

        <section className="card">
          <div className="card-title">Frame rate (for tempo)</div>
          <label className="field">
            <span>Recorded at</span>
            <select value={captureFps} onChange={e => { const c = parseInt(e.target.value); setCaptureFps(c); if (fps < 100) setSlowed(c > fps * 1.5); }}>
              {FPS_OPTIONS.map(f => <option key={f} value={f}>{f} fps{f === 30 || f === 60 ? ' (normal video)' : ' (slow-mo)'}</option>)}
            </select>
          </label>
          <div className="field">
            <span>File frame rate</span>
            <b>{fileFps ? `${fileFps.toFixed(1)} fps` : 'checking…'}</b>
          </div>
          <p className="muted small">{fpsSource}</p>
          <label className="check">
            <input type="checkbox" checked={slowed} onChange={e => setSlowed(e.target.checked)} />
            <span>Slow motion is baked into the file (it plays slowed in any player)</span>
          </label>
          <p className="muted small">
            {slowed
              ? `1 s of video = ${(1 / slowdown).toFixed(3)} s of real time (${slowdown.toFixed(1)}× slower).`
              : 'The file plays in real time; frames are spaced by the file frame rate.'}
          </p>
        </section>

        <section className="card">
          <div className="card-title">Analysis detail</div>
          <Segmented label="Analysis detail" value={detail} onChange={setDetail} options={[{ value: 'balanced', label: 'Balanced' }, { value: 'max', label: 'Every frame' }]} />
          <p className="muted small">{count} frames · {(sampleFps).toFixed(0)} samples per real second · swing window {realSpan.toFixed(2)} s real</p>
        </section>

        {error && <div className="banner error">{error}</div>}
        <div className="sticky-actions">
          <button className="btn primary big" disabled={!meta || !fileFps || count < 10 || !!busy} onClick={start}>
            Analyze swing
          </button>
        </div>
      </main>

      {busy && (
        <div className="sheet-backdrop center">
          <div className="dialog progress-dialog" role="dialog" aria-label="Analyzing">
            <canvas ref={previewRef} className="preview" />
            <div className="progress-status">{busy.status}</div>
            <div className="progress"><div style={{ width: `${busy.n ? (100 * busy.i) / busy.n : 0}%` }} /></div>
            <div className="muted small">{busy.i} / {busy.n} frames{eta !== null ? ` · ~${Math.ceil(eta)} s left` : ''}</div>
            <p className="muted small">Runs entirely on your phone. Keep the app open.</p>
            <button className="btn ghost" onClick={() => abort.current?.abort()}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

function paintPreview(c: HTMLCanvasElement, src: HTMLCanvasElement, l: Landmark[] | null, hand: Handedness) {
  const w = 220, h = Math.round((w * src.height) / src.width);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, 0, 0, w, h);
  drawSkeleton(ctx, l, w, h, { ...STYLE_A, width: 2 }, hand === 'right');
}

function TrimBar({ dur, trim }: { dur: number; trim: [number, number] }) {
  return (
    <div className="trimbar" aria-hidden>
      <div style={{ left: `${(100 * trim[0]) / dur}%`, width: `${(100 * (trim[1] - trim[0])) / dur}%` }} />
    </div>
  );
}

/** Reads natural size/duration via a hidden element so the Player stays generic. */
function VideoMetaProbe({ url, onMeta }: { url: string; onMeta: (m: { w: number; h: number; dur: number }) => void }) {
  const done = useRef(false);
  useEffect(() => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.src = url;
    v.onloadedmetadata = () => {
      if (done.current) return;
      done.current = true;
      onMeta({ w: v.videoWidth || 1080, h: v.videoHeight || 1920, dur: v.duration || 0 });
    };
    return () => { v.removeAttribute('src'); };
  }, [url, onMeta]);
  return null;
}
