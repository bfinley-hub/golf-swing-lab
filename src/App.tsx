import { useCallback, useEffect, useRef, useState } from 'react';
import { Compare } from './components/Compare';
import { Home } from './components/Home';
import { NewSwing } from './components/NewSwing';
import { SwingView } from './components/SwingView';
import { Toast } from './components/ui';
import { loadSettings, saveSettings, type Settings } from './lib/settings';

type Route = { name: 'home' } | { name: 'new' } | { name: 'swing'; id: string } | { name: 'compare'; a: string; b: string };

function parse(hash: string): Route {
  const p = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (p[0] === 'new') return { name: 'new' };
  if (p[0] === 'swing' && p[1]) return { name: 'swing', id: p[1] };
  if (p[0] === 'compare' && p[1] && p[2]) return { name: 'compare', a: p[1], b: p[2] };
  return { name: 'home' };
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parse(location.hash));
  const [file, setFile] = useState<File | null>(null);
  const [settings, setSettingsState] = useState<Settings>(loadSettings);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef(0);

  useEffect(() => {
    const h = () => setRoute(parse(location.hash));
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [route.name]);
  useEffect(() => { if (route.name === 'new' && !file) { history.replaceState(null, '', '#/'); setRoute({ name: 'home' }); } }, [route, file]);

  const go = (hash: string, replace = false) => {
    if (replace) { history.replaceState(null, '', hash); setRoute(parse(hash)); } else location.hash = hash;
  };
  const toast = useCallback((m: string) => {
    setToastMsg(m);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2500);
  }, []);
  const setSettings = (s: Settings) => { setSettingsState(s); saveSettings(s); };
  const home = () => (history.length > 1 && route.name !== 'home' ? history.back() : go('#/'));

  let screen;
  if (route.name === 'new' && file) {
    screen = <NewSwing key={file.name + file.size + file.lastModified} file={file} settings={settings}
      onCancel={() => { setFile(null); go('#/', true); }}
      onDone={id => { setFile(null); toast('Swing analyzed and saved'); go(`#/swing/${id}`, true); }} />;
  } else if (route.name === 'swing') {
    screen = <SwingView key={route.id} id={route.id} toast={toast} onBack={home} onCompare={(a, b) => go(`#/compare/${a}/${b}`)} />;
  } else if (route.name === 'compare') {
    screen = <Compare a={route.a} b={route.b} onBack={home} />;
  } else {
    screen = <Home settings={settings} setSettings={setSettings}
      onImport={f => { setFile(f); go('#/new'); }}
      onOpen={id => go(`#/swing/${id}`)}
      onCompare={(a, b) => go(`#/compare/${a}/${b}`)} />;
  }
  return <>{screen}<Toast msg={toastMsg} /></>;
}
