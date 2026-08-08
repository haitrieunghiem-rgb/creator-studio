import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Cancel01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@v3/compat/hugeicons';
import { installStudioAiApi } from '@v3/ai';
import '@v3/styles/studio.css';
import '@v3/styles/studio-overlays.css';
import '@v3/styles/studio-chrome.css';

import { StudioLuminaAssetsSidebar } from '@v3/components/editor/StudioLuminaAssetsSidebar';
import type { StudioLuminaSidebarSurface } from '@v3/components/editor/StudioLuminaAssetsSidebar';
import type { StudioLuminaRightPanel } from '@v3/components/editor/StudioLuminaRightSidebar';
import { StudioLuminaStatusBar } from '@v3/components/editor/StudioLuminaStatusBar';
import { StudioLuminaTimeline } from '@v3/components/editor/StudioLuminaTimeline';
import { PreviewPanel } from '@v3/preview/components';
import { EditorHeader } from '@v3/components/editor/editor-header';
import { EditorProvider } from '@v3/components/editor-provider';
import { Onboarding } from '@v3/components/editor/onboarding';
import { MigrationDialog } from '@v3/project/components/migration-dialog';
import { Button } from '@v3/components/ui/button';
import { TooltipProvider } from '@v3/components/ui/tooltip';
import { Toaster } from '@v3/components/ui/sonner';
import { usePasteMedia } from '@v3/media/use-paste-media';
import { useEditor } from '@v3/editor/use-editor';
import { EditorCore } from '@v3/core';
import { ZERO_MEDIA_TIME } from '@v3/wasm';
import {
  applyStudioThemeToDocument,
  STUDIO_UI_THEME,
  syncStudioAccentScope,
  useStudioAccentSync,
} from '@v3/hooks/use-studio-theme';
import { isCreatorEmbeddedStudio } from '@v3/compat/studio-runtime';
import {
  createPreviewOverlayControl,
  isPreviewOverlayVisible,
  mergePreviewOverlaySources,
} from '@v3/preview/overlays';
import { usePreviewStore } from '@v3/preview/preview-store';
import { getGuidePreviewOverlaySource } from '@v3/guides';
import {
  bookmarkNotesPreviewOverlay,
  getBookmarkPreviewOverlaySource,
} from '@v3/timeline/bookmarks/index';

type Props = {
  projectId?: string;
  allowCreateFallback?: boolean;
  onProjectNameChange?: (name: string) => void | Promise<void>;
  luminaRightPanel?: StudioLuminaRightPanel;
  onLuminaRightPanelChange?: (panel: StudioLuminaRightPanel) => void;
  luminaSidebarSurface?: StudioLuminaSidebarSurface;
  onLuminaSidebarSurfaceChange?: (surface: StudioLuminaSidebarSurface) => void;
  onActiveProjectChange?: (projectId: string) => void;
};

function ActiveProjectObserver({ onChange }: { onChange?: (projectId: string) => void }) {
  const activeProjectId = useEditor((editor) => editor.project.getActiveOrNull()?.metadata.id);
  useEffect(() => {
    if (activeProjectId) onChange?.(activeProjectId);
  }, [activeProjectId, onChange]);
  return null;
}

import {
	STUDIO_DEFAULT_PROJECT_SENTINEL,
} from '@v3/project/default-project-id';

