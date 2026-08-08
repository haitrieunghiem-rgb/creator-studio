import { convertFileSrc } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import { revealItemInDir } from '@tauri-apps/plugin-opener';
import type {
  CreatorResourceFontEntry,
  CreatorResourceLibraryStatus,
} from './contracts';
import { creatorHost } from './creatorHost';

export async function pickCreatorResourceRoot(): Promise<CreatorResourceLibraryStatus | null> {
  const selected = await open({
    directory: true,
    multiple: false,
    recursive: true,
    title: 'Chọn kho tài nguyên dùng chung',
  });
  if (typeof selected !== 'string') return null;
  return creatorHost.setResourceLibraryRoot(selected);
}

export async function revealCreatorResourceRoot(root: string): Promise<void> {
  await revealItemInDir(root);
}

type StudioFontEntry = CreatorResourceFontEntry & { fileUrl: string };

function studioFontEntry(entry: CreatorResourceFontEntry): StudioFontEntry {
  return { ...entry, fileUrl: convertFileSrc(entry.filePath) };
}

export async function listCreatorResourceFonts(): Promise<{
  success: boolean;
  entries: StudioFontEntry[];
}> {
  const result = await creatorHost.listResourceFonts();
  return { success: result.success, entries: result.entries.map(studioFontEntry) };
}

export async function importCreatorResourceFonts(): Promise<{
  success: boolean;
  canceled?: boolean;
  added?: StudioFontEntry[];
  errors?: string[];
}> {
  const selected = await open({
    multiple: true,
    title: 'Chọn font cho Creator Studio',
    filters: [{ name: 'Font', extensions: ['ttf', 'otf', 'woff', 'woff2'] }],
  });
  const paths = Array.isArray(selected) ? selected : typeof selected === 'string' ? [selected] : [];
  if (paths.length === 0) return { success: false, canceled: true };
  const result = await creatorHost.importResourceFonts(paths);
  return {
    success: result.success,
    added: result.added.map(studioFontEntry),
    errors: result.errors,
  };
}
