import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { StudioChromeProvider } from '@ui/features/mediaStudio/shell/studioChromeContext';
import type { CreatorProject, WorkspaceId } from './contracts';
import { creatorHost } from './creatorHost';
import { getStudioWorkspaceBlockReason } from './creatorNavigation';
import { CreatorWindowChrome } from './CreatorWindowChrome';
import { CreatorWorkspaceLoading as WorkspaceLoading } from './CreatorWorkspaceLoading';
import { buildCreatorScriptDuplicate } from './creatorScriptDuplicate';
import { CreatorFileViewer } from './CreatorFileViewer';
import type { CreatorFilesIntent } from './creatorOpenIntent';
import { loadCreatorScriptWorkspace, preloadCreatorScriptWorkspace } from './scriptWorkspaceLoader';
import { loadStudioWorkspace, preloadStudioWorkspace } from './studioWorkspaceLoader';
import { useCreatorStudio } from './useCreatorStudio';
import { useCreatorLibrary } from './useCreatorLibrary';
import { useStudioLifecycle } from './useStudioLifecycle';
import { creatorIntelligenceHost } from './creatorIntelligenceHost';
import { useCreatorStudioLaunch, type CreatorStudioLaunch } from './creatorStudioLaunch';
import { useCreatorStudioOpenIntents } from './useCreatorStudioOpenIntents';
import { CreatorWorkspaceReadySignal } from './CreatorWorkspaceReadySignal';

const LazyCreatorLibraryWorkspace = lazy(() => import('./CreatorLibraryWorkspace').then((module) => ({ default: module.CreatorLibraryWorkspace })));
const LazyCreatorScriptManager = lazy(() => import('./CreatorScriptManager').then((module) => ({ default: module.CreatorScriptManager })));
const LazyCreatorSettingsPanel = lazy(() => import('./CreatorSettingsPanel').then((module) => ({ default: module.CreatorSettingsPanel })));
const LazyCreatorScriptWorkspace = lazy(loadCreatorScriptWorkspace);
const LazyStudioWorkspace = lazy(loadStudioWorkspace);
const LazyCreatorDirectorDrawer = lazy(() => import('./CreatorDirectorDrawer').then((module) => ({ default: module.CreatorDirectorDrawer })));

