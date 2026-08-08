import { useCallback, useEffect, useRef, useState } from 'react';

interface Stroke { size: number; pts: { x: number; y: number }[] }

/** Vẽ mask bằng cọ trên canvas overlay (toạ độ display), lưu theo NÉT nên
   export ra độ phân giải nào cũng nét. Hiển thị nét đỏ; export = trắng/nền đen. */
export function useMaskPaint(displayW: number, displayH: number) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [brushSize, setBrushSize] = useState(40);
  const [hasMask, setHasMask] = useState(false);
  const strokesRef = useRef<Stroke[]>([]);
  const drawingRef = useRef(false);
  const brushRef = useRef(brushSize);
  brushRef.current = brushSize;

  const redraw = useCallback(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.strokeStyle = 'rgba(233,80,110,0.55)';
    ctx.fillStyle = 'rgba(233,80,110,0.55)';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of strokesRef.current) {
      ctx.lineWidth = s.size;
      if (s.pts.length === 1) {
        ctx.beginPath();
        ctx.arc(s.pts[0].x, s.pts[0].y, s.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(s.pts[0].x, s.pts[0].y);
        for (let i = 1; i < s.pts.length; i++) ctx.lineTo(s.pts[i].x, s.pts[i].y);
        ctx.stroke();
      }
    }
  }, []);

  useEffect(() => { redraw(); }, [displayW, displayH, redraw]);

  const posOf = (e: React.PointerEvent): { x: number; y: number } => {
    const cv = canvasRef.current!;
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (displayW / r.width), y: (e.clientY - r.top) * (displayH / r.height) };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    drawingRef.current = true;
    strokesRef.current.push({ size: brushRef.current, pts: [posOf(e)] });
    redraw();
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drawingRef.current) return;
    const s = strokesRef.current[strokesRef.current.length - 1];
    s.pts.push(posOf(e));
    redraw();
  };
  const onPointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    setHasMask(strokesRef.current.length > 0);
  };

  const clear = useCallback(() => {
    strokesRef.current = [];
    setHasMask(false);
    redraw();
  }, [redraw]);

  /** Export mask ở độ phân giải tự nhiên: nền đen, vùng cọ = trắng. null nếu chưa vẽ. */
  const exportMask = useCallback((natW: number, natH: number): string | null => {
    if (!strokesRef.current.length) return null;
    const c = document.createElement('canvas');
    c.width = natW; c.height = natH;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, natW, natH);
    const sx = natW / displayW;
    const sy = natH / displayH;
    ctx.strokeStyle = '#fff';
    ctx.fillStyle = '#fff';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of strokesRef.current) {
      ctx.lineWidth = s.size * sx;
      if (s.pts.length === 1) {
        ctx.beginPath();
        ctx.arc(s.pts[0].x * sx, s.pts[0].y * sy, (s.size * sx) / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(s.pts[0].x * sx, s.pts[0].y * sy);
        for (let i = 1; i < s.pts.length; i++) ctx.lineTo(s.pts[i].x * sx, s.pts[i].y * sy);
        ctx.stroke();
      }
    }
    return c.toDataURL('image/png');
  }, [displayW, displayH]);

  return { canvasRef, brushSize, setBrushSize, hasMask, clear, exportMask, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerLeave: onPointerUp } };
}
