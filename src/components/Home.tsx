import { useEffect, useRef, useState } from 'react';
import { listSwings, storageEstimate, type SwingMeta } from '../lib/db';
import { fmtBytes, fmtDate } from '../lib/format';
import type { Settings } from '../lib/settings';
import { SettingsSheet } from './Settings';
import { Sheet, TopBar } from './ui';

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function Home({ onImport, onOpen, onCompare, settings, setSettings }: {
  onImport: (f: File) => void; onOpen: (id: string) => void; onCompare: (a: string, b: string) => void;
  settings: Settings; setSettings: (s: Settings) => void;
}) {
  const [swings, setSwings] = useState<SwingMeta[] | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [usage, setUsage] = useState<string>('');
  const [install, setInstall] = useState<BIP | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listSwings().then(setSwings).catch(() => setSwings([]));
    storageEstimate().then(e => e && setUsage(`${fmtBytes(e.usage)} used of ${fmtBytes(e.quota)}`));
    const h = (e: Event) => { e.preventDefault(); setInstall(e as BIP); };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);

  const toggle = (id: string) =>
    setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : p.length >= 2 ? [p[1], id] : [...p, id]));

  return (
    <div className="screen">
      <TopBar title="Swing Lab" right={<>
        <button className="icon-btn" onClick={() => setShowHelp(true)} aria-label="How to record">?</button>
        <button className="icon-btn" onClick={() => setShowSettings(true)} aria-label="Settings">⚙︎</button>
      </>} />
      <main className="content">
        <input ref={fileRef} type="file" accept="video/*" hidden data-testid="file-input"
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onImport(f); }} />
        <button className="hero" onClick={() => fileRef.current?.click()}>
          <span className="hero-icon">＋</span>
          <span><b>Analyze a swing</b><br /><small>Pick a slow-motion video from your gallery</small></span>
        </button>
        {install && (
          <button className="btn wide" onClick={async () => { await install.prompt(); setInstall(null); }}>Install Swing Lab on this phone</button>
        )}

        <div className="row between section-head">
          <h2>Your swings</h2>
          {swings && swings.length >= 2 && (
            <button className="btn ghost small" onClick={() => { setSelecting(!selecting); setPicked([]); }}>{selecting ? 'Cancel' : 'Compare'}</button>
          )}
        </div>
        {selecting && <p className="muted small">Pick two swings to compare.</p>}

        {swings === null && <div className="loading">Loading…</div>}
        {swings && swings.length === 0 && (
          <div className="empty">
            <p><b>No swings yet.</b></p>
            <p className="muted">Film a swing in slow motion with your phone on a tripod, then tap <b>Analyze a swing</b>.</p>
            <button className="btn" onClick={() => setShowHelp(true)}>How to film a good clip</button>
          </div>
        )}
        <div className="list">
          {swings?.map(s => (
            <button key={s.id} className={`list-item ${picked.includes(s.id) ? 'picked' : ''}`}
              onClick={() => (selecting ? toggle(s.id) : onOpen(s.id))}>
              {s.thumb ? <img src={s.thumb} alt="" /> : <div className="thumb-ph" />}
              <div className="grow">
                <div className="li-title">{s.name}</div>
                <div className="muted small">{fmtDate(s.createdAt)} · {s.view === 'face-on' ? 'Face-on' : 'DTL'}</div>
              </div>
              <div className="li-stat"><b>{s.tempoRatio ? s.tempoRatio.toFixed(1) : '—'}</b><small>tempo</small></div>
              {selecting && <span className="pick-mark">{picked.includes(s.id) ? (picked.indexOf(s.id) === 0 ? 'A' : 'B') : ''}</span>}
            </button>
          ))}
        </div>
        <p className="muted small center privacy">🔒 Videos and analysis stay on this phone. Nothing is uploaded.</p>
      </main>
      {selecting && (
        <div className="bottom-bar">
          <button className="btn primary big" disabled={picked.length !== 2} onClick={() => onCompare(picked[0], picked[1])}>
            Compare {picked.length}/2
          </button>
        </div>
      )}
      <SettingsSheet open={showSettings} onClose={() => setShowSettings(false)} settings={settings} setSettings={setSettings} usage={usage} />
      <Sheet open={showHelp} onClose={() => setShowHelp(false)} title="How to film a good clip">
        <ol className="help">
          <li><b>Slow motion.</b> Open your camera, choose <i>Slow motion</i> (240 fps if offered).</li>
          <li><b>Tripod at hip height,</b> 3–4 m away, whole body and club in frame with space above your head.</li>
          <li><b>Face-on:</b> camera square to your chest. <b>Down-the-line:</b> camera behind your hands, pointing at the target.</li>
          <li><b>Good light,</b> plain background, fitted clothes. Avoid other people in frame.</li>
          <li>Record 1–2 s before you start the swing until after your finish.</li>
          <li>In Swing Lab: <b>Analyze a swing</b> → pick the clip → trim → choose view → <b>Analyze</b>.</li>
        </ol>
        <p className="muted small">Rotation numbers (shoulder/hip turn, X-factor) are estimates from a single 2D camera. Face-on gives the most reliable turn estimates; down-the-line is best for spine angle.</p>
      </Sheet>
    </div>
  );
}
