/** Sao chép đường dẫn file/thư mục — dùng chung Thư viện + dialog sửa ảnh/cắt video. */
import i18n from '@core/i18n';

export function parentDir(filePath: string): string {
  const normalized = String(filePath || '').replace(/\\/g, '/');
  const idx = normalized.lastIndexOf('/');
  if (idx <= 0) return normalized;
  return normalized.slice(0, idx);
}

function getCreatorApi(): { clipboard?: { writeText?: (t: string) => Promise<unknown> }; ui?: { toast?: (m: string, k?: string) => void } } | null {
  return (globalThis as { creator?: { clipboard?: { writeText?: (t: string) => Promise<unknown> }; ui?: { toast?: (m: string, k?: string) => void } } }).creator ?? null;
}

export async function copyTextToClipboard(text: string, successMessage?: string): Promise<boolean> {
  const value = String(text || '').trim();
  if (!value) return false;
  const api = getCreatorApi();
  try {
    if (api?.clipboard?.writeText) {
      await api.clipboard.writeText(value);
    } else {
      await navigator.clipboard.writeText(value);
    }
    if (successMessage) api?.ui?.toast?.(successMessage, 'success');
    return true;
  } catch {
    api?.ui?.toast?.(i18n.t('libraryPanel.clipboard.failed'), 'error');
    return false;
  }
}

export async function copyFilePath(filePath: string): Promise<boolean> {
  return copyTextToClipboard(filePath, i18n.t('libraryPanel.clipboard.copiedFile'));
}

export async function copyFolderPath(filePath: string, kind: 'image' | 'video'): Promise<boolean> {
  const folder = parentDir(filePath);
  const label = i18n.t(kind === 'image'
    ? 'libraryPanel.clipboard.copiedImageFolder'
    : 'libraryPanel.clipboard.copiedVideoFolder');
  return copyTextToClipboard(folder, label);
}
