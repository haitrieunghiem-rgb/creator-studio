import type { TProjectMetadata } from '@v3/project/types';
import { edlToV3Project } from '@v3/services/edlToV3Project';
import { storageService } from '@v3/services/storage/service';
import type { CreatorProject } from './contracts';
import { creatorStudioProjectName } from './studioProjectName';

export type StudioRevision = Pick<TProjectMetadata, 'id' | 'name' | 'createdAt' | 'updatedAt'>;
export type StudioBuild = StudioRevision & {
  creatorProjectId: string;
  creatorProjectName: string;
};

type CreatorProjectIdentity = { id: string; name: string };

export function filterCreatorStudioRevisions(
  metadata: TProjectMetadata[],
  creatorProjectId: string,
): StudioRevision[] {
  const prefix = `creator-${creatorProjectId}-`;
  return metadata
    .filter((project) => project.id.startsWith(prefix))
    .map(({ id, name, createdAt, updatedAt }) => ({ id, name, createdAt, updatedAt }))
    .sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime());
}

export async function listCreatorStudioRevisions(
  creatorProjectId: string,
): Promise<StudioRevision[]> {
  return filterCreatorStudioRevisions(
    await storageService.loadAllProjectsMetadata(),
    creatorProjectId,
  );
}

export async function createCreatorStudioRevision(
  project: CreatorProject,
): Promise<StudioRevision> {
  const name = creatorStudioProjectName(project, 'Bản dựng mới');
  const timeline = edlToV3Project({
    ratio: project.outputSpec.aspectRatio,
    totalDurationSec: 0,
    scenes: [],
  }, name).project;
  const now = new Date();
  const revision: StudioRevision = {
    id: `creator-${project.id}-manual-${crypto.randomUUID()}`,
    name,
    createdAt: now,
    updatedAt: now,
  };
  await storageService.saveProject({
    project: {
      ...timeline,
      metadata: { ...timeline.metadata, ...revision },
    },
  });
  return revision;
}

export function filterCreatorStudioBuilds(
  metadata: TProjectMetadata[],
  projects: CreatorProjectIdentity[],
): StudioBuild[] {
  const candidates = [...projects].sort((left, right) => right.id.length - left.id.length);
  return metadata.flatMap((revision) => {
    const parent = candidates.find((project) => revision.id.startsWith(`creator-${project.id}-`));
    return parent ? [{
      id: revision.id,
      name: revision.name,
      createdAt: revision.createdAt,
      updatedAt: revision.updatedAt,
      creatorProjectId: parent.id,
      creatorProjectName: parent.name,
    }] : [];
  }).sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime());
}

export async function listCreatorStudioBuilds(
  projects: CreatorProjectIdentity[],
): Promise<StudioBuild[]> {
  return filterCreatorStudioBuilds(
    await storageService.loadAllProjectsMetadata(),
    projects,
  );
}

export async function deleteCreatorStudioBuild(id: string): Promise<void> {
  await Promise.all([
    storageService.deleteProjectMedia({ projectId: id }),
    storageService.deleteProject({ id }),
  ]);
}

export async function deleteCreatorStudioRevisions(creatorProjectId: string): Promise<void> {
  const revisions = await listCreatorStudioRevisions(creatorProjectId);
  await Promise.all(revisions.map((revision) => deleteCreatorStudioBuild(revision.id)));
}
