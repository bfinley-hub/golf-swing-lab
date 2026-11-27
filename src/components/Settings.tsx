import type { Settings } from '../lib/settings';
import { Segmented, Sheet } from './ui';

export function SettingsSheet({ open, onClose, settings, setSettings, usage }: {
  open: boolean; onClose: () => void; settings: Settings; setSettings: (s: Settings) => void; usage: string;
}) {
  const up = (p: Partial<Settings>) => setSettings({ ...settings, ...p });
  return (
    <Sheet open={open} onClose={onClose} title="Settings">
      <div className="card-title">Default camera view</div>
      <Segmented label="Default view" value={settings.view} onChange={v => up({ view: v })} options={[{ value: 'face-on', label: 'Face-on' }, { value: 'down-the-line', label: 'Down-the-line' }]} />
      <div className="card-title mt">Golfer</div>
      <Segmented label="Default handedness" value={settings.handedness} onChange={v => up({ handedness: v })} options={[{ value: 'right', label: 'Right-handed' }, { value: 'left', label: 'Left-handed' }]} />
      <div className="card-title mt">Default slow-mo frame rate</div>
      <Segmented label="Default capture fps" value={settings.captureFps} onChange={v => up({ captureFps: v })} options={[120, 240, 480].map(f => ({ value: f, label: `${f}` }))} />
      <div className="card-title mt">Pose model</div>
      <Segmented label="Pose model" value={settings.model} onChange={v => up({ model: v })} options={[{ value: 'full', label: 'Accurate' }, { value: 'lite', label: 'Fast' }]} />
      <p className="muted small">Accurate is recommended. Fast is about twice as quick on older phones.</p>
      <div className="card-title mt">Analysis detail</div>
      <Segmented label="Analysis detail" value={settings.detail} onChange={v => up({ detail: v })} options={[{ value: 'balanced', label: 'Balanced' }, { value: 'max', label: 'Every frame' }]} />
      <div className="card-title mt">Storage</div>
      <p className="muted small">{usage || 'Unavailable'}. Swings are saved only in this browser on this phone. Clearing site data deletes them.</p>
      <div className="card-title mt">About</div>
      <p className="muted small">Swing Lab v1 · pose by MediaPipe (on-device). Feedback ranges show “reference pending” until sourced research is added. <a href="https://github.com/bfinley-hub/golf-swing-lab" target="_blank" rel="noreferrer">Source code</a></p>
    </Sheet>
  );
}
