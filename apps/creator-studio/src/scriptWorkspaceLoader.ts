import type { ComponentType } from 'react';
import type { CreatorScriptWorkspaceProps } from './CreatorScriptWorkspace';

let scriptWorkspacePromise: Promise<{
  default: ComponentType<CreatorScriptWorkspaceProps>;
}> | null = null;

export function loadCreatorScriptWorkspace(): Promise<{
  default: ComponentType<CreatorScriptWorkspaceProps>;
}> {
  scriptWorkspacePromise ??= import('./CreatorScriptWorkspace').then(({ CreatorScriptWorkspace }) => ({
    default: CreatorScriptWorkspace,
  }));
  return scriptWorkspacePromise;
}

export function preloadCreatorScriptWorkspace(): void {
  void loadCreatorScriptWorkspace();
}
