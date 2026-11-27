import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EVENT_NAMES, PRIMARY_EVENTS, type EventName, type SwingEvents } from '../analysis';
import { deleteSwing, getSwing, getVideo, listSwings, saveSwing, type Shape, type SwingMeta, type SwingRecord } from '../lib/db';
import { STYLE_A, drawHandPath, drawSkeleton } from '../lib/draw';
import { EVENT_LABELS, fmtDate } from '../lib/format';
import { captureThumbs, toPoseFrames, unflatten } from '../lib/pose';
import { analyzeRecord, exportJson, relToImpact, sampleIndex, sampleTime } from '../lib/swing';
import { DrawLayer, type Tool } from './DrawLayer';
import { MetricsPanel } from './Metrics';
import { Player, type PlayerHandle } from './Player';
import { Confirm, Segmented, Sheet, TopBar } from './ui';

export function SwingView({ id, onBack, onCompare, toast }: {
  id: string; onBack: () => void; onCompare: (a: string, b: string) => void; toast: (m: string) => void;
}) {
  const [rec, setRec] = useState<SwingRecord | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [sel, setSel] = useState<EventName>('top');
  const [showSkel, setShowSkel] = useState(true);
  const [showPath, setShowPath] = useState(true);
  const [drawOn, setDrawOn] = useState(false);
  const [tool, setTool] = useState<Tool>('line');
  const [confirmDel, setConfirmDel] = useState(false);
  const [pick, setPick] = useState<SwingMeta[] | null>(null);
  const [allEvents, setAllEvents] = useState(false);
  const player = useRef<PlayerHandle>(null);
  const thumbTimer = useRef<number>(0);

  useEffect(() => {
    let u: string | null = null;
    (async () => {
      const [r, v] = await Promise.all([getSwing(id), getVideo(id)]);
      if (!r || !v) { setMissing(true); return; }
      u = URL.createObjectURL(v);
      setRec(r);
      setUrl(u);
    })();
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [id]);

  const pose = useMemo(() => (rec ? toPoseFrames(rec.frames, rec.world) : []), [rec?.frames, rec?.world]); // eslint-disable-line react-hooks/exhaustive-deps
  const lms = useMemo(() => (rec ? rec.frames.map(f => unflatten(f)) : []), [rec?.frames]); // eslint-disable-line react-hooks/exhaustive-deps

  const persist = useCallback((r: SwingRecord) => { setRec(r); saveSwing(r).catch(() => toast('Could not save changes')); }, [toast]);

  const overlay = useCallback((ctx: CanvasRenderingContext2D, t: number, w: number, h: number) => {
    if (!rec) return;
    const i = sampleIndex(rec, t);
    if (showPath) drawHandPath(ctx, lms, i, w, h);
    if (showSkel) drawSkeleton(ctx, lms[i], w, h, STYLE_A, rec.handedness === 'right');
  }, [rec, lms, showSkel, showPath]);

  const goEvent = (k: EventName) => {
    if (!rec) return;
    setSel(k);
    player.current?.pause();
    player.current?.seek(sampleTime(rec, rec.events[k]) + 1e-4);
  };

  const setEvent = (k: EventName, idx: number) => {
    if (!rec) return;
    const events: SwingEvents = { ...rec.events, [k]: idx };
    const res = analyzeRecord(rec, pose, events);
    const next: SwingRecord = { ...rec, events: res.events, metrics: res.metrics, warnings: res.warnings, confidence: res.confidence, tempoRatio: res.metrics.tempoRatio };
    persist(next);
    player.current?.seek(sampleTime(next, next.events[k]) + 1e-4);
    // Refresh the thumbnail after the user stops nudging.
    window.clearTimeout(thumbTimer.current);
    thumbTimer.current = window.setTimeout(async () => {
      if (!url) return;
      const [th] = await captureThumbs(url, [sampleTime(next, next.events[k])]);
      setRec(cur => {
        if (!cur) return cur;
        const upd = { ...cur, thumbs: { ...cur.thumbs, [k]: th } };
        if (k === 'top') upd.thumb = th;
        saveSwing(upd).catch(() => undefined);
        return upd;
      });
    }, 600);
  };

  if (missing) {
    return (
      <div className="screen"><TopBar title="Swing" onBack={onBack} />
        <main className="content"><div className="empty"><p>This swing could not be found. It may have been deleted.</p><button className="btn primary" onClick={onBack}>Back to swings</button></div></main>
      </div>
    );
  }
  if (!rec || !url) return <div className="screen"><TopBar title="Swing" onBack={onBack} /><main className="content"><div className="loading">Loading…</div></main></div>;

  const n = rec.frames.length;
  const range: [number, number] = [rec.start, sampleTime(rec, n - 1)];
  const shown = allEvents ? EVENT_NAMES : PRIMARY_EVENTS;
  const autoDiff = rec.events[sel] - rec.autoEvents[sel];

  return (
    <div className="screen">
      <TopBar title="Swing" onBack={onBack} right={<button className="icon-btn" aria-label="Export data" title="Export data (JSON, no video)" onClick={() => exportJson(rec)}>⤓</button>} />
      <main className="content">
        <input className="title-input" value={rec.name} aria-label="Swing name"
          onChange={e => setRec({ ...rec, name: e.target.value })} onBlur={() => persist(rec)} />
        <div className="muted small sub">
          {fmtDate(rec.createdAt)} · {rec.view === 'face-on' ? 'Face-on' : 'Down-the-line'} · {rec.handedness === 'right' ? 'RH' : 'LH'} · {rec.captureFps} fps · pose on {rec.delegate}
        </div>

        <Player
          ref={player}
          url={url}
          aspect={rec.videoWidth / rec.videoHeight}
          step={rec.step}
          range={range}
          overlay={overlay}
          overlayKey={overlay}
          rateScale={rec.slowdown}
          readout={t => {
            const i = sampleIndex(rec, t);
            const r = relToImpact(rec, i);
            return `${r >= 0 ? '+' : ''}${(r * 1000).toFixed(0)} ms`;
          }}
        >
          <DrawLayer active={drawOn} tool={tool} shapes={rec.shapes} onChange={(s: Shape[]) => persist({ ...rec, shapes: s })} />
        </Player>

        <div className="row wrap gap toolbar">
          <button className={`chip ${showSkel ? 'on' : ''}`} onClick={() => setShowSkel(!showSkel)}>Skeleton</button>
          <button className={`chip ${showPath ? 'on' : ''}`} onClick={() => setShowPath(!showPath)}>Hand path</button>
          <button className={`chip ${drawOn ? 'on' : ''}`} onClick={() => setDrawOn(!drawOn)}>✎ Draw</button>
        </div>
        {drawOn && (
          <div className="card draw-tools">
            <Segmented label="Drawing tool" value={tool} onChange={setTool} options={[{ value: 'line', label: 'Line' }, { value: 'circle', label: 'Circle' }, { value: 'angle', label: 'Angle' }]} />
            <p className="muted small">{tool === 'angle' ? 'Drag the first arm to the vertex, then tap the end of the second arm.' : tool === 'line' ? 'Drag to draw. Shows angle from horizontal.' : 'Drag from the centre outwards.'}</p>
            <div className="row gap">
              <button className="btn small" disabled={!rec.shapes.length} onClick={() => persist({ ...rec, shapes: rec.shapes.slice(0, -1) })}>Undo</button>
              <button className="btn small" disabled={!rec.shapes.length} onClick={() => persist({ ...rec, shapes: [] })}>Clear all</button>
              <button className="btn small primary" onClick={() => setDrawOn(false)}>Done</button>
            </div>
          </div>
        )}

        {rec.warnings.length > 0 && <div className="banner warn">{rec.warnings.map(w => <div key={w}>⚠︎ {w}</div>)}</div>}

        <section className="card">
          <div className="row between">
            <div className="card-title">Key positions</div>
            <button className="btn ghost small" onClick={() => setAllEvents(!allEvents)}>{allEvents ? 'Show 4' : 'Show all 8'}</button>
          </div>
          <div className="events">
            {shown.map(k => (
              <button key={k} className={`event ${sel === k ? 'on' : ''}`} onClick={() => goEvent(k)}>
                {rec.thumbs[k] ? <img src={rec.thumbs[k]} alt="" /> : <div className="thumb-ph" />}
                <span>{EVENT_LABELS[k]}</span>
                <small>{(relToImpact(rec, rec.events[k]) * 1000).toFixed(0)} ms</small>
              </button>
            ))}
          </div>
          <div className="nudge">
            <div className="small"><b>{EVENT_LABELS[sel]}</b> · frame {rec.events[sel] + 1}/{n}{autoDiff !== 0 ? ` · moved ${autoDiff > 0 ? '+' : ''}${autoDiff}` : ' · auto'}</div>
            <div className="row gap wrap">
              <button className="btn small" onClick={() => setEvent(sel, rec.events[sel] - 1)} aria-label="Nudge earlier">◀ 1</button>
              <button className="btn small" onClick={() => setEvent(sel, rec.events[sel] + 1)} aria-label="Nudge later">1 ▶</button>
              <button className="btn small" onClick={() => setEvent(sel, sampleIndex(rec, player.current?.getTime() ?? 0))}>Set to current frame</button>
              <button className="btn small ghost" disabled={autoDiff === 0} onClick={() => setEvent(sel, rec.autoEvents[sel])}>Reset</button>
            </div>
          </div>
        </section>

        <MetricsPanel metrics={rec.metrics} view={rec.view} />

        <section className="card">
          <div className="card-title">Notes</div>
          <textarea value={rec.notes} placeholder="Club, ball flight, what you were working on…" rows={3}
            onChange={e => setRec({ ...rec, notes: e.target.value })} onBlur={() => persist(rec)} />
        </section>

        <div className="row gap wrap actions">
          <button className="btn" onClick={async () => setPick((await listSwings()).filter(s => s.id !== rec.id))}>Compare with…</button>
          <button className="btn danger ghost" onClick={() => setConfirmDel(true)}>Delete swing</button>
        </div>
      </main>

      <Sheet open={!!pick} onClose={() => setPick(null)} title="Compare with">
        {pick && pick.length === 0 && <p className="muted">Analyze another swing first, then come back to compare.</p>}
        <div className="list">
          {pick?.map(s => (
            <button key={s.id} className="list-item" onClick={() => onCompare(rec.id, s.id)}>
              {s.thumb ? <img src={s.thumb} alt="" /> : <div className="thumb-ph" />}
              <div><div>{s.name}</div><div className="muted small">{fmtDate(s.createdAt)} · tempo {s.tempoRatio ? s.tempoRatio.toFixed(1) : '—'}:1</div></div>
            </button>
          ))}
        </div>
      </Sheet>
      <Confirm open={confirmDel} title="Delete this swing?" body="The video and analysis will be removed from this phone." confirmLabel="Delete" danger
        onCancel={() => setConfirmDel(false)}
        onConfirm={async () => { await deleteSwing(rec.id); toast('Swing deleted'); onBack(); }} />
    </div>
  );
}
