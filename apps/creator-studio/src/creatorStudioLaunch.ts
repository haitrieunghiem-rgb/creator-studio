import { useEffect, useRef } from 'react';
import type { WorkspaceId } from './contracts';
import type { CreatorOpenIntent } from './creatorOpenIntent';

export type CreatorStudioLaunch = {
  workspace?: WorkspaceId;
  panel?: 'director' | 'settings';
  intents?: CreatorOpenIntent[];
};

export function useCreatorStudioLaunch({
  ready,
  launch,
  openWorkspace,
}: {
  ready: boolean;
  launch?: CreatorStudioLaunch;
  openWorkspace: (workspace: WorkspaceId) => Promise<boolean>;
}) {
  const launchRef = useRef(launch);
  const openWorkspaceRef = useRef(openWorkspace);
  openWorkspaceRef.current = openWorkspace;

  useEffect(() => {
    if (!ready || !launchRef.current) return;
    const pending = launchRef.current;
    launchRef.current = undefined;
    void (async () => {
      if (pending.workspace) await openWorkspaceRef.current(pending.workspace);
    })().catch((reason) => console.warn('[CreatorStudio] launch handoff failed:', reason));
  }, [ready]);
}
