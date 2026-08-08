import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 as LoaderCircle, PanelRightOpen, Sparkles } from '@ui/icons/lucide';
import './creatorLuminaFloating.css';
import './creatorQuickTools.css';
import type { CreatorProject } from './contracts';
import { clearCreatorActiveChatIfContextChanged } from './creatorChatScope';
import { loadDirectorPlanIntoV3 } from './loadDirectorPlanIntoV3';
import { StudioErrorBoundary } from './StudioErrorBoundary';
import {
  createCreatorStudioRevision,
  listCreatorStudioRevisions,
  type StudioRevision,
} from './studioRevisions';
import { flushAndDestroyStudio } from './useStudioLifecycle';
import {
  buildCreatorVisualReviewContext,
  setCreatorVisualReviewContext,
} from './studioHost';
import { StudioLanding } from './StudioLanding';
import { StudioMenuBar } from './StudioMenuBar';
import { useAssetsPanelStore } from '@v3/components/editor/panels/assets/assets-panel-store';
import type { StudioLuminaRightPanel } from '@v3/components/editor/StudioLuminaRightSidebar';

const EditorRoot = lazy(() => import('@v3/EditorRoot'));

function StudioWord() {
  return <div className="studio-landing__word">Studio</div>;
}

function LoadingStudio({ message }: { message: string }) {
  return (
    <div className="studio-host-state studio-landing studio-loading" role="status" aria-live="polite" data-studio-loading="">
      <StudioWord />
      <div className="studio-loading__message">
        <LoaderCircle className="spin" size={15} />
        <strong>{message}</strong>
      </div>
        <div className="studio-landing__progress" data-running="true"><i aria-hidden="true" /></div>
    </div>
  );
}

function formatRevisionLabel(revision: StudioRevision, currentRevisionId: string): string {
  const updatedAt = revision.updatedAt;
  const part = (value: number) => String(value).padStart(2, '0');
  const time = `${part(updatedAt.getHours())}:${part(updatedAt.getMinutes())}`;
  return revision.id === currentRevisionId ? `Hiện tại · ${time}` : `${part(updatedAt.getDate())}/${part(updatedAt.getMonth() + 1)} · ${time}`;
}

