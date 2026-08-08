import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import { compositeAiResult } from '@ui/features/overlayPanels/panels/libraryRedesign/collage/aiEdit/maskComposite';

type LibraryPickedFile = {
  path: string;
  name: string;
  isImage: boolean;
};

type LibraryImageEditInput = {
  imageBase64: string;
  mimeType?: string;
  prompt: string;
  maskBase64?: string;
};

type LibraryImageEditResult = {
  dataUrl: string;
  model: string;
};

let activeLibraryRoot = '';

function requireLibraryRoot(): string {
  if (!activeLibraryRoot) throw new Error('Library editor chưa có thư mục đang hoạt động');
  return activeLibraryRoot;
}

function fileName(path: string): string {
  return path.split(/[\\/]/).pop() || 'Ảnh';
}

function imageMime(path: string): string {
  const extension = path.split('.').pop()?.toLocaleLowerCase('vi-VN');
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  if (extension === 'webp') return 'image/webp';
  if (extension === 'gif') return 'image/gif';
  if (extension === 'bmp') return 'image/bmp';
  if (extension === 'avif') return 'image/avif';
  return 'image/png';
}

function bytesToDataUrl(bytes: Uint8Array, mimeType: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không chuyển được dữ liệu ảnh'));
    reader.readAsDataURL(new Blob([copy.buffer], { type: mimeType }));
  });
}

function dataUrlBytes(dataUrl: string): Uint8Array {
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/u.exec(dataUrl);
  if (!match) throw new Error('Editor phải xuất PNG base64 hợp lệ');
  const binary = atob(match[1]);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function encodedHeader(value: string): string {
  return encodeURIComponent(value);
}

export function setCreatorLibraryEditorRoot(root: string | null): void {
  activeLibraryRoot = root?.trim() ?? '';
}

export async function readCreatorLibraryImage(path: string, libraryRoot?: string): Promise<string> {
  const root = libraryRoot?.trim() || requireLibraryRoot();
  const response = await invoke<Uint8Array | number[]>('library_image_read', {
    input: { root, path },
  });
  const bytes = response instanceof Uint8Array ? response : new Uint8Array(response);
  return bytesToDataUrl(bytes, imageMime(path));
}

export async function pickCreatorLibraryImage(): Promise<LibraryPickedFile | null> {
  const selected = await open({
    multiple: false,
    directory: false,
    title: 'Chọn ảnh để thêm vào editor',
    filters: [{ name: 'Ảnh', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'psd'] }],
  });
  if (typeof selected !== 'string') return null;
  return { path: selected, name: fileName(selected), isImage: true };
}

export async function saveCreatorLibraryImage(input: {
  sourcePath: string;
  dataUrl: string;
  ext: string;
  customName?: string;
}): Promise<{ outputPath: string }> {
  if (input.ext.toLocaleLowerCase('vi-VN') !== '.png') {
    throw new Error('Creator Library editor chỉ xuất PNG');
  }
  const root = requireLibraryRoot();
  return invoke('library_edited_image_save', dataUrlBytes(input.dataUrl), {
    headers: {
      'x-creator-library-root': encodedHeader(root),
      'x-creator-library-source': encodedHeader(input.sourcePath),
      'x-creator-library-name': encodedHeader(input.customName?.trim() || 'ghep-anh'),
    },
  });
}

export async function exportCreatorLibraryPsdToPng(path: string): Promise<{ outputPath: string }> {
  if (!path.toLocaleLowerCase('vi-VN').endsWith('.psd')) {
    throw new Error('Chỉ file PSD mới dùng được Xuất PNG');
  }
  const dataUrl = await readCreatorLibraryImage(path);
  return saveCreatorLibraryImage({
    sourcePath: path,
    dataUrl,
    ext: '.png',
    customName: fileName(path).replace(/\.psd$/iu, ''),
  });
}

export async function editCreatorLibraryImage(input: LibraryImageEditInput): Promise<LibraryImageEditResult> {
  const result = await invoke<LibraryImageEditResult>('library_image_edit', { input });
  if (!input.maskBase64) return result;
  return {
    ...result,
    dataUrl: await compositeAiResult(input.imageBase64, result.dataUrl, input.maskBase64),
  };
}
