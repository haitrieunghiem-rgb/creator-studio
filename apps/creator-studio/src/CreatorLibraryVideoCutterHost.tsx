import type { CreatorProject, VideoTrimInput } from './contracts';
import { creatorHost } from './creatorHost';
import { CreatorVideoCutter } from './CreatorVideoCutter';
import type { CreatorLibraryViewItem } from './creatorLibraryViewModel';

function belongsToProject(project: CreatorProject | null, item: CreatorLibraryViewItem): boolean {
  if (!project) return false;
  if (item.catalogKind === 'source') return project.assets.some((asset) => asset.id === item.sourceAssetId);
  if (item.catalogKind === 'export') return project.exportRecords.some((record) => record.path === item.path);
  return false;
}

export function CreatorLibraryVideoCutterHost({
  project,
  item,
  libraryRoot,
  scanLibrary,
  onClose,
}: {
  project: CreatorProject | null;
  item: CreatorLibraryViewItem;
  libraryRoot: string;
  scanLibrary: () => Promise<void>;
  onClose: () => void;
}) {
  const projectOwned = belongsToProject(project, item);
  const trimContext = projectOwned && project
    ? project
    : { id: 'shared-library', updatedAtMs: 0 };
  const trim = projectOwned
    ? creatorHost.trimVideo
    : (input: VideoTrimInput) => creatorHost.trimSharedLibraryVideo({
        root: libraryRoot,
        sourcePath: input.sourcePath,
        startSec: input.startSec,
        endSec: input.endSec,
        outputFormat: input.outputFormat,
        customName: input.customName,
        outputDirectory: input.outputDirectory,
      });

  return (
    <CreatorVideoCutter
      project={trimContext}
      item={item}
      onTrim={trim}
      onClose={onClose}
      onSaved={async () => {
        if (libraryRoot) await scanLibrary();
        onClose();
      }}
    />
  );
}
