import type { CreatorProject, WorkspaceId } from './contracts';

export function workspaceForProject(project: CreatorProject): WorkspaceId {
  return project.directorPlan?.status === 'needs-clarification' ? 'script' : 'library';
}