// Alias token của engine editor sang design token thuộc Creator Studio.
const DARK_TOKENS: CSSProperties = {
  ['--background' as string]: 'var(--kb-bg)',
  ['--foreground' as string]: 'var(--kb-text)',
  ['--card' as string]: 'var(--kb-surface-raised)',
  ['--card-foreground' as string]: 'var(--kb-text)',
  ['--popover' as string]: 'var(--kb-surface-overlay)',
  ['--popover-hover' as string]: 'var(--kb-surface-modal)',
  ['--popover-foreground' as string]: 'var(--kb-text)',
  ['--primary' as string]: 'var(--studio-accent)',
  ['--primary-foreground' as string]: 'var(--kb-bamboo-fg, #0e0e0e)',
  ['--primary-muted' as string]: 'var(--studio-accent-soft)',
  ['--secondary' as string]: 'var(--kb-surface-overlay)',
  ['--secondary-border' as string]: 'var(--kb-border)',
  ['--secondary-foreground' as string]: 'var(--kb-text)',
  ['--muted' as string]: 'var(--kb-surface-alt)',
  ['--muted-foreground' as string]: 'var(--kb-text-muted)',
  ['--accent' as string]: 'var(--kb-surface-raised)',
  ['--accent-foreground' as string]: 'var(--kb-text)',
  ['--studio-canvas-well' as string]: 'var(--kb-surface-sunken)',
  ['--destructive' as string]: 'var(--kb-danger)',
  ['--destructive-foreground' as string]: 'var(--kb-text-inverse)',
  ['--border' as string]: 'var(--kb-border)',
  ['--border-subtle' as string]: 'var(--kb-border-subtle)',
  ['--input' as string]: 'var(--kb-bg)',
  ['--ring' as string]: 'var(--studio-accent)',
  ['--studio-rail-active' as string]: 'var(--studio-accent)',
  ['--studio-rail-active-bg' as string]: 'var(--studio-accent-soft)',
  ['--studio-panel-header' as string]: 'var(--kb-surface-alt)',
  ['--sidebar-background' as string]: 'var(--kb-bg)',
  ['--sidebar-accent' as string]: 'var(--kb-surface-alt)',
  ['--sidebar-border' as string]: 'var(--kb-border)',
  background: 'var(--kb-bg)',
  color: 'var(--kb-text)',
};

export default function EditorRoot({
  projectId = STUDIO_DEFAULT_PROJECT_SENTINEL,
  allowCreateFallback,
  onProjectNameChange,
  luminaRightPanel,
  onLuminaRightPanelChange,
  luminaSidebarSurface,
  onLuminaSidebarSurfaceChange,
  onActiveProjectChange,
}: Props) {
  const embedded = isCreatorEmbeddedStudio();

  useEffect(() => {
    installStudioAiApi();
  }, []);

  // Rời Studio (EditorRoot unmount) → dọn singleton: dừng RAF playback,
  // đóng AudioContext + sink, ngắt vòng save. Deps [] để CHỈ chạy khi unmount
  // thật, không phải khi đổi project. Mở lại Studio → getInstance() dựng mới.
  useEffect(() => {
    const ownedEditor = EditorCore.getInstance();

    return () => {
      EditorCore.destroyInstance(ownedEditor);
    };
  }, []);

  useEffect(() => {
    applyStudioThemeToDocument(STUDIO_UI_THEME);
    syncStudioAccentScope(STUDIO_UI_THEME);
  }, []);

  useStudioAccentSync();

  return (
    <div
      className="media-studio-v3-root h-full w-full"
      data-theme={STUDIO_UI_THEME}
      data-creator-embedded={embedded ? '1' : undefined}
      style={DARK_TOKENS}
    >
      <TooltipProvider>
        <EditorProvider
          projectId={projectId}
          allowCreateFallback={allowCreateFallback}
        >
          <ActiveProjectObserver onChange={onActiveProjectChange} />
          <div className="bg-background text-foreground flex h-full w-full flex-col overflow-hidden">
            <DegradedRendererBanner />
            <EditorHeader
              lumina
              onProjectNameChange={onProjectNameChange}
            />
            <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
              <EditorLayout
                luminaRightPanel={luminaRightPanel}
                onLuminaRightPanelChange={onLuminaRightPanelChange}
                luminaSidebarSurface={luminaSidebarSurface}
                onLuminaSidebarSurfaceChange={onLuminaSidebarSurfaceChange}
              />
            </div>
            {!embedded ? <Onboarding /> : null}
            <MigrationDialog />
          </div>
          <Toaster />
        </EditorProvider>
      </TooltipProvider>
    </div>
  );
}

