import { join } from '@tauri-apps/api/path';
import { mkdir } from '@tauri-apps/plugin-fs';

const STORAGE_KEY = 'creator-studio.shared-library-root.v2';
const FAVORITES_STORAGE_KEY = 'creator-studio.shared-library-favorites.v1';
export const SHARED_LIBRARY_ROOT_NAME = 'Creator Library';
export const DEFAULT_SHARED_LIBRARY_ROOT = '';

export function getSharedLibraryRoot(): string {
  const root = localStorage.getItem(STORAGE_KEY)?.trim();
  return root || DEFAULT_SHARED_LIBRARY_ROOT;
}

export function setSharedLibraryRoot(folder: string): string {
  const root = folder.trim();
  if (!root) throw new Error('Hãy chọn thư mục Library');
  localStorage.setItem(STORAGE_KEY, root);
  return root;
}

export function getSharedLibraryFavorites(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(FAVORITES_STORAGE_KEY) ?? '[]');
    return Array.isArray(stored) ? stored.filter((path): path is string => typeof path === 'string') : [];
  } catch {
    return [];
  }
}

export function setSharedLibraryFavorites(paths: string[]): string[] {
  const next = [...new Set(paths)];
  localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export async function createSharedLibrary(parentFolder: string): Promise<string> {
  const parent = parentFolder.trim();
  if (!parent) throw new Error('Hãy chọn thư mục cha cho Creator Library');
  const root = await join(parent, SHARED_LIBRARY_ROOT_NAME);
  await mkdir(await join(root, 'Sources'), { recursive: true });
  return setSharedLibraryRoot(root);
}