export function CreatorStudioApp({ launch }: { launch?: CreatorStudioLaunch }) {
  const studio = useCreatorStudio();
  const library = useCreatorLibrary({ enabled: studio.ready && studio.workspace === 'library' });
  const project = studio.activeProject;
  const [creatingScript, setCreatingScript] = useState(false);
  const [directorOpen, setDirectorOpen] = useState(launch?.panel === 'director');
  const [creatorAiRunning, setCreatorAiRunning] = useState(false);
  const [creatorVersionBlocked, setCreatorVersionBlocked] = useState(false);
  const [operationError, setOperationError] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(launch?.panel === 'settings');
  const [settingsLoaded, setSettingsLoaded] = useState(launch?.panel === 'settings');
  const [scriptEditorProjectId, setScriptEditorProjectId] = useState<string | null>(null);
  const [studioRevisionToOpen, setStudioRevisionToOpen] = useState<string | null>(null);
  const [filesToView, setFilesToView] = useState<CreatorFilesIntent | null>(null);
  const [committedWorkspace, setCommittedWorkspace] = useState<WorkspaceId | null>(null);
  const projectRef = useRef(project);
  const creatingScriptFromProjectIdRef = useRef<string | null>(null);
  projectRef.current = project;
  const navigation = useStudioLifecycle({
    workspace: studio.workspace,
    setWorkspace: studio.setWorkspace,
    setActiveProject: studio.setActiveProject,
    flushCreatorProject: studio.flushProject,
    waitForCreatorOperations: studio.waitForCreatorOperations,
    onCreateNew: () => {
      setDirectorOpen(false);
    },
  });
  const studioBlockReason = project ? getStudioWorkspaceBlockReason(project) : '';
  const visibleError = navigation.error || studio.error
    || (studio.workspace === 'library' ? library.error : '')
    || operationError;

  const transitionWorkspace = useCallback(async (
    requested: WorkspaceId,
    explainBlockedStudio = false,
  ): Promise<boolean> => {
    if (creatorAiRunning) return false;
    const currentProject = projectRef.current;
    const studioBlock = requested === 'studio' && !currentProject
      ? 'Hãy tạo hoặc mở kịch bản trước khi mở Studio.'
      : '';
    const target = studioBlock ? 'script' : requested;
    if (target === 'script') preloadCreatorScriptWorkspace();
    if (target === 'studio') preloadStudioWorkspace();
    const opened = await navigation.selectWorkspace(target);
    if (!opened) return false;
    setScriptEditorProjectId(null);
    if (target === 'studio') {
      setStudioRevisionToOpen(null);
    }
    if (explainBlockedStudio && studioBlock) setOperationError(studioBlock);
    return true;
  }, [creatorAiRunning, navigation.selectWorkspace]);

  useCreatorStudioOpenIntents({
    ready: studio.ready,
    initialIntents: launch?.intents,
    project,
    committedWorkspace,
    transitionWorkspace,
    setFilesToView,
  });
  useEffect(() => {
    if (studio.workspace === 'studio') setDirectorOpen(false);
  }, [studio.workspace]);
  useEffect(() => {
    if (project?.directorPlan?.status === 'needs-clarification') setDirectorOpen(true);
  }, [project?.id, project?.directorPlan?.status]);

  useEffect(() => {
    setOperationError('');
    setCreatorVersionBlocked(false);
  }, [project?.id]);

  useEffect(() => {
    if (!creatingScript || !project || project.id === creatingScriptFromProjectIdRef.current) return;
    setScriptEditorProjectId(project.id);
    studio.setWorkspace('script');
    creatingScriptFromProjectIdRef.current = null;
    setCreatingScript(false);
  }, [creatingScript, project, studio]);

  const createScript = async (name: string) => {
    setDirectorOpen(false);
    creatingScriptFromProjectIdRef.current = projectRef.current?.id ?? null;
    setCreatingScript(true);
    const created = await studio.createProject(name, '');
    if (!created) {
      creatingScriptFromProjectIdRef.current = null;
      setCreatingScript(false);
    }
    return created;
  };
  const duplicateScript = async (source: CreatorProject) => {
    const shell = await creatorHost.createProject({
      name: `${source.name} (bản sao)`,
      brief: source.brief,
    });
    const saved = await creatorHost.saveProject(buildCreatorScriptDuplicate(shell, source));
    studio.syncAuthoritativeProject(saved);
  };
  const deleteScript = async (source: CreatorProject) => {
    await studio.deleteProject(source);
    if (scriptEditorProjectId === source.id) setScriptEditorProjectId(null);
  };

  const selectWorkspace = (next: WorkspaceId) => {
    void transitionWorkspace(next);
  };

  const runDirector = async () => {
    if (creatorAiRunning || creatorVersionBlocked || !project) return;
    setCreatorAiRunning(true);
    setOperationError('');
    try {
      const saved = await prepareCreatorAiProject(project.id);
      try {
        await creatorIntelligenceHost.beginAutoCut(saved.id, saved.updatedAtMs);
      } catch (reason) {
        console.warn('Không bắt đầu được telemetry token tự cắt', reason);
        setOperationError('Tự dựng vẫn chạy, nhưng lượt này có thể không ghi được token chính xác.');
      }
      preloadStudioWorkspace();
      await studio.runDirector();
    } catch (reason) {
      setOperationError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setCreatorAiRunning(false);
    }
  };

  const prepareCreatorAiProject = useCallback(async (projectId: string): Promise<CreatorProject> => {
    await studio.flushProject();
    if (projectRef.current?.id !== projectId) {
      throw new Error('Project đã đổi trong lúc chuẩn bị tác vụ AI');
    }
    const latest = (await creatorHost.listProjects())
      .find((candidate) => candidate.id === projectId);
    if (!latest) throw new Error('Project không còn trong Project Kernel');
    return latest;
  }, [studio.flushProject]);

  useCreatorStudioLaunch({
    ready: studio.ready,
    launch,
    openWorkspace: transitionWorkspace,
  });

  const workspace = (() => {
    if (studio.workspace === 'library') {
      return (
        <Suspense fallback={<WorkspaceLoading label="Đang mở Thư viện…" />}>
          <LazyCreatorLibraryWorkspace
            project={project}
            assets={library.assets}
            favoritePaths={library.favoritePaths}
            libraryRoot={library.root}
            chooseLibraryFolder={library.chooseFolder}
            switchLibraryFolder={library.switchFolder}
            scanLibrary={library.scan}
            busy={library.busy || creatorAiRunning}
            status={library.status}
            onFavoritePathsChange={library.updateFavoritePaths}
            onProjectCommitted={studio.syncAuthoritativeProject}
          />
          <CreatorWorkspaceReadySignal workspace="library" onReady={setCommittedWorkspace} />
        </Suspense>
      );
    }
    if (!project) {
      return (
        <Suspense fallback={<WorkspaceLoading label="Đang mở Kịch bản…" />}>
          <LazyCreatorScriptManager
            projects={studio.projects}
            busy={studio.busy || creatingScript || creatorAiRunning}
            onCreate={createScript}
            onDuplicate={duplicateScript}
            onDelete={deleteScript}
            onOpen={async (next) => {
              setScriptEditorProjectId(next.id);
              await navigation.selectProject(next);
              studio.setWorkspace('script');
            }}
          />
          <CreatorWorkspaceReadySignal workspace="script" onReady={setCommittedWorkspace} />
        </Suspense>
      );
    }
    if (studio.workspace === 'script') {
      if (scriptEditorProjectId !== project.id) {
        return (
          <Suspense fallback={<WorkspaceLoading label="Đang mở Kịch bản…" />}>
            <LazyCreatorScriptManager
              projects={studio.projects}
              activeProjectId={project.id}
              busy={studio.busy || navigation.busy || creatorAiRunning}
              onCreate={createScript}
              onDuplicate={duplicateScript}
              onDelete={deleteScript}
              onOpen={async (next) => {
                setScriptEditorProjectId(next.id);
                if (next.id !== project.id) {
                  await navigation.selectProject(next);
                  studio.setWorkspace('script');
                }
              }}
            />
            <CreatorWorkspaceReadySignal workspace="script" onReady={setCommittedWorkspace} />
          </Suspense>
        );
      }
      return (
        <Suspense fallback={<WorkspaceLoading label="Đang mở Kịch bản…" />}>
          <LazyCreatorScriptWorkspace
            project={project}
            busy={studio.busy || creatorAiRunning}
            saved={studio.saved}
            isDarkMode
            onBack={() => setScriptEditorProjectId(null)}
            onChange={studio.patchProject}
            onRunDirector={runDirector}
            directorBlocked={creatorVersionBlocked}
            onOpenDirector={() => setDirectorOpen(true)}
            onChooseLibraryFolder={studio.chooseLibraryFolder}
          />
          <CreatorWorkspaceReadySignal workspace="script" onReady={setCommittedWorkspace} />
        </Suspense>
      );
    }
    return (
      <Suspense fallback={<WorkspaceLoading label="Đang khởi động Studio…" />}>
        <LazyStudioWorkspace
          project={project}
          onProjectCommitted={studio.syncAuthoritativeProject}
          directorOpen={directorOpen}
          onToggleDirector={() => setDirectorOpen((open) => !open)}
          openRevisionId={studioRevisionToOpen}
          projects={studio.projects}
          onOpenRevision={async (projectId, revisionId) => {
            const next = studio.projects.find((candidate) => candidate.id === projectId);
            if (!next) return;
            setStudioRevisionToOpen(revisionId);
            if (next.id !== project.id) await navigation.selectProject(next);
            studio.setWorkspace('studio');
          }}
        />
        <CreatorWorkspaceReadySignal workspace="studio" onReady={setCommittedWorkspace} />
      </Suspense>
    );
  })();

  return (
    <StudioChromeProvider>
      <div className={`creator-app-shell workspace-${studio.workspace}`}>
        <CreatorWindowChrome
          workspace={studio.workspace}
          navigationBusy={studio.busy || navigation.busy || creatorAiRunning}
          studioDisabledReason={studioBlockReason}
          onWorkspaceChange={selectWorkspace}
          onRunAi={project && studio.workspace !== 'studio' ? () => setDirectorOpen(true) : undefined}
          aiBusy={studio.ttsRunning || creatorAiRunning}
          aiDisabled={studio.busy || navigation.busy || creatorAiRunning}
          onOpenSettings={() => {
            setDirectorOpen(false);
            setSettingsLoaded(true);
            setSettingsOpen(true);
          }}
        />
        <div className="creator-app-stage">
          {visibleError ? <div className="creator-error-banner" role="alert">{visibleError}</div> : null}
          {workspace}
        </div>
        {project && directorOpen ? (
          <Suspense fallback={null}>
            <LazyCreatorDirectorDrawer
              project={project}
              busy={studio.busy || creatorAiRunning}
              status={studio.status}
              credentialStatus={studio.ttsCredentialStatus}
              progress={studio.ttsProgress}
              ttsRunning={studio.ttsRunning}
              retryAvailable={studio.canRetryTts}
              onPrepareProject={prepareCreatorAiProject}
              onAiBusyChange={setCreatorAiRunning}
              onVersionDirtyChange={setCreatorVersionBlocked}
              onPatch={studio.patchProject}
              onRun={runDirector}
              onSaveApiKey={studio.saveTtsApiKey}
              onCancelTts={studio.cancelTts}
              onRetryTts={studio.retryTts}
              onClose={() => setDirectorOpen(false)}
              floating={studio.workspace === 'studio'}
            />
          </Suspense>
        ) : null}
        {settingsLoaded ? (
          <Suspense fallback={null}>
            <LazyCreatorSettingsPanel
              open={settingsOpen}
              project={project}
              onVoiceSettingsChange={(settings) => {
                if (project) studio.patchProject({ voice: { ...project.voice, settings } });
              }}
              onClose={() => setSettingsOpen(false)}
            />
          </Suspense>
        ) : null}
        {filesToView ? <CreatorFileViewer intent={filesToView} onClose={() => setFilesToView(null)} /> : null}
      </div>
    </StudioChromeProvider>
  );
}
