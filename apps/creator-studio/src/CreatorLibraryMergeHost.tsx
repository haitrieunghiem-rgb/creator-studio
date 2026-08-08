import { MergeView } from '@ui/features/overlayPanels/panels/libraryRedesign/viewers/MergeView';
import type { LibraryEntry } from '@ui/features/mediaStudio/library/useCreatorLibrary';
import type { CreatorProject } from './contracts';
import { creatorHost } from './creatorHost';
import type { CreatorLibraryViewItem } from './creatorLibraryViewModel';

function toLibraryEntry(item: CreatorLibraryViewItem): LibraryEntry {
  return {
    path: item.path,
    name: item.name,
    ext: item.name.includes('.') ? `.${item.name.split('.').pop()}` : '',
    size: item.sizeBytes,
    sizeBytes: item.sizeBytes,
    mtime: item.createdAtMs,
    isImage: false,
    isVideo: true,
  };
}

export function CreatorLibraryMergeHost({
  project,
  sharedCatalog,
  libraryRoot,
  items,
  scanLibrary,
  onClose,
  onDone,
}: {
  project: CreatorProject | null;
  sharedCatalog: boolean;
  libraryRoot: string;
  items: CreatorLibraryViewItem[];
  scanLibrary: () => Promise<void>;
  onClose: () => void;
  onDone: () => void;
}) {
  const sourceIdsByPath = new Map(items.map((item) => [item.path, item.sourceAssetId]));
  const merge = async (sourcePaths: string[]) => {
    if (sharedCatalog) {
      await creatorHost.concatSharedLibraryVideos({ root: libraryRoot, sourcePaths });
    } else {
      if (!project) throw new Error('Project không còn khả dụng để ghép video');
      const assetIds = sourcePaths.map((path) => {
        const assetId = sourceIdsByPath.get(path);
        if (!assetId) throw new Error('Video không còn thuộc catalog project');
        return assetId;
      });
      await creatorHost.runLibraryMediaOperation({
        projectId: project.id,
        expectedUpdatedAtMs: project.updatedAtMs,
        assetIds,
        mode: 'concat',
      });
    }
    await scanLibrary();
  };

  return (
    <MergeView
      list={items.map(toLibraryEntry)}
      onClose={onClose}
      onDone={onDone}
      onMerge={merge}
    />
  );
}
