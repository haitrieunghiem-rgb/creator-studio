/* Ghép ảnh theo mask (mask: nền đen, vùng cần xử lý = trắng).
   - eraseInMask: xoá alpha trong vùng (tẩy nền sót thủ công).
   - restoreInMask: khôi phục pixel gốc trong vùng (sửa chỗ bị ăn nhầm).
   - compositeAiResult: chỉ lấy vùng mask từ kết quả AI, ngoài mask giữ pixel gốc
     → "chỉ sửa vùng chọn + giữ nguyên chất lượng phần còn lại".
   Tất cả ở độ phân giải tự nhiên của ảnh gốc. */

function loadImg(src: string, loadError: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error(loadError));
    i.src = src;
  });
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

async function maskData(maskDataUrl: string, w: number, h: number, loadError: string): Promise<Uint8ClampedArray> {
  const mask = await loadImg(maskDataUrl, loadError);
  const mc = makeCanvas(w, h);
  const mctx = mc.getContext('2d')!;
  mctx.drawImage(mask, 0, 0, w, h);
  return mctx.getImageData(0, 0, w, h).data;
}

export async function eraseInMask(src: string, maskDataUrl: string, loadError = 'Không tải được ảnh để ghép'): Promise<string> {
  const img = await loadImg(src, loadError);
  const w = img.naturalWidth, h = img.naturalHeight;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const md = await maskData(maskDataUrl, w, h, loadError);
  const id = ctx.getImageData(0, 0, w, h);
  const d = id.data;
  for (let i = 0; i < w * h; i++) if (md[i * 4] > 128) d[i * 4 + 3] = 0;
  ctx.putImageData(id, 0, 0);
  return c.toDataURL('image/png');
}

export async function restoreInMask(working: string, originalSrc: string, maskDataUrl: string, loadError = 'Không tải được ảnh để ghép'): Promise<string> {
  const [wi, oi] = await Promise.all([loadImg(working, loadError), loadImg(originalSrc, loadError)]);
  const w = wi.naturalWidth, h = wi.naturalHeight;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(wi, 0, 0);
  const oc = makeCanvas(w, h);
  const octx = oc.getContext('2d')!;
  octx.drawImage(oi, 0, 0, w, h);
  const od = octx.getImageData(0, 0, w, h).data;
  const md = await maskData(maskDataUrl, w, h, loadError);
  const id = ctx.getImageData(0, 0, w, h);
  const d = id.data;
  for (let i = 0; i < w * h; i++) {
    if (md[i * 4] > 128) {
      d[i * 4] = od[i * 4]; d[i * 4 + 1] = od[i * 4 + 1]; d[i * 4 + 2] = od[i * 4 + 2]; d[i * 4 + 3] = od[i * 4 + 3];
    }
  }
  ctx.putImageData(id, 0, 0);
  return c.toDataURL('image/png');
}

export async function compositeAiResult(baseSrc: string, resultDataUrl: string, maskDataUrl: string | null, loadError = 'Không tải được ảnh để ghép'): Promise<string> {
  const base = await loadImg(baseSrc, loadError);
  const w = base.naturalWidth, h = base.naturalHeight;
  const result = await loadImg(resultDataUrl, loadError);
  const rc = makeCanvas(w, h);
  const rctx = rc.getContext('2d')!;
  rctx.drawImage(result, 0, 0, w, h); // resize kết quả về đúng cỡ gốc
  if (!maskDataUrl) return rc.toDataURL('image/png'); // sửa toàn ảnh (không mask)

  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(base, 0, 0);
  const rd = rctx.getImageData(0, 0, w, h).data;
  const md = await maskData(maskDataUrl, w, h, loadError);
  const id = ctx.getImageData(0, 0, w, h);
  const d = id.data;
  for (let i = 0; i < w * h; i++) {
    if (md[i * 4] > 128) {
      d[i * 4] = rd[i * 4]; d[i * 4 + 1] = rd[i * 4 + 1]; d[i * 4 + 2] = rd[i * 4 + 2]; d[i * 4 + 3] = rd[i * 4 + 3];
    }
  }
  ctx.putImageData(id, 0, 0);
  return c.toDataURL('image/png');
}
