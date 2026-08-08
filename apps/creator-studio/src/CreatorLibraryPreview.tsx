import { useMemo } from 'react';
import { Quicklook } from '@ui/features/overlayPanels/panels/libraryRedesign/Quicklook';
import { CreatorFileViewer } from './CreatorFileViewer';
import { toLibraryEntry } from './creatorLibraryEntry';
import type { CreatorFileItem, CreatorFilesIntent } from './creatorOpenIntent';
import type { CreatorLibraryViewItem } from './creatorLibraryViewModel';
import { SHARED_LIBRARY_ROOT_NAME } from './sharedLibrary';
import { libraryAssetUrl } from './studioHost';

const getFileUrl = async (path: string) => libraryAssetUrl(path);
const MAX_VIEWER_ITEMS = 300;

function viewerKind(item: CreatorLibraryViewItem): CreatorFileItem['kind'] {
  if (item.mediaKind === 'image' || item.mediaKind === 'video' || item.mediaKind === 'audio') {
    return item.mediaKind;
  }
  return 'document';
}

export function CreatorLibraryPreview({
  item,
  items,
  onClose,
  onOpen,
  onReveal,
}: {
  item: CreatorLibraryViewItem;
  items: CreatorLibraryViewItem[];
  onClose: () => void;
  onOpen: (item: CreatorLibraryViewItem) => void;
  onReveal: (path: string) => void | Promise<void>;
}) {
  const intent = useMemo<CreatorFilesIntent>(() => {
    const documentItems = items.filter((candidate) => candidate.mediaKind === 'other');
    const selectedIndex = documentItems.findIndex((candidate) => candidate.id === item.id);
    const source = selectedIndex >= 0 ? documentItems : [item];
    const sourceIndex = selectedIndex >= 0 ? selectedIndex : 0;
    const start = Math.max(0, Math.min(
      sourceIndex - Math.floor(MAX_VIEWER_ITEMS / 2),
      source.length - MAX_VIEWER_ITEMS,
    ));
    const candidates = source.slice(start, start + MAX_VIEWER_ITEMS);
    return {
      kind: 'files',
      index: sourceIndex - start,
      items: candidates.map((candidate) => ({
        path: candidate.path,
        name: candidate.name,
        kind: viewerKind(candidate),
        sizeBytes: candidate.sizeBytes ?? 0,
        modifiedAtMs: candidate.createdAtMs ?? 0,
      })),
    };
  }, [item, items]);

  if (item.mediaKind === 'other') {
    return <CreatorFileViewer intent={intent} onClose={onClose} onReveal={onReveal} />;
  }
  return (
    <Quicklook
      entry={toLibraryEntry(item)}
      folderLabel={SHARED_LIBRARY_ROOT_NAME}
      getFileUrl={getFileUrl}
      openLabel={item.mediaKind === 'image' || item.mediaKind === 'video' ? 'Chỉnh sửa' : undefined}
      onClose={onClose}
      onOpen={() => { onClose(); onOpen(item); }}
    />
  );
}
