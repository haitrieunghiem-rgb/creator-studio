import type { LibraryEntry } from '@ui/features/mediaStudio/library/useCreatorLibrary';
import type { CreatorLibraryViewItem } from './creatorLibraryViewModel';

export function toLibraryEntry(item: CreatorLibraryViewItem): LibraryEntry {
  return {
    path: item.path,
    name: item.name,
    ext: item.name.includes('.') ? `.${item.name.split('.').pop()}` : '',
    size: item.sizeBytes,
    sizeBytes: item.sizeBytes,
    mtime: item.createdAtMs,
    isImage: item.mediaKind === 'image',
    isVideo: item.mediaKind === 'video',
  };
}
