import { useEffect } from 'react';
import type { WorkspaceId } from './contracts';

export function CreatorWorkspaceReadySignal({
  workspace,
  onReady,
}: {
  workspace: WorkspaceId;
  onReady(workspace: WorkspaceId): void;
}) {
  useEffect(() => {
    onReady(workspace);
  }, [onReady, workspace]);
  return null;
}
