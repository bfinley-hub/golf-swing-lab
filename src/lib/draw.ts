import type { Landmark } from '../analysis';
import type { Shape } from './db';

// Body connections (MediaPipe pose indices), face reduced to nose-ears.
const LEFT = [[11, 13], [13, 15], [23, 25], [25, 27], [27, 31], [15, 19]];
const RIGHT = [[12, 14], [14, 16], [24, 26], [26, 28], [28, 32], [16, 20]];
const CENTER = [[11, 12], [23, 24], [11, 23], [12, 24], [7, 0], [8, 0]];

export interface SkeletonStyle { lead: string; trail: string; center: string; width?: number; alpha?: number }
export const STYLE_A: SkeletonStyle = { lead: '#3ddc84', trail: '#9ef0c2', center: '#e8fff2' };
export const STYLE_B: SkeletonStyle = { lead: '#ff9f43', trail: '#ffd29b', center: '#fff1e0' };

export function drawSkeleton(ctx: CanvasRenderingContext2D, l: Landmark[] | null, w: number, h: number, style: SkeletonStyle, leftIsLead = true) {
  if (!l) return;
  const lw = (style.width ?? 3) * (w / 400 + 0.5);
  ctx.save();
  ctx.globalAlpha = style.alpha ?? 1;
  ctx.lineCap = 'round';
  ctx.lineWidth = lw;
  const seg = (pairs: number[][], color: string) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (const [a, b] of pairs) {
      const p = l[a], q = l[b];
      if (!p || !q || (p.visibility ?? 1) < 0.25 || (q.visibility ?? 1) < 0.25) continue;
      ctx.moveTo(p.x * w, p.y * h);
      ctx.lineTo(q.x * w, q.y * h);
    }
    ctx.stroke();
  };
  seg(CENTER, style.center);
  seg(LEFT, leftIsLead ? style.lead : style.trail);
  seg(RIGHT, leftIsLead ? style.trail : style.lead);
  ctx.fillStyle = style.center;
  for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    const p = l[i];
    if (!p || (p.visibility ?? 1) < 0.25) continue;
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, lw * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Hand path trace: whole swing faint, travelled part bright. */
export function drawHandPath(ctx: CanvasRenderingContext2D, frames: (Landmark[] | null)[], upto: number, w: number, h: number, color = '#ffe066') {
  const pts = frames.map(l => (l ? { x: ((l[15].x + l[16].x) / 2) * w, y: ((l[15].y + l[16].y) / 2) * h } : null));
  const path = (from: number, to: number) => {
    ctx.beginPath();
    let started = false;
    for (let i = from; i <= to && i < pts.length; i++) {
      const p = pts[i];
      if (!p) continue;
      if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  };
  ctx.save();
  ctx.lineWidth = Math.max(1.5, w / 300);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.25;
  path(0, pts.length - 1);
  ctx.globalAlpha = 0.9;
  path(0, upto);
  ctx.restore();
}

export function lineAngle(a: { x: number; y: number }, b: { x: number; y: number }) {
  let d = (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI;
  if (d > 90) d -= 180;
  if (d < -90) d += 180;
  return d;
}
export function vertexAngle(a: { x: number; y: number }, v: { x: number; y: number }, c: { x: number; y: number }) {
  const a1 = Math.atan2(a.y - v.y, a.x - v.x), a2 = Math.atan2(c.y - v.y, c.x - v.x);
  let d = Math.abs(((a2 - a1) * 180) / Math.PI);
  if (d > 180) d = 360 - d;
  return d;
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, s: number) {
  ctx.font = `600 ${Math.round(13 * s)}px system-ui, sans-serif`;
  const m = ctx.measureText(text);
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(x - 4 * s, y - 14 * s, m.width + 8 * s, 19 * s);
  ctx.fillStyle = '#ffe066';
  ctx.fillText(text, x, y);
}

/** Draw user shapes; `w`,`h` are canvas pixel sizes, shape points normalized. */
export function drawShapes(ctx: CanvasRenderingContext2D, shapes: Shape[], w: number, h: number, pending?: Shape | null) {
  const s = Math.max(1, w / 400);
  ctx.save();
  ctx.lineWidth = 2.5 * s;
  ctx.lineCap = 'round';
  for (const sh of pending ? [...shapes, pending] : shapes) {
    const P = sh.pts.map(p => ({ x: p.x * w, y: p.y * h }));
    ctx.strokeStyle = '#ffe066';
    ctx.fillStyle = '#ffe066';
    for (const p of P) { ctx.beginPath(); ctx.arc(p.x, p.y, 3.5 * s, 0, Math.PI * 2); ctx.fill(); }
    if (sh.kind === 'line' && P.length >= 2) {
      ctx.beginPath(); ctx.moveTo(P[0].x, P[0].y); ctx.lineTo(P[1].x, P[1].y); ctx.stroke();
      label(ctx, `${Math.abs(lineAngle(P[0], P[1])).toFixed(0)}°`, (P[0].x + P[1].x) / 2 + 8 * s, (P[0].y + P[1].y) / 2, s);
    } else if (sh.kind === 'circle' && P.length >= 2) {
      const r = Math.hypot(P[1].x - P[0].x, P[1].y - P[0].y);
      ctx.beginPath(); ctx.arc(P[0].x, P[0].y, r, 0, Math.PI * 2); ctx.stroke();
    } else if (sh.kind === 'angle' && P.length >= 2) {
      ctx.beginPath(); ctx.moveTo(P[0].x, P[0].y); ctx.lineTo(P[1].x, P[1].y);
      if (P[2]) ctx.lineTo(P[2].x, P[2].y);
      ctx.stroke();
      if (P[2]) label(ctx, `${vertexAngle(P[0], P[1], P[2]).toFixed(0)}°`, P[1].x + 10 * s, P[1].y - 8 * s, s);
    }
  }
  ctx.restore();
}
