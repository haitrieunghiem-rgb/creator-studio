import { useCallback } from 'react';
import { ContextMenu, useContextMenu } from '@ui/components/contextMenu';
import { buildLibraryMediaContextMenuItems } from '@ui/features/mediaStudio/library/libraryFileContextMenu';
import type { LibraryEntry } from '@ui/features/mediaStudio/library/useCreatorLibrary';
import { LibraryConfirmDialog } from '@ui/features/overlayPanels/panels/libraryRedesign/LibraryConfirmDialog';
import { useLibraryConfirm } from '@ui/features/overlayPanels/panels/libraryRedesign/useLibraryConfirm';
import type { CreatorLibraryViewItem } from './creatorLibraryViewModel';

function asLibraryEntry(item: CreatorLibraryViewItem): LibraryEntry {
  return {
    path: item.path,
    name: item.name,
    ext: item.name.includes('.') ? `.${item.name.split('.').pop()}` : '',
    size: item.sizeBytes,
    sizeBytes: item.sizeBytes,
    isImage: item.mediaKind === 'image',
    isVideo: item.mediaKind === 'video',
  };
}

export function useCreatorLibraryContextMenu({
  sharedCatalog,
  selectedIds,
  selectedItems,
  onSelect,
  onReveal,
  onOpenExternal,
  onEditImages,
  onTrimVideo,
  onExportPsd,
  onTrash,
  onError,
}: {
  sharedCatalog: boolean;
  selectedIds: Set<string>;
  selectedItems: CreatorLibraryViewItem[];
  onSelect: (item: CreatorLibraryViewItem) => void;
  onReveal: (path: string) => void | Promise<void>;
  onOpenExternal: (item: CreatorLibraryViewItem) => void | Promise<void>;
  onEditImages: (items: CreatorLibraryViewItem[]) => void;
  onTrimVideo: (item: CreatorLibraryViewItem) => void;
  onExportPsd: (item: CreatorLibraryViewItem) => Promise<unknown>;
  onTrash: (items: CreatorLibraryViewItem[]) => void | Promise<void>;
  onError: (message: string) => void;
}) {
  const menu = useContextMenu();
  const { confirmState, askConfirm, closeConfirm } = useLibraryConfirm();
  const open = useCallback((event: React.MouseEvent, item: CreatorLibraryViewItem) => {
    event.preventDefault();
    event.stopPropagation();
    onSelect(item);
    const selectedImages = selectedItems.filter((entry) => entry.mediaKind === 'image');
    const imageTargets = selectedIds.has(item.id) && selectedImages.length > 1 ? selectedImages : [item];
    const tail: Parameters<typeof buildLibraryMediaContextMenuItems>[1] = [
      { label: 'Hiện trong Explorer', icon: 'FolderOpen', onClick: () => { void onReveal(item.path); } },
      { label: 'Mở bằng app mặc định', icon: 'ExternalLink', onClick: () => { void onOpenExternal(item); } },
    ];
    if (item.mediaKind === 'image') {
      tail.push({ label: 'Sửa / Ghép ảnh', icon: 'Edit', onClick: () => onEditImages(imageTargets) });
    }
    if (item.mediaKind === 'video') {
      tail.push({ label: 'Cắt video', icon: 'Scissors', onClick: () => onTrimVideo(item) });
    }
    if (item.name.toLocaleLowerCase('vi-VN').endsWith('.psd')) {
      tail.push({
        label: 'Xuất PNG', icon: 'Download',
        onClick: () => { void onExportPsd(item).catch((reason) => onError(reason instanceof Error ? reason.message : String(reason))); },
      });
    }
    if (sharedCatalog) {
      tail.push({
        label: 'Xoá', icon: 'Trash2', danger: true,
        onClick: () => { void askConfirm({ title: 'Chuyển vào thùng rác', message: `Chuyển “${item.name}” vào .creator-trash?`, confirmText: 'Chuyển', danger: true }).then((ok) => { if (ok) void onTrash([item]); }); },
      });
    }
    menu.open(event.clientX, event.clientY, buildLibraryMediaContextMenuItems(asLibraryEntry(item), tail));
  }, [askConfirm, menu, onEditImages, onError, onExportPsd, onOpenExternal, onReveal, onSelect, onTrash, onTrimVideo, selectedIds, selectedItems, sharedCatalog]);

  const portals = (
    <>
      <ContextMenu state={menu.state} onClose={menu.close} />
      <LibraryConfirmDialog
        state={confirmState}
        theme="dark"
        onCancel={() => closeConfirm(false)}
        onConfirm={() => closeConfirm(true)}
      />
    </>
  );
  return { open, portals };
}
