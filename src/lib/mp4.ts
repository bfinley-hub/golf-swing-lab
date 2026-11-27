/** Minimal MP4/MOV reader: finds the video track's real frame rate from mdhd + stts. */
export interface VideoInfo { fps: number; frameCount: number; durationSec: number }

async function readBytes(blob: Blob, start: number, len: number): Promise<DataView> {
  const buf = await blob.slice(start, start + len).arrayBuffer();
  return new DataView(buf);
}

const fourcc = (dv: DataView, o: number) =>
  String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));

function boxSize(dv: DataView, o: number): { size: number; header: number } {
  let size = dv.getUint32(o);
  let header = 8;
  if (size === 1) { size = Number(dv.getBigUint64(o + 8)); header = 16; }
  return { size, header };
}

function children(dv: DataView, start: number, end: number): { type: string; start: number; end: number; body: number }[] {
  const out = [];
  let o = start;
  while (o + 8 <= end) {
    const { size, header } = boxSize(dv, o);
    const s = size === 0 ? end - o : size;
    if (s < 8) break;
    out.push({ type: fourcc(dv, o + 4), start: o, end: Math.min(end, o + s), body: o + header });
    o += s;
  }
  return out;
}

export async function readVideoInfo(file: Blob): Promise<VideoInfo | null> {
  try {
    // Walk top-level boxes using small header reads until we find moov.
    let o = 0;
    let moov: DataView | null = null;
    while (o + 8 <= file.size) {
      const h = await readBytes(file, o, 16);
      const { size, header } = boxSize(h, 0);
      const type = fourcc(h, 4);
      const s = size === 0 ? file.size - o : size;
      if (s < 8) break;
      if (type === 'moov') {
        if (s > 64 * 1024 * 1024) return null;
        moov = await readBytes(file, o + header, s - header);
        break;
      }
      o += s;
    }
    if (!moov) return null;
    for (const trak of children(moov, 0, moov.byteLength).filter(b => b.type === 'trak')) {
      const mdia = children(moov, trak.body, trak.end).find(b => b.type === 'mdia');
      if (!mdia) continue;
      const mk = children(moov, mdia.body, mdia.end);
      const hdlr = mk.find(b => b.type === 'hdlr');
      if (!hdlr || fourcc(moov, hdlr.body + 8) !== 'vide') continue;
      const mdhd = mk.find(b => b.type === 'mdhd');
      const minf = mk.find(b => b.type === 'minf');
      if (!mdhd || !minf) continue;
      const ver = moov.getUint8(mdhd.body);
      const timescale = ver === 1 ? moov.getUint32(mdhd.body + 20) : moov.getUint32(mdhd.body + 12);
      const stbl = children(moov, minf.body, minf.end).find(b => b.type === 'stbl');
      if (!stbl) continue;
      const stts = children(moov, stbl.body, stbl.end).find(b => b.type === 'stts');
      if (!stts) continue;
      const entries = moov.getUint32(stts.body + 4);
      let frames = 0, ticks = 0;
      for (let i = 0; i < entries; i++) {
        const c = moov.getUint32(stts.body + 8 + i * 8);
        const d = moov.getUint32(stts.body + 12 + i * 8);
        frames += c; ticks += c * d;
      }
      if (!frames || !ticks || !timescale) continue;
      const durationSec = ticks / timescale;
      return { fps: frames / durationSec, frameCount: frames, durationSec };
    }
  } catch {
    /* fall through */
  }
  return null;
}

/** Fallback: estimate frame rate by playing briefly and watching presented-frame media times. */
export async function estimateFpsByPlayback(video: HTMLVideoElement): Promise<number | null> {
  const v = video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: (now: number, m: { mediaTime: number; presentedFrames: number }) => void) => number };
  if (!v.requestVideoFrameCallback) return null;
  const times: number[] = [];
  const was = v.currentTime;
  v.muted = true;
  return new Promise(resolve => {
    let done = false;
    const finish = () => {
      if (done) return; done = true;
      v.pause(); v.currentTime = was;
      const d = times.slice(1).map((t, i) => t - times[i]).filter(x => x > 0.0005).sort((a, b) => a - b);
      resolve(d.length >= 4 ? 1 / d[Math.floor(d.length * 0.1)] : null);
    };
    const cb = (_: number, m: { mediaTime: number }) => {
      times.push(m.mediaTime);
      if (times.length > 40) finish(); else v.requestVideoFrameCallback!(cb);
    };
    v.requestVideoFrameCallback(cb);
    v.play().catch(() => finish());
    setTimeout(finish, 1500);
  });
}
