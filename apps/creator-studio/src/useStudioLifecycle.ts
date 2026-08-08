import { useCallback, useEffect, useRef, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type { CreatorProject, WorkspaceId } from './contracts';

export async function flushAndDestroyStudio(): Promise<void> {
  const { flushAndDestroyStudioRuntime } = await import('./studioRuntimeLifecycle');
  await flushAndDestroyStudioRuntime();
}

export function useStudioLifecycle({
  workspace,
  setWorkspace,
  setActiveProject,
  flushCreatorProject,
  waitForCreatorOperations,
  onCreateNew,
}: {
  workspace: WorkspaceId;
  setWorkspace: (workspace: WorkspaceId) => void;
  setActiveProject: (project: CreatorProject) => void;
  flushCreatorProject: () => Promise<void>;
  waitForCreatorOperations: () => Promise<void>;
  onCreateNew: () => void;
}) {
  const transitioning = useRef(false);
  const workspaceRef = useRef(workspace);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  workspaceRef.current = workspace;

  const afterFlush = useCallback(async (action: () => void): Promise<boolean> => {
    if (transitioning.current) return false;
    transitioning.current = true;
    setBusy(true);
    setError('');
    try {
      await waitForCreatorOperations();
      await flushCreatorProject();
      if (workspaceRef.current === 'studio') await flushAndDestroyStudio();
      action();
      return true;
    } catch (reason) {
      setError(`Không thể lưu project trước khi chuyển màn hình: ${reason instanceof Error ? reason.message : String(reason)}`);
      return false;
    } finally {
      transitioning.current = false;
      setBusy(false);
    }
  }, [flushCreatorProject, waitForCreatorOperations]);

  const selectWorkspace = useCallback((next: WorkspaceId): Promise<boolean> => {
    if (next === workspaceRef.current) return Promise.resolve(true);
    return afterFlush(() => setWorkspace(next));
  }, [afterFlush, setWorkspace]);

  const selectProject = useCallback((next: CreatorProject): Promise<boolean> => (
    afterFlush(() => setActiveProject(next))
  ), [afterFlush, setActiveProject]);

  const createNew = useCallback((): Promise<boolean> => afterFlush(onCreateNew), [afterFlush, onCreateNew]);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    let closing = false;
    const appWindow = getCurrentWindow();
    void appWindow.onCloseRequested(async (event) => {
      event.preventDefault();
      if (closing) return;
      closing = true;
      try {
        await waitForCreatorOperations();
        await flushCreatorProject();
        if (workspaceRef.current === 'studio') await flushAndDestroyStudio();
        await appWindow.destroy();
      } catch (reason) {
        closing = false;
        setError(`Không thể lưu project trước khi đóng app: ${reason instanceof Error ? reason.message : String(reason)}`);
      }
    }).then((off) => {
      if (disposed) off();
      else unlisten = off;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [flushCreatorProject, waitForCreatorOperations]);

  return {
    busy,
    error,
    selectWorkspace,
    selectProject,
    createNew,
  };
}
