import type { CreatorProject } from './contracts';
import { creatorHost } from './creatorHost';
import { CreatorLibraryInspector } from './CreatorLibraryInspector';
import type { CreatorLibraryViewItem } from './creatorLibraryViewModel';

export function CreatorLibraryInspectorHost({
  item,
  project,
  sharedCatalog,
  selectedBelongsToProject,
  busy,
  onTrim,
  onOpen,
  onOpenExternal,
  onToggleFavorite,
  onRenameShared,
  onTrashShared,
  onProjectCommitted,
  onClose,
}: {
  item: CreatorLibraryViewItem | null;
  project: CreatorProject | null;
  sharedCatalog: boolean;
  selectedBelongsToProject: boolean;
  busy: boolean;
  onTrim: (item: CreatorLibraryViewItem) => void;
  onOpen: (item: CreatorLibraryViewItem) => void;
  onOpenExternal: (item: CreatorLibraryViewItem) => void | Promise<void>;
  onToggleFavorite: (path: string) => void;
  onRenameShared: (item: CreatorLibraryViewItem, newName: string) => Promise<unknown>;
  onTrashShared: (items: CreatorLibraryViewItem[]) => Promise<unknown>;
  onProjectCommitted?: (project: CreatorProject) => void;
  onClose: () => void;
}) {
  const canMutate = item?.catalogKind === 'source' && (sharedCatalog || selectedBelongsToProject);
  return (
    <CreatorLibraryInspector
      item={item}
      busy={busy}
      onTrim={sharedCatalog || selectedBelongsToProject ? onTrim : undefined}
      onOpen={onOpen}
      onOpenExternal={sharedCatalog ? onOpenExternal : undefined}
      onToggleFavorite={onToggleFavorite}
      onRename={canMutate ? async (target, newName) => {
        if (sharedCatalog) {
          await onRenameShared(target, newName);
          onClose();
          return;
        }
        if (!project || !target.sourceAssetId) throw new Error('Chỉ source media mới đổi tên được');
        const updated = await creatorHost.renameLibraryAsset({
          projectId: project.id,
          expectedUpdatedAtMs: project.updatedAtMs,
          assetId: target.sourceAssetId,
          newName,
        });
        onProjectCommitted?.(updated);
      } : undefined}
      onSoftDelete={canMutate ? async (target) => {
        if (sharedCatalog) {
          await onTrashShared([target]);
          onClose();
          return;
        }
        if (!project || !target.sourceAssetId) throw new Error('Chỉ source media mới xoá được');
        const updated = await creatorHost.softDeleteLibraryAsset({
          projectId: project.id,
          expectedUpdatedAtMs: project.updatedAtMs,
          assetId: target.sourceAssetId,
        });
        onProjectCommitted?.(updated);
        onClose();
      } : undefined}
      onClose={onClose}
    />
  );
}
