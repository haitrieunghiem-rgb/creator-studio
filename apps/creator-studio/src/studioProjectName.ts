import type { TProject } from '@v3/project/types';
import { storageService } from '@v3/services/storage/service';
import type { CreatorProject } from './contracts';

function hasScript(project: CreatorProject): boolean {
  return Boolean(
    project.script.trim()
    || project.directorPlan?.scriptDraft.trim()
    || project.scriptDocument?.scenes.some((scene) => scene.narration.trim()),
  );
}

export function creatorStudioProjectName(
  project: CreatorProject,
  fallback: string,
): string {
  const scriptName = project.name.trim();
  return hasScript(project) && scriptName ? scriptName : fallback;
}

export async function syncStoredStudioProjectName(
  project: TProject,
  name: string,
): Promise<void> {
  if (project.metadata.name === name) return;
  await storageService.saveProject({
    project: { ...project, metadata: { ...project.metadata, name } },
  });
}