function DegradedRendererBanner() {
  const isDegraded = useEditor((e) => e.renderer.isDegraded);
  const [dismissed, setDismissed] = useState(false);
  if (!isDegraded || dismissed) return null;

  return (
    <div className="bg-accent border-b h-9 flex items-center justify-center gap-2 text-kb-xs text-muted-foreground">
      <span>For best performance, run Creator on a discrete GPU.</span>
      <Button
        variant="text"
        size="icon"
        className="p-0 w-auto [&_svg]:size-3.5"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss"
      >
        <HugeiconsIcon icon={Cancel01Icon} />
      </Button>
    </div>
  );
}

function EditorLayout({
  luminaRightPanel,
  onLuminaRightPanelChange,
  luminaSidebarSurface,
  onLuminaSidebarSurfaceChange,
}: {
  luminaRightPanel?: StudioLuminaRightPanel;
  onLuminaRightPanelChange?: (panel: StudioLuminaRightPanel) => void;
  luminaSidebarSurface?: StudioLuminaSidebarSurface;
  onLuminaSidebarSurfaceChange?: (surface: StudioLuminaSidebarSurface) => void;
}) {
  usePasteMedia();

  const activeScene = useEditor((editor) => editor.scenes.getActiveSceneOrNull());

  const activeGuide = usePreviewStore((state) => state.activeGuide);
  const overlays = usePreviewStore((state) => state.overlays);
  const setOverlayVisibility = usePreviewStore((state) => state.setOverlayVisibility);
  const showBookmarkNotes = isPreviewOverlayVisible({
    overlay: bookmarkNotesPreviewOverlay,
    overlays,
  });
  // Perf 24/05: chỉ subscribe playback time (đổi ~60fps khi đang phát) KHI
  // overlay bookmark-notes đang hiện — đây là consumer DUY NHẤT của currentTime.
  // Khi ẩn (mặc định) selector trả ZERO ổn định → isShallowEqual chặn re-render
  // → EditorLayout KHÔNG re-render + recompute overlaySource 60fps lúc phát.
  const currentTime = useEditor((editor) =>
    showBookmarkNotes ? editor.playback.getCurrentTime() : ZERO_MEDIA_TIME,
  );

  const overlaySource = useMemo(
    () =>
      mergePreviewOverlaySources({
        sources: [
          getGuidePreviewOverlaySource({ guideId: activeGuide }),
          activeScene
            ? getBookmarkPreviewOverlaySource({
                bookmarks: activeScene.bookmarks,
                time: currentTime,
                isVisible: showBookmarkNotes,
              })
            : { definitions: [bookmarkNotesPreviewOverlay], instances: [] },
        ],
      }),
    [activeGuide, activeScene, currentTime, showBookmarkNotes],
  );

  const overlayControls = useMemo(
    () =>
      overlaySource.definitions.map((overlay) =>
        createPreviewOverlayControl({ overlay, overlays }),
      ),
    [overlaySource.definitions, overlays],
  );

  const previewBlock = (
    <div className="studio-editor-col-preview min-h-0 min-w-0 flex-1 overflow-hidden">
      <PreviewPanel
        chromeVariant="lumina"
        overlayControls={overlayControls}
        overlayInstances={overlaySource.instances}
        onOverlayVisibilityChange={setOverlayVisibility}
      />
    </div>
  );

  return (
    <div className="studio-lumina-shell flex size-full min-h-0 flex-col">
      <div className="studio-editor-workspace studio-editor-workspace--lumina min-h-0 flex-1">
        <StudioLuminaAssetsSidebar
          surface={luminaSidebarSurface}
          panel={luminaRightPanel}
          onRightPanelChange={onLuminaRightPanelChange}
          onSurfaceChange={onLuminaSidebarSurfaceChange}
        />
        <div className="studio-editor-center flex min-h-0 min-w-0 flex-col bg-background">
          {previewBlock}
          <div className="studio-timeline-dock min-h-0 shrink-0 overflow-hidden bg-card">
            <StudioLuminaTimeline />
          </div>
        </div>
      </div>
      <StudioLuminaStatusBar />
    </div>
  );
}
