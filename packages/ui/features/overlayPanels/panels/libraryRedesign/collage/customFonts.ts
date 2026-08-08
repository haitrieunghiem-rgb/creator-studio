/* ============================================================
   Font tùy chỉnh — tải file font từ máy (.ttf/.otf/.woff) vào canvas.
   Dùng FontFace API → document.fonts. Persist {family,dataUrl} qua
   creator.storage để mở lại app vẫn còn (load lại lúc mở editor).
   ============================================================ */
export interface CustomFont {
  family: string;
  dataUrl: string;
}

const STORAGE_KEY = 'collage:fonts';
let loaded: CustomFont[] = [];
let initPromise: Promise<void> | null = null;

type StorageApi = { get?: (k: string) => Promise<unknown>; set?: (k: string, v: unknown) => Promise<unknown> };
function storage(): StorageApi | null {
  return (globalThis as { creator?: { storage?: StorageApi } }).creator?.storage ?? null;
}

async function loadFace(f: CustomFont): Promise<boolean> {
  try {
    const face = new FontFace(f.family, `url(${f.dataUrl})`);
    await face.load();
    (document as unknown as { fonts: { add(x: FontFace): void } }).fonts.add(face);
    return true;
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error('[collage] tải font lỗi:', f.family, e);
    return false;
  }
}

/** Nạp các font đã lưu (gọi khi mở editor). Idempotent. */
export async function ensureCustomFontsLoaded(): Promise<CustomFont[]> {
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const r = await storage()?.get?.(STORAGE_KEY);
        const raw = r as { value?: unknown } | unknown[] | null | undefined;
        const arr = Array.isArray((raw as { value?: unknown })?.value)
          ? (raw as { value: unknown[] }).value
          : Array.isArray(raw) ? raw : [];
        const list = arr.filter((x): x is CustomFont => !!x && typeof (x as CustomFont).family === 'string' && typeof (x as CustomFont).dataUrl === 'string');
        await Promise.all(list.map(loadFace));
        loaded = list;
      } catch {
        loaded = [];
      }
    })();
  }
  await initPromise;
  return loaded;
}

export function listCustomFonts(): CustomFont[] {
  return loaded;
}

function sanitizeFamily(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').replace(/[^\w\s-]/g, ' ').replace(/\s+/g, ' ').trim() || 'Font';
}

function readAsDataUrl(file: File, readError: string): Promise<string> {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = () => rej(new Error(readError));
    fr.readAsDataURL(file);
  });
}

/** Tải 1 file font từ máy → trả về family đã đăng ký (đã nạp xong). */
export async function addCustomFontFromFile(
  file: File,
  errors: { read: string; invalid: string } = {
    read: 'Không đọc được file font',
    invalid: 'Font không hợp lệ hoặc không nạp được',
  },
): Promise<string> {
  const dataUrl = await readAsDataUrl(file, errors.read);
  let family = sanitizeFamily(file.name);
  const taken = new Set(loaded.map((f) => f.family));
  if (taken.has(family)) {
    let i = 2;
    while (taken.has(`${family} ${i}`)) i += 1;
    family = `${family} ${i}`;
  }
  const font: CustomFont = { family, dataUrl };
  const ok = await loadFace(font);
  if (!ok) throw new Error(errors.invalid);
  loaded = [...loaded, font];
  try { await storage()?.set?.(STORAGE_KEY, loaded); } catch { /* không persist được vẫn dùng trong phiên */ }
  return family;
}
