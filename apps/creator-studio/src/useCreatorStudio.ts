import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CreatorProject,
  TtsCredentialStatus,
  TtsJobEvent,
  WorkspaceId,
} from './contracts';
import { clearCreatorActiveChatIfContextChanged } from './creatorChatScope';
import { errorMessage, replaceProject } from './creatorStudioState';
import { creatorHost } from './creatorHost';
import { getStudioWorkspaceBlockReason } from './creatorNavigation';
import { hasPendingCurrentNarration, runCreatorTts } from './creatorTtsFlow';
import { pickLibraryFolder } from './studioHost';
import { ProjectSaveQueue } from './projectSaveQueue';
import { projectMediaCatalog } from './creatorProjectMediaCatalog';
import { useCreatorProjectCrud } from './useCreatorProjectCrud';
import { workspaceForProject } from './creatorWorkspace';

export function useCreatorStudio() {
  const [projects, setProjects] = useState<CreatorProject[]>([]);
  const [activeProject, setActiveProject] = useState<CreatorProject | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceId>('library');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveRetry, setSaveRetry] = useState(0);
  const [status, setStatus] = useState('Đang mở Project Kernel…');
  const [error, setError] = useState('');
  const [ttsCredentialStatus, setTtsCredentialStatus] = useState<TtsCredentialStatus | null>(null);
  const [ttsProgress, setTtsProgress] = useState<TtsJobEvent | null>(null);
  const [ttsRunning, setTtsRunning] = useState(false);
  const activeProjectRef = useRef<CreatorProject | null>(null);
  const saveQueueRef = useRef<ProjectSaveQueue | null>(null);
  const creatorOperationRef = useRef<Promise<void> | null>(null);
  const ttsRequestIdRef = useRef<string | null>(null);
  const ttsProjectIdRef = useRef<string | null>(null);
  const ttsCancelRequestedRef = useRef(false);
  if (!saveQueueRef.current) {
    saveQueueRef.current = new ProjectSaveQueue(
      creatorHost.saveProject,
      (saved, source, hasNewerPending) => {
        if (hasNewerPending) {
          setProjects((current) => current.map((project) => (
            project.id === saved.id && project.updatedAtMs === source.updatedAtMs
              ? { ...project, updatedAtMs: saved.updatedAtMs }
              : project
          )));
          const active = activeProjectRef.current;
          if (active?.id === saved.id && active.updatedAtMs === source.updatedAtMs) {
            const rebased = { ...active, updatedAtMs: saved.updatedAtMs };
            activeProjectRef.current = rebased;
            setActiveProject(rebased);
          }
          return;
        }
        setProjects((current) => replaceProject(current, saved));
        if (activeProjectRef.current?.id === saved.id) {
          activeProjectRef.current = saved;
          setActiveProject(saved);
        }
      },
    );
  }

  useEffect(() => {
    let mounted = true;
    creatorHost.listProjects()
      .then((loaded) => {
        if (!mounted) return;
        setProjects(loaded);
        activeProjectRef.current = loaded[0] ?? null;
        setActiveProject(activeProjectRef.current);
        setWorkspace(activeProjectRef.current ? workspaceForProject(activeProjectRef.current) : 'script');
        setStatus(loaded.length > 0 ? 'Project Kernel đã sẵn sàng' : 'Tạo project đầu tiên để bắt đầu');
      })
      .catch((reason) => {
        if (!mounted) return;
        setError(errorMessage(reason));
        setStatus('Không mở được Project Kernel');
      })
      .finally(() => {
        if (mounted) setReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    creatorHost.ttsCredentialStatus()
      .then((next) => {
        if (mounted) setTtsCredentialStatus(next);
      })
      .catch(() => {
        if (mounted) setTtsCredentialStatus('unavailable');
      });
    return () => {
      mounted = false;
    };
  }, []);

  const commitProject = useCallback((next: CreatorProject) => {
    activeProjectRef.current = next;
    setActiveProject(next);
    setProjects((current) => replaceProject(current, next));
    setDirty(false);
  }, []);

  const syncAuthoritativeProject = useCallback((next: CreatorProject) => {
    setProjects((current) => replaceProject(current, next));
    if (activeProjectRef.current?.id !== next.id) return;
    activeProjectRef.current = next;
    setActiveProject(next);
    setDirty(false);
  }, []);

  useEffect(() => {
    const projectId = activeProject?.id;
    if (!projectId || ttsRequestIdRef.current) return;
    let disposed = false;
    let recoveredRequestId: string | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const poll = async () => {
      let jobStatus;
      try {
        jobStatus = await creatorHost.ttsJobStatus(projectId);
      } catch {
        if (!disposed && recoveredRequestId) {
          setStatus('Tạm thời không kiểm tra được TTS job; đang thử lại…');
          timer = setTimeout(() => void poll(), 750);
        }
        return;
      }
      if (disposed) return;
      if (jobStatus.status === 'running') {
        if (ttsRequestIdRef.current && !recoveredRequestId) return;
        recoveredRequestId = jobStatus.requestId;
        ttsRequestIdRef.current = jobStatus.requestId;
        ttsProjectIdRef.current = projectId;
        setTtsRunning(true);
        setBusy(true);
        setStatus('Đang khôi phục TTS job sau khi mở lại giao diện…');
        timer = setTimeout(() => void poll(), 750);
        return;
      }
      if (!recoveredRequestId) return;
      if (ttsRequestIdRef.current === recoveredRequestId) ttsRequestIdRef.current = null;
      if (ttsProjectIdRef.current === projectId) ttsProjectIdRef.current = null;
      setTtsRunning(false);
      setBusy(false);
      ttsCancelRequestedRef.current = false;
      try {
        const loaded = await creatorHost.listProjects();
        if (disposed) return;
        const latest = loaded.find((project) => project.id === projectId);
        setProjects(loaded);
        if (latest) commitProject(latest);
        setStatus('TTS job đã kết thúc; project đã được đồng bộ lại');
      } catch (reason) {
        if (!disposed) setError(errorMessage(reason));
      }
    };
    void poll();
    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
    };
  }, [activeProject?.id, commitProject]);

  const patchProject = useCallback((patch: Partial<CreatorProject>) => {
    setActiveProject((current) => {
      if (!current) return current;
      const next = { ...current, ...patch };
      activeProjectRef.current = next;
      saveQueueRef.current?.enqueue(next);
      setDirty(true);
      return next;
    });
  }, []);

  const flushProject = useCallback(async () => {
    try {
      await saveQueueRef.current?.flush();
      setDirty(saveQueueRef.current?.hasPending() ?? false);
      setSaveRetry(0);
    } catch (reason) {
      setDirty(true);
      setSaveRetry((attempt) => attempt + 1);
      throw reason;
    }
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => {
      void flushProject().catch((reason) => {
        setError(errorMessage(reason));
        setStatus('Chưa tự lưu được project');
      });
    }, saveRetry > 0 ? 3_000 : 800);
    return () => clearTimeout(timer);
  }, [dirty, activeProject, flushProject, saveRetry]);

  const { createProject, deleteProject, saveProject } = useCreatorProjectCrud({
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
  });

  const scanFolder = useCallback(async (folder: string, targetProjectId: string | undefined) => {
    if (!targetProjectId || activeProjectRef.current?.id !== targetProjectId) return false;
    setBusy(true);
    setError('');
    setStatus('Đang lập catalog media…');
    try {
      await flushProject();
      const current = activeProjectRef.current;
      if (!current || current.id !== targetProjectId) return false;
      const assets = projectMediaCatalog(await creatorHost.scanLibrary({ folder, limit: 1_000 }));
      if (activeProjectRef.current?.id !== targetProjectId) return false;
      const saved = await creatorHost.saveProject({
        ...current,
        libraryFolder: folder,
        assets,
      });
      commitProject(saved);
      setStatus(`Đã lập catalog ${assets.length} file`);
      return true;
    } catch (reason) {
      setError(errorMessage(reason));
      setStatus('Quét media chưa thành công');
      return false;
    } finally {
      setBusy(false);
    }
  }, [commitProject, flushProject]);

  const scanLibrary = useCallback(async () => {
    const targetProjectId = activeProject?.id;
    const folder = activeProject?.libraryFolder?.trim();
    if (!folder || !targetProjectId) {
      setError('Hãy chọn thư mục media trước khi quét');
      return;
    }
    await scanFolder(folder, targetProjectId);
  }, [activeProject, scanFolder]);

  const chooseLibraryFolder = useCallback(async () => {
    setError('');
    try {
      const targetProjectId = activeProjectRef.current?.id;
      const folder = await pickLibraryFolder();
      if (folder) await scanFolder(folder, targetProjectId);
    } catch (reason) {
      setError(errorMessage(reason));
      setStatus('Không mở được bộ chọn thư mục');
    }
  }, [scanFolder]);

  const runTtsForProject = useCallback((
    project: CreatorProject,
    mode: 'director' | 'resume',
    temporalWarning: string | null = null,
  ) => runCreatorTts(project, {
    mode,
    temporalWarning,
    setCredentialStatus: setTtsCredentialStatus,
    setProgress: setTtsProgress,
    setRunning: setTtsRunning,
    setStatus,
    setError,
    setWorkspace,
    commitProject,
    beginRequest: (requestId, projectId) => {
      ttsRequestIdRef.current = requestId;
      ttsProjectIdRef.current = projectId;
      ttsCancelRequestedRef.current = false;
    },
    acceptsProgress: (requestId) => ttsRequestIdRef.current === requestId,
    isCancelRequested: () => ttsCancelRequestedRef.current,
    finishRequest: (requestId) => {
      if (ttsRequestIdRef.current === requestId) {
        ttsRequestIdRef.current = null;
        ttsProjectIdRef.current = null;
        setTtsRunning(false);
      }
      ttsCancelRequestedRef.current = false;
    },
  }), [commitProject]);

  const retryTts = useCallback(async () => {
    if (creatorOperationRef.current) return false;
    const operation = (async () => {
      setBusy(true);
      setError('');
      try {
        await flushProject();
        const current = activeProjectRef.current;
        if (!current || !hasPendingCurrentNarration(current)) {
          const planIsCurrent = current?.directorPlan?.status === 'ready'
            && current.directorPlan.generationInputHash === current.currentInputHash;
          setStatus(planIsCurrent
            ? 'Giọng đọc của scene plan hiện tại đã đầy đủ'
            : 'Chưa có scene plan hiện hành để tạo giọng');
          return false;
        }
        return await runTtsForProject(current, 'resume');
      } catch (reason) {
        setError(errorMessage(reason));
        setStatus('Chưa lưu được project trước khi tạo giọng');
        return false;
      } finally {
        setBusy(false);
      }
    })();
    const tracked = operation.then(() => undefined);
    creatorOperationRef.current = tracked;
    try {
      return await operation;
    } finally {
      if (creatorOperationRef.current === tracked) creatorOperationRef.current = null;
    }
  }, [flushProject, runTtsForProject]);

  const saveTtsApiKey = useCallback(async (apiKey: string) => {
    setError('');
    try {
      const next = await creatorHost.saveTtsApiKey(apiKey);
      setTtsCredentialStatus(next);
      setStatus('Đã lưu MiniMax API key an toàn trong hệ điều hành');
      if (next === 'configured' && hasPendingCurrentNarration(activeProjectRef.current)) {
        await retryTts();
      }
      return true;
    } catch (reason) {
      setError(errorMessage(reason));
      setTtsCredentialStatus('unavailable');
      setStatus('Chưa lưu được MiniMax API key');
      return false;
    }
  }, [retryTts]);

  const cancelTts = useCallback(async () => {
    const projectId = ttsProjectIdRef.current ?? activeProjectRef.current?.id;
    const requestId = ttsRequestIdRef.current;
    if (!projectId || !requestId) return false;
    ttsCancelRequestedRef.current = true;
    try {
      const canceled = await creatorHost.cancelTts(projectId, requestId);
      if (canceled) {
        setStatus('Đang hủy tạo giọng…');
      } else {
        ttsCancelRequestedRef.current = false;
      }
      return canceled;
    } catch (reason) {
      ttsCancelRequestedRef.current = false;
      setError(errorMessage(reason));
      return false;
    }
  }, []);

  const runDirector = useCallback(async () => {
    if (creatorOperationRef.current) return creatorOperationRef.current;
    const operation = (async () => {
      let temporalWarning: string | null = null;
      setBusy(true);
      setError('');
      setStatus('AI Director đang đọc brief, kịch bản và media…');
      try {
        await flushProject();
        const current = activeProjectRef.current;
        if (!current) return;
        let working = current;
        const folder = working.libraryFolder?.trim();
        if (folder) {
          const assets = projectMediaCatalog(await creatorHost.scanLibrary({ folder, limit: 1_000 }));
          working = { ...working, assets };
        }
        working = await creatorHost.saveProject(working);
        commitProject(working);
        const videoCount = working.assets.filter((asset) => asset.kind === 'video').length;
        if (videoCount > 0) {
          setStatus(`AI đang xem catalog ${videoCount} video…`);
          const { prepareDirectorVideoAnalysis } = await import('./directorVideoAnalysis');
          await prepareDirectorVideoAnalysis(working);
        }
        setStatus('AI Director đang lập kịch bản dựng…');
        const saved = await creatorHost.runDirector(working.id, working.updatedAtMs);
        const directorPlan = saved.directorPlan;
        if (!directorPlan) {
          throw new Error('AI Director không trả về project đã lưu');
        }
        const needsClarification = directorPlan.status === 'needs-clarification';
        commitProject(saved);
        if (needsClarification) {
          setWorkspace('script');
          setStatus('AI cần thêm một thông tin trước khi dựng');
          return;
        }
        const { runDirectorTemporalRefinement } = await import('./directorTemporalPipeline');
        const temporal = await runDirectorTemporalRefinement(saved, setStatus);
        temporalWarning = temporal.warning;
        commitProject(temporal.project);
        await runTtsForProject(temporal.project, 'director', temporalWarning);
      } catch (reason) {
        setError(errorMessage(reason));
        setStatus('AI Director chưa dựng được bản nháp');
      } finally {
        setBusy(false);
      }
    })();
    creatorOperationRef.current = operation;
    try {
      await operation;
    } finally {
      if (creatorOperationRef.current === operation) creatorOperationRef.current = null;
    }
  }, [commitProject, flushProject, runTtsForProject]);

  const waitForCreatorOperations = useCallback(async () => {
    await creatorOperationRef.current;
  }, []);

  const selectProject = useCallback((next: CreatorProject) => {
    clearCreatorActiveChatIfContextChanged(activeProjectRef.current?.id, next.id);
    activeProjectRef.current = next;
    setActiveProject(next);
    setDirty(false);
    const blockReason = getStudioWorkspaceBlockReason(next);
    setWorkspace(workspaceForProject(next));
    setStatus(blockReason || 'Project Kernel đã sẵn sàng');
  }, []);

  return {
    projects,
    activeProject,
    workspace,
    ready,
    busy,
    saved: !dirty,
    status,
    error,
    ttsCredentialStatus,
    ttsProgress,
    ttsRunning,
    canRetryTts: ttsCredentialStatus === 'configured'
      && hasPendingCurrentNarration(activeProject),
    setWorkspace,
    setActiveProject: selectProject,
    patchProject,
    createProject,
    deleteProject,
    saveProject,
    flushProject,
    waitForCreatorOperations,
    chooseLibraryFolder,
    scanLibrary,
    runDirector,
    retryTts,
    saveTtsApiKey,
    cancelTts,
    syncAuthoritativeProject,
  };
}
