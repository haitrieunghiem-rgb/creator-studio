/* ============================================================
   Ghép ảnh (Canva) — nướng vùng cắt thành ảnh mới (PNG dataURL).
   Cắt = baked: tạo ảnh nguồn mới đã xén → re-crop nhiều lần vẫn đúng,
   không cần lưu thuộc tính `crop` trên layer.
   ============================================================ */
import type { Box } from './cropGeometry';

function loadImg(src: string, loadError: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => res(el);
    el.onerror = () => rej(new Error(loadError));
    el.src = src;
  });
}

/** Cắt ảnh theo tỉ lệ vùng (0..1) → trả dataURL PNG vùng đã xén. */
export async function cropImageToDataUrl(
  src: string,
  frac: Box,
  errors: { load: string; canvas: string } = {
    load: 'Không tải được ảnh để cắt',
    canvas: 'Không tạo được canvas để cắt',
  },
): Promise<string> {
  const img = await loadImg(src, errors.load);
  const nw = img.naturalWidth || img.width;
  const nh = img.naturalHeight || img.height;
  const sx = Math.round(frac.x * nw);
  const sy = Math.round(frac.y * nh);
  const sw = Math.max(1, Math.round(frac.width * nw));
  const sh = Math.max(1, Math.round(frac.height * nh));
  const c = document.createElement('canvas');
  c.width = sw;
  c.height = sh;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error(errors.canvas);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  return c.toDataURL('image/png');
}
