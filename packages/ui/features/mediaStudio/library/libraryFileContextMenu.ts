import type { ContextMenuItem } from '@ui/components/contextMenu';
import type { LibraryEntry } from './useCreatorLibrary';
import { copyFilePath, copyFolderPath } from './libraryPathClipboard';

export function buildLibraryMediaContextMenuItems(
  entry: LibraryEntry,
  extra?: ContextMenuItem[],
  labels?: {
    copyFilePath: string;
    copyImageFolderPath: string;
    copyVideoFolderPath: string;
  },
): ContextMenuItem[] {
  // 12/06: MỌI loại file đều có menu (trước đây non-media trả rỗng → chuột phải
  // vào tài liệu/âm thanh "không có gì").
  const items: ContextMenuItem[] = [
    {
      label: labels?.copyFilePath ?? 'Sao chép đường dẫn file',
      icon: 'Copy',
      onClick: () => { void copyFilePath(entry.path); },
    },
  ];

  if (entry.isImage || entry.isVideo) {
    const kind = entry.isImage ? 'image' : 'video';
    items.push({
      label: kind === 'image'
        ? (labels?.copyImageFolderPath ?? 'Sao chép đường dẫn thư mục ảnh')
        : (labels?.copyVideoFolderPath ?? 'Sao chép đường dẫn thư mục video'),
      icon: 'Folder',
      onClick: () => { void copyFolderPath(entry.path, kind); },
    });
  }

  if (extra?.length) {
    items.push({ separator: true }, ...extra);
  }
  return items;
}
