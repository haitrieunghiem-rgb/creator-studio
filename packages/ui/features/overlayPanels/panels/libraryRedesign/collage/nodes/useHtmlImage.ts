import { useEffect, useState } from 'react';

/** Nạp HTMLImageElement từ dataURL/URL cho Konva.Image. */
export function useHtmlImage(src: string | undefined): HTMLImageElement | null {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) { setImg(null); return; }
    let alive = true;
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => { if (alive) setImg(el); };
    el.onerror = () => { if (alive) setImg(null); };
    el.src = src;
    return () => { alive = false; };
  }, [src]);
  return img;
}
