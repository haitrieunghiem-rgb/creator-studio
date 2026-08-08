import { MAX_IMAGE_EDGE } from './presets';

function loadImg(src: string, loadError: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => res(el);
    el.onerror = () => rej(new Error(loadError));
    el.src = src;
  });
}

/** Nạp ảnh từ dataURL, giảm cỡ nếu cạnh dài > MAX_IMAGE_EDGE (giữ stage nhẹ). */
export async function loadAndPrepImage(
  dataUrl: string,
  loadError = 'Không tải được ảnh',
): Promise<{ src: string; w: number; h: number }> {
  const img = await loadImg(dataUrl, loadError);
  const nw = img.naturalWidth || img.width;
  const nh = img.naturalHeight || img.height;
  const longest = Math.max(nw, nh);
  if (longest <= MAX_IMAGE_EDGE) return { src: dataUrl, w: nw, h: nh };
  const scale = MAX_IMAGE_EDGE / longest;
  const w = Math.round(nw * scale);
  const h = Math.round(nh * scale);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return { src: dataUrl, w: nw, h: nh };
  ctx.drawImage(img, 0, 0, w, h);
  return { src: c.toDataURL('image/png'), w, h };
}
