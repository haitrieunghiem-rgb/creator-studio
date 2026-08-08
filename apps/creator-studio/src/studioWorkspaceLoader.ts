import type { ComponentType } from 'react';
import type { CreatorProject } from './contracts';

type StudioWorkspaceProps = {
  project: CreatorProject;
  onProjectCommitted: (project: CreatorProject) => void;
  directorOpen?: boolean;
  onToggleDirector?: () => void;
  openRevisionId?: string | null;
  openDirectorPlan?: boolean;
  projects?: CreatorProject[];
  onOpenRevision?: (creatorProjectId: string, revisionId: string) => void | Promise<void>;
};

let studioWorkspacePromise: Promise<{ default: ComponentType<StudioWorkspaceProps> }> | null = null;

export function loadStudioWorkspace(): Promise<{ default: ComponentType<StudioWorkspaceProps> }> {
  studioWorkspacePromise ??= import('./StudioWorkspace').then(({ StudioWorkspace }) => ({
    default: StudioWorkspace,
  }));
  return studioWorkspacePromise;
}

export function preloadStudioWorkspace(): void {
  void loadStudioWorkspace();
}
