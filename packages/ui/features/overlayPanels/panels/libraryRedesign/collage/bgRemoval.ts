/* ============================================================
   Tách nền client-side bằng Transformers.js (Apache-2.0, dep đã có).
   Model mặc định: briaai/RMBG-1.4 (general, ~44MB) — chạy WebGPU,
   fallback WASM. Model nạp lazy 1 lần rồi cache trong tiến trình.
   Pipeline 'background-removal' trả RawImage[] đã gắn alpha.
   ============================================================ */

export type BgRemovalStatus = {
  /** 'loading-model' khi tải model lần đầu, 'processing' khi suy luận. */
  phase: 'loading-model' | 'processing';
  /** 0..1 nếu biết tiến độ tải, undefined nếu không. */
  progress?: number;
  message?: string;
};

export type BgRemovalErrors = {
  readResult: string;
  invalidResult: string;
  noResult: string;
};

const DEFAULT_ERRORS: BgRemovalErrors = {
  readResult: 'Không đọc được kết quả tách nền',
  invalidResult: 'Kết quả tách nền không hợp lệ',
  noResult: 'Tách nền không trả kết quả',
};

const DEFAULT_MODEL = 'briaai/RMBG-1.4';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let pipelinePromise: Promise<any> | null = null;
let loadedDevice: 'webgpu' | 'wasm' | null = null;

function pickDevice(): 'webgpu' | 'wasm' {
  try {
    if (typeof navigator !== 'undefined' && (navigator as unknown as { gpu?: unknown }).gpu) {
      return 'webgpu';
    }
  } catch { /* bỏ qua */ }
  return 'wasm';
}

async function ensurePipeline(
  onStatus?: (s: BgRemovalStatus) => void,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any> {
  if (pipelinePromise) return pipelinePromise;
  const device = pickDevice();
  loadedDevice = device;
  onStatus?.({ phase: 'loading-model', message: `Đang tải model tách nền (${device})…` });
  pipelinePromise = (async () => {
    const mod = await import('@huggingface/transformers');
    const { pipeline, env } = mod as unknown as {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      pipeline: (task: string, model: string, opts?: any) => Promise<any>;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      env: any;
    };
    // Model này tải thẳng từ HF hub vì chưa được bundle trong app
    // (tránh fetch /models/... 404 rồi mới fallback remote).
    try { env.allowLocalModels = false; } catch { /* bỏ qua */ }
    return pipeline('background-removal', DEFAULT_MODEL, {
      device,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      progress_callback: (p: any) => {
        if (p && typeof p.progress === 'number') {
          onStatus?.({ phase: 'loading-model', progress: p.progress / 100, message: 'Đang tải model tách nền…' });
        }
      },
    });
  })().catch((err) => {
    // Cho phép thử lại lần sau nếu tải thất bại.
    pipelinePromise = null;
    loadedDevice = null;
    throw err;
  });
  return pipelinePromise;
}

function blobToDataUrl(blob: Blob, errors: BgRemovalErrors): Promise<string> {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = () => rej(new Error(errors.readResult));
    fr.readAsDataURL(blob);
  });
}

/**
 * RawImage của Transformers.js KHÔNG có toDataURL; toCanvas() trả OffscreenCanvas
 * (chỉ có convertToBlob). Dùng toBlob('image/png') → Blob → dataURL (giữ alpha).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function rawImageToDataUrl(raw: any, errors: BgRemovalErrors): Promise<string> {
  if (raw && typeof raw.toBlob === 'function') {
    const blob: Blob = await raw.toBlob('image/png');
    return blobToDataUrl(blob, errors);
  }
  if (raw && typeof raw.toCanvas === 'function') {
    const c = raw.toCanvas();
    if (c && typeof c.toDataURL === 'function') return c.toDataURL('image/png');
    if (c && typeof c.convertToBlob === 'function') return blobToDataUrl(await c.convertToBlob({ type: 'image/png' }), errors);
  }
  throw new Error(errors.invalidResult);
}

/**
 * Tách nền 1 ảnh. Nhận dataURL/URL, trả dataURL PNG nền trong suốt.
 */
export async function removeImageBackground(
  srcUrl: string,
  onStatus?: (s: BgRemovalStatus) => void,
  errors: BgRemovalErrors = DEFAULT_ERRORS,
): Promise<string> {
  const segmenter = await ensurePipeline(onStatus);
  onStatus?.({ phase: 'processing', message: 'Đang tách nền…' });
  const output = await segmenter(srcUrl);
  const rawImage = Array.isArray(output) ? output[0] : output;
  if (!rawImage) throw new Error(errors.noResult);
  return rawImageToDataUrl(rawImage, errors);
}

export function bgRemovalDevice(): 'webgpu' | 'wasm' | null {
  return loadedDevice;
}
