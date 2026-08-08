/* ============================================================
   Ghép ảnh (Canva) — hình học CẮT ảnh (thuần, test được).
   Mô hình: ảnh hiển thị trên canvas là hộp [x, y, width*scaleX, height*scaleY]
   (rotation = 0 — cắt chỉ hỗ trợ ảnh chưa xoay). Khung cắt nằm trong hộp đó.
   ============================================================ */

export interface Box { x: number; y: number; width: number; height: number; }

/** Đối tượng đủ trường để suy ra hộp hiển thị (ImageLayer thoả). */
export interface ImageTransform {
  x: number; y: number; width: number; height: number; scaleX: number; scaleY: number;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Hộp hiển thị (canvas px) của ảnh khi rotation = 0. */
export function displayedBox(t: ImageTransform): Box {
  return { x: t.x, y: t.y, width: t.width * t.scaleX, height: t.height * t.scaleY };
}

/** Kẹp khung cắt nằm gọn trong hộp ảnh, giữ cạnh tối thiểu `min`. */
export function clampCropToImage(crop: Box, img: Box, min = 12): Box {
  const width = Math.max(min, Math.min(crop.width, img.width));
  const height = Math.max(min, Math.min(crop.height, img.height));
  const x = Math.min(Math.max(crop.x, img.x), img.x + img.width - width);
  const y = Math.min(Math.max(crop.y, img.y), img.y + img.height - height);
  return { x, y, width, height };
}

/**
 * Từ transform ảnh + khung cắt (canvas px) → tỉ lệ vùng cắt trong ảnh (0..1)
 * để nướng lại từ ảnh nguồn, và hộp layer mới (scale về 1).
 */
export function computeCropResult(t: ImageTransform, crop: Box): {
  frac: Box;
  newBox: Box;
} {
  const img = displayedBox(t);
  const x = clamp01((crop.x - img.x) / img.width);
  const y = clamp01((crop.y - img.y) / img.height);
  let width = clamp01(crop.width / img.width);
  let height = clamp01(crop.height / img.height);
  width = Math.min(width, 1 - x);
  height = Math.min(height, 1 - y);
  return {
    frac: { x, y, width, height },
    newBox: { x: crop.x, y: crop.y, width: Math.round(crop.width), height: Math.round(crop.height) },
  };
}
