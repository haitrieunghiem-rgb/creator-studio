import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { CreatorProject, WorkspaceId } from './contracts';
import { clearCreatorActiveChatIfContextChanged } from './creatorChatScope';
import { errorMessage } from './creatorStudioState';
import { creatorHost } from './creatorHost';
import type { ProjectSaveQueue } from './projectSaveQueue';
import { workspaceForProject } from './creatorWorkspace';

type CreatorProjectCrudOptions = {
  projects: CreatorProject[];
  activeProjectRef: MutableRefObject<CreatorProject | null>;
  saveQueueRef: MutableRefObject<ProjectSaveQueue | null>;
  setProjects: Dispatch<SetStateAction<CreatorProject[]>>;
  setActiveProject: Dispatch<SetStateAction<CreatorProject | null>>;
  setWorkspace: Dispatch<SetStateAction<WorkspaceId>>;
  setBusy: Dispatch<SetStateAction<boolean>>;
  setDirty: Dispatch<SetStateAction<boolean>>;
  setStatus: Dispatch<SetStateAction<string>>;
  setError: Dispatch<SetStateAction<string>>;
  commitProject: (project: CreatorProject) => void;
  flushProject: () => Promise<void>;
};

export function useCreatorProjectCrud({
  projects,
  activeProjectRef,
  saveQueueRef,
  setProjects,
  setActiveProject,
  setWorkspace,
  setBusy,
  setDirty,
  setStatus,
  setError,
  commitProject,
  flushProject,
}: CreatorProjectCrudOptions) {
  const createProject = useCallback(async (
    name: string,
    brief: string,
    targetWorkspace?: WorkspaceId,
  ) => {
    setBusy(true);
    setError('');
    try {
      const project = await creatorHost.createProject({ name, brief });
      clearCreatorActiveChatIfContextChanged(activeProjectRef.current?.id, project.id);
      commitProject(project);
      setWorkspace(targetWorkspace ?? workspaceForProject(project));
      setStatus('Đã tạo project mới');
      return true;
    } catch (reason) {
      setError(errorMessage(reason));
      return false;
    } finally {
      setBusy(false);
    }
  }, [activeProjectRef, commitProject, setBusy, setError, setStatus, setWorkspace]);

  const saveProject = useCallback(async () => {
    const current = activeProjectRef.current;
    if (!current) return;
    setBusy(true);
    setError('');
    try {
      saveQueueRef.current?.enqueue(current);
      setDirty(true);
      await flushProject();
      setStatus('Đã lưu project');
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }, [activeProjectRef, flushProject, saveQueueRef, setBusy, setDirty, setError, setStatus]);

  const deleteProject = useCallback(async (target: CreatorProject) => {
    setBusy(true);
    setError('');
    try {
      if (activeProjectRef.current?.id === target.id) await flushProject();
      await creatorHost.deleteProject(target.id);

      const remaining = projects.filter((project) => project.id !== target.id);
      setProjects(remaining);
      if (activeProjectRef.current?.id === target.id) {
        const next = remaining[0] ?? null;
        clearCreatorActiveChatIfContextChanged(target.id, next?.id);
        activeProjectRef.current = next;
        setActiveProject(next);
        setDirty(false);
        setWorkspace('script');
      }

      try {
        const { deleteCreatorStudioRevisions } = await import('./studioRevisions');
        await deleteCreatorStudioRevisions(target.id);
        setStatus('Đã xoá kịch bản');
      } catch (reason) {
        const detail = errorMessage(reason);
        setError(`Đã xoá kịch bản, nhưng chưa dọn hết bản dựng nội bộ: ${detail}`);
        setStatus('Kịch bản đã xoá; còn bản dựng nội bộ cần dọn lại');
      }
    } catch (reason) {
      setError(errorMessage(reason));
      setStatus('Chưa xoá được kịch bản');
      throw reason;
    } finally {
      setBusy(false);
    }
  }, [
    activeProjectRef,
    flushProject,
    projects,
    setActiveProject,
    setBusy,
    setDirty,
    setError,
    setProjects,
    setStatus,
    setWorkspace,
  ]);

  return { createProject, deleteProject, saveProject };
}