export function StudioWorkspace({
  project,
  onProjectCommitted,
  directorOpen = false,
  onToggleDirector,
  openRevisionId = null,
  openDirectorPlan = false,
  projects = [project],
  onOpenRevision,
}: {
  project: CreatorProject;
  onProjectCommitted: (project: CreatorProject) => void;
  directorOpen?: boolean;
  onToggleDirector?: () => void;
  openRevisionId?: string | null;
  openDirectorPlan?: boolean;
  projects?: CreatorProject[];
  onOpenRevision?: (creatorProjectId: string, revisionId: string) => void | Promise<void>;
}) {
  const [projectId, setProjectId] = useState('');
  const [activeProjectId, setActiveProjectId] = useState('');
  const activeProjectIdRef = useRef(activeProjectId);
  activeProjectIdRef.current = activeProjectId;
  const [error, setError] = useState('');
  const [editorAttempt, setEditorAttempt] = useState(0);
  const [currentRevisionId, setCurrentRevisionId] = useState('');
  const [revisions, setRevisions] = useState<StudioRevision[]>([]);
  const [switchingRevision, setSwitchingRevision] = useState(false);
  const [creatingRevision, setCreatingRevision] = useState(false);
  const [revisionError, setRevisionError] = useState('');
  const [rightPanel, setRightPanel] = useState<StudioLuminaRightPanel>('inspector');
  const [sidebarSurface, setSidebarSurface] = useState<'assets' | 'inspector'>('assets');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const directorPlanForLoad = openDirectorPlan ? project.directorPlan : null;
  const directorPlanLoadKey = useMemo(
    () => directorPlanForLoad ? JSON.stringify(directorPlanForLoad) : '',
    [directorPlanForLoad],
  );
  const hasLoadableDraft = Boolean(directorPlanForLoad);
  useEffect(() => {
    if (!hasLoadableDraft) {
      let cancelled = false;
      setProjectId('');
      setActiveProjectId('');
      setCurrentRevisionId('');
      setRevisions([]);
      setRevisionError('');
      void listCreatorStudioRevisions(project.id)
        .then((loadedRevisions) => {
          if (cancelled) return;
          setRevisions(loadedRevisions);
          if (!openRevisionId) return;
          if (!loadedRevisions.some((revision) => revision.id === openRevisionId)) {
            setRevisionError('Bản dựng đã chọn không còn tồn tại');
            return;
          }
          setCurrentRevisionId(openRevisionId);
          setProjectId(openRevisionId);
          setActiveProjectId(openRevisionId);
        })
        .catch((reason: unknown) => {
          if (!cancelled) {
            setRevisionError(`Chưa đọc được các bản dựng cũ: ${reason instanceof Error ? reason.message : String(reason)}`);
          }
        });
      return () => { cancelled = true; };
    }
    let cancelled = false;
    setProjectId('');
    setActiveProjectId('');
    setError('');
    setEditorAttempt(0);
    setCurrentRevisionId('');
    setRevisions([]);
    setRevisionError('');
    loadDirectorPlanIntoV3(project)
      .then((id) => {
        if (cancelled) return;
        setCurrentRevisionId(id);
        setProjectId(id);
        setActiveProjectId(id);
        void listCreatorStudioRevisions(project.id)
          .then((loadedRevisions) => {
            if (!cancelled) setRevisions(loadedRevisions);
          })
          .catch((reason: unknown) => {
            if (!cancelled) {
              setRevisionError(`Chưa đọc được các bản dựng cũ: ${reason instanceof Error ? reason.message : String(reason)}`);
            }
          });
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [project.id, openRevisionId, directorPlanLoadKey, hasLoadableDraft]);

  useEffect(() => {
    if (!projectId) {
      setCreatorVisualReviewContext(null);
      return;
    }
    const context = buildCreatorVisualReviewContext(
      project,
      activeProjectId || projectId,
      currentRevisionId,
      onProjectCommitted,
      Boolean(directorPlanForLoad),
    );
    setCreatorVisualReviewContext(context);
    return () => setCreatorVisualReviewContext(null);
  }, [activeProjectId, currentRevisionId, directorPlanForLoad, onProjectCommitted, project, projectId]);

  const switchRevision = async (nextId: string) => {
    if (!nextId || nextId === activeProjectId || switchingRevision) return;
    setSwitchingRevision(true);
    setRevisionError('');
    try {
      await flushAndDestroyStudio();
      clearCreatorActiveChatIfContextChanged(projectId, nextId);
      setProjectId(nextId);
      setActiveProjectId(nextId);
      setEditorAttempt(0);
    } catch (reason) {
      setRevisionError(`Không đổi được bản dựng: ${reason instanceof Error ? reason.message : String(reason)}`);
    } finally {
      setSwitchingRevision(false);
    }
  };

  const createRevision = async () => {
    if (creatingRevision) return;
    setCreatingRevision(true);
    setRevisionError('');
    try {
      const revision = await createCreatorStudioRevision(project);
      clearCreatorActiveChatIfContextChanged(projectId, revision.id);
      setRevisions((current) => [revision, ...current.filter(({ id }) => id !== revision.id)]);
      setCurrentRevisionId(revision.id);
      setProjectId(revision.id);
      setActiveProjectId(revision.id);
      setEditorAttempt(0);
    } catch (reason) {
      setRevisionError(`Không tạo được bản dựng: ${reason instanceof Error ? reason.message : String(reason)}`);
    } finally {
      setCreatingRevision(false);
    }
  };

  const openBuild = async (build: StudioRevision & {
    creatorProjectId: string;
  }) => {
    if (build.creatorProjectId === project.id) {
      setCurrentRevisionId(build.id);
      await switchRevision(build.id);
      return;
    }
    await onOpenRevision?.(build.creatorProjectId, build.id);
  };

  const handleActiveProjectChange = useCallback((nextProjectId: string) => {
    const previousProjectId = activeProjectIdRef.current;
    if (previousProjectId && previousProjectId !== nextProjectId) {
      clearCreatorActiveChatIfContextChanged(previousProjectId, nextProjectId);
    }
    activeProjectIdRef.current = nextProjectId;
    setActiveProjectId(nextProjectId);
  }, []);

  if (!hasLoadableDraft && !projectId) {
    return (
      <section className="studio-host creator-video-studio">
        <StudioLanding
          project={project}
          projects={projects}
          switchingBuild={switchingRevision}
          creatingBuild={creatingRevision}
          activityStatus=""
          error={revisionError}
          onOpenBuild={openBuild}
          onCreateBuild={() => void createRevision()}
        />
      </section>
    );
  }

  if (error) {
    return (
      <section className="studio-host creator-video-studio">
        <div className="studio-host-state error-state" role="alert">
          <strong>Không nạp được bản dựng vào Studio</strong>
          <span>{error}</span>
        </div>
      </section>
    );
  }

  if (!projectId) return <LoadingStudio message="Đang dựng timeline V3…" />;

  return (
    <section
      className="studio-host creator-video-studio"
      data-sidebar-open={sidebarOpen ? 'true' : 'false'}
      aria-label="Studio timeline"
    >
      <header className="creator-studio-context">
        <StudioMenuBar
          onOpenAssets={(tab) => {
            setSidebarOpen(true);
            setSidebarSurface('assets');
            useAssetsPanelStore.getState().setActiveTab(tab);
          }}
          onOpenInspector={(panel) => {
            setSidebarOpen(true);
            setRightPanel(panel);
            setSidebarSurface('inspector');
          }}
          onToggleDirector={onToggleDirector}
        />
        <div className="creator-studio-context__right">
          <button
            type="button"
            className="creator-studio-context__action"
            data-studio-sidebar-toggle
            aria-label={sidebarOpen ? 'Ẩn thanh bên Studio' : 'Hiện thanh bên Studio'}
            aria-controls="studio-lumina-sidebar"
            aria-expanded={sidebarOpen}
            title={sidebarOpen ? 'Ẩn thanh bên Studio' : 'Hiện thanh bên Studio'}
            onClick={() => setSidebarOpen((open) => !open)}
          >
            <PanelRightOpen size={16} />Thanh bên
          </button>
          <button
            type="button"
            className="creator-studio-context__action"
            data-active={directorOpen ? 'true' : undefined}
            aria-pressed={directorOpen}
            disabled={!onToggleDirector}
            onClick={onToggleDirector}
          >
            <Sparkles size={13} />AI Director
          </button>
          <span className="creator-studio-context__mode"><i aria-hidden="true" />Chỉnh sửa</span>
          {revisions.length > 1 ? (
            <select
              aria-label="Bản dựng đang mở"
              value={activeProjectId || projectId}
              disabled={switchingRevision}
              onChange={(event) => void switchRevision(event.target.value)}
            >
              {revisions.map((revision) => (
                <option value={revision.id} key={revision.id}>
                  {formatRevisionLabel(revision, currentRevisionId)}
                </option>
              ))}
            </select>
          ) : <span className="creator-studio-context__current">Bản hiện tại</span>}
        </div>
      </header>
      {revisionError ? <div className="studio-lifecycle-error" role="alert">{revisionError}</div> : null}
      <div className="studio-editor-frame">
      <StudioErrorBoundary
        key={`${projectId}:${editorAttempt}`}
        onRetry={() => setEditorAttempt((attempt) => attempt + 1)}
      >
        <Suspense fallback={<LoadingStudio message="Đang khởi động editor…" />}>
          <EditorRoot
            projectId={projectId}
            allowCreateFallback={false}
            luminaRightPanel={rightPanel}
            onLuminaRightPanelChange={setRightPanel}
            luminaSidebarSurface={sidebarSurface}
            onLuminaSidebarSurfaceChange={setSidebarSurface}
            onActiveProjectChange={handleActiveProjectChange}
          />
        </Suspense>
      </StudioErrorBoundary>
      </div>
    </section>
  );
}
