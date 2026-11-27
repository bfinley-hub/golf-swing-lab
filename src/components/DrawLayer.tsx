import { useEffect, useRef, useState } from 'react';
import type { Shape } from '../lib/db';
import { drawShapes } from '../lib/draw';

export type Tool = 'line' | 'circle' | 'angle';

/** Touch drawing layer over the video. Shapes are stored in normalized coordinates. */
export function DrawLayer({ active, tool, shapes, onChange }: {
  active: boolean; tool: Tool; shapes: Shape[]; onChange: (s: Shape[]) => void;
}) {
  const cRef = useRef<HTMLCanvasElement>(null);
  const [pending, setPending] = useState<Shape | null>(null);
  const dragging = useRef(false);

  useEffect(() => { setPending(null); }, [tool, active]);

  useEffect(() => {
    const c = cRef.current;
    if (!c) return;
    const paint = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.round(c.clientWidth * dpr);
      c.height = Math.round(c.clientHeight * dpr);
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, c.width, c.height);
      drawShapes(ctx, shapes, c.width, c.height, pending);
    };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(c);
    return () => ro.disconnect();
  }, [shapes, pending]);

  const pos = (e: React.PointerEvent) => {
    const r = cRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };

  const down = (e: React.PointerEvent) => {
    if (!active) return;
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    const p = pos(e);
    if (tool === 'angle' && pending && pending.pts.length === 2) {
      // Third tap completes the angle.
      onChange([...shapes, { kind: 'angle', pts: [...pending.pts, p] }]);
      setPending(null);
      return;
    }
    dragging.current = true;
    setPending({ kind: tool, pts: [p, p] });
  };
  const move = (e: React.PointerEvent) => {
    if (!dragging.current || !pending) return;
    const p = pos(e);
    setPending({ ...pending, pts: [pending.pts[0], p] });
  };
  const up = () => {
    if (!dragging.current || !pending) return;
    dragging.current = false;
    const [a, b] = pending.pts;
    if (Math.hypot(a.x - b.x, a.y - b.y) < 0.01) { setPending(null); return; }
    if (pending.kind === 'angle') return; // wait for third tap
    onChange([...shapes, pending]);
    setPending(null);
  };

  return (
    <canvas
      ref={cRef}
      className={`draw-layer ${active ? 'active' : ''}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => { dragging.current = false; setPending(null); }}
    />
  );
}
