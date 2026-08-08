import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import type { CreatorProject, WorkspaceId } from './contracts';
import {
  startCreatorOpenIntentBridge,
  type CreatorFilesIntent,
  type CreatorOpenIntent,
} from './creatorOpenIntent';

export function useCreatorStudioOpenIntents({
  ready,
  initialIntents,
  project,
  committedWorkspace,
  transitionWorkspace,
  setFilesToView,
}: {
  ready: boolean;
  initialIntents?: CreatorOpenIntent[];
  project: CreatorProject | null;
  committedWorkspace: WorkspaceId | null;
  transitionWorkspace(workspace: WorkspaceId, explainBlockedStudio?: boolean): Promise<boolean>;
  setFilesToView: Dispatch<SetStateAction<CreatorFilesIntent | null>>;
}): void {
  const initialIntentsRef = useRef(initialIntents);
  const projectRef = useRef(project);
  const committedWorkspaceRef = useRef(committedWorkspace);
  const commitWaitersRef = useRef<Array<{ workspace: WorkspaceId; resolve(): void }>>([]);
  projectRef.current = project;
  committedWorkspaceRef.current = committedWorkspace;

  useEffect(() => {
    if (!committedWorkspace) return;
    const ready = commitWaitersRef.current.filter(
      (waiter) => waiter.workspace === committedWorkspace,
    );
    commitWaitersRef.current = commitWaitersRef.current.filter(
      (waiter) => waiter.workspace !== committedWorkspace,
    );
    for (const waiter of ready) waiter.resolve();
  }, [committedWorkspace]);

  useEffect(() => {
    if (!ready) return undefined;
    let cancelled = false;
    const waitForCommit = (workspace: WorkspaceId): Promise<void> => {
      if (committedWorkspaceRef.current === workspace) return Promise.resolve();
      return new Promise((resolve) => {
        commitWaitersRef.current.push({ workspace, resolve });
      });
    };
    const handleIntent = async (intent: CreatorOpenIntent) => {
      if (cancelled) return;
      if (intent.kind === 'files') {
        const opened = await transitionWorkspace('library');
        if (opened) await waitForCommit('library');
        if (!cancelled && opened) setFilesToView(intent);
        return !cancelled && opened ? 'library' : undefined;
      }
      const actualWorkspace = intent.workspace === 'studio' && !projectRef.current
        ? 'script'
        : intent.workspace;
      const opened = await transitionWorkspace(intent.workspace, true);
      if (opened) await waitForCommit(actualWorkspace);
      if (!cancelled && opened) setFilesToView(null);
      return !cancelled && opened ? actualWorkspace : undefined;
    };
    let stop: (() => void) | undefined;
    const queued = initialIntentsRef.current;
    initialIntentsRef.current = undefined;
    void startCreatorOpenIntentBridge(handleIntent, undefined, queued)
      .then((cleanup) => {
        if (cancelled) cleanup();
        else stop = cleanup;
      })
      .catch((reason) => console.warn('[CreatorStudio] open intent unavailable:', reason));
    return () => {
      cancelled = true;
      for (const waiter of commitWaitersRef.current.splice(0)) waiter.resolve();
      stop?.();
    };
  }, [ready, setFilesToView, transitionWorkspace]);
}
