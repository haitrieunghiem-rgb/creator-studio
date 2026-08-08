import { useEffect, useRef, useState } from 'react';
import { LogicalSize } from '@tauri-apps/api/dpi';
import { getCurrentWindow } from '@tauri-apps/api/window';
import MacWindowControls from '@ui/components/MacWindowControlsBase';
import { Settings } from '@ui/icons/lucide';
import { useStudioChromeSlots } from '@ui/features/mediaStudio/shell/studioChromeContext';
import type { WorkspaceId } from './contracts';
import './creatorClassicChrome.css';

type CreatorWindowChromeProps = {
  workspace: WorkspaceId;
  onWorkspaceChange: (workspace: WorkspaceId) => void;
  navigationBusy?: boolean;
  workspaceChangeDisabledReason?: string;
  studioDisabledReason?: string;
  onRunAi?: () => void;
  aiBusy?: boolean;
  aiDisabled?: boolean;
  onOpenSettings?: () => void;
};

const workspaceLabels: Record<WorkspaceId, string> = {
  library: 'Thư viện',
  script: 'Kịch bản',
  studio: 'Studio',
};

const WINDOW_MIN = { width: 960, height: 600 };
const WINDOW_MAX = { width: 1_120, height: 680 };
const WINDOW_WORK_AREA_RATIO = 0.82;

function workspaceWindowSize(): LogicalSize {
  return new LogicalSize(
    Math.max(WINDOW_MIN.width, Math.min(WINDOW_MAX.width, Math.round(screen.availWidth * WINDOW_WORK_AREA_RATIO))),
    Math.max(WINDOW_MIN.height, Math.min(WINDOW_MAX.height, Math.round(screen.availHeight * WINDOW_WORK_AREA_RATIO))),
  );
}

function runWindowCommand(
  command: (appWindow: ReturnType<typeof getCurrentWindow>) => Promise<void>,
): void {
  const report = (error: unknown) => {
    console.error('[CreatorWindowChrome] Không thể điều khiển cửa sổ:', error);
  };
  try {
    void command(getCurrentWindow()).catch(report);
  } catch (error) {
    report(error);
  }
}

export function CreatorWindowChrome({
  workspace,
  onWorkspaceChange,
  navigationBusy = false,
  workspaceChangeDisabledReason = '',
  studioDisabledReason = '',
  onRunAi,
  aiBusy = false,
  aiDisabled = false,
  onOpenSettings,
}: CreatorWindowChromeProps) {
  const studioChrome = useStudioChromeSlots();
  const ownsWindowChrome = true;
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const workspaceMenuRef = useRef<HTMLDivElement>(null);
  const explanationId = studioDisabledReason ? 'creator-studio-block-reason' : undefined;

  useEffect(() => {
    if (!ownsWindowChrome) return;
    runWindowCommand((appWindow) => appWindow.setSize(workspaceWindowSize()));
  }, [ownsWindowChrome, workspace]);

  useEffect(() => {
    if (!workspaceMenuOpen) return undefined;
    const closeOutside = (event: MouseEvent) => {
      if (!workspaceMenuRef.current?.contains(event.target as Node)) setWorkspaceMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setWorkspaceMenuOpen(false);
    };
    document.addEventListener('mousedown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [workspaceMenuOpen]);

  return (
    <header
      className="creator-window-chrome"
      aria-label="Thanh cửa sổ Creator Studio"
      data-tauri-drag-region=""
    >
      {ownsWindowChrome ? <MacWindowControls
        className="creator-window-chrome__traffic"
        layout="inline"
        onClose={() => runWindowCommand((appWindow) => appWindow.close())}
        onMinimize={() => runWindowCommand((appWindow) => appWindow.minimize())}
        onMaximize={() => runWindowCommand((appWindow) => appWindow.toggleMaximize())}
        controlLabels={{
          maximize: {
            label: 'Phóng to hoặc khôi phục',
            title: 'Phóng to hoặc khôi phục cửa sổ',
          },
        }}
      /> : null}

      <div
        className="creator-window-chrome__left"
        data-chrome-drag-surface=""
        data-tauri-drag-region={ownsWindowChrome ? '' : undefined}
      >
        <div className="creator-window-chrome__workspace-select" ref={workspaceMenuRef}>
          <button
            type="button"
            className="creator-window-chrome__workspace-trigger"
            aria-label="Khu vực đang mở"
            data-workspace-select=""
            disabled={navigationBusy}
            aria-haspopup="menu"
            aria-expanded={workspaceMenuOpen}
            aria-describedby={explanationId}
            onClick={() => setWorkspaceMenuOpen((open) => !open)}
          >
            <span>{workspaceLabels[workspace]}</span>
          </button>
          {workspaceMenuOpen ? (
            <div className="creator-window-chrome__workspace-menu" role="menu" aria-label="Chọn khu vực">
              {(Object.keys(workspaceLabels) as WorkspaceId[]).map((id) => (
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={id === workspace}
                  data-workspace-option={id}
                  data-active={id === workspace ? 'true' : undefined}
                  disabled={id !== workspace && Boolean(workspaceChangeDisabledReason)}
                  title={id !== workspace ? workspaceChangeDisabledReason || undefined : undefined}
                  key={id}
                  onClick={() => {
                    setWorkspaceMenuOpen(false);
                    if (id !== workspace) onWorkspaceChange(id);
                  }}
                >
                  {workspaceLabels[id]}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div ref={studioChrome?.registerLeft} className="creator-window-chrome__left-slot" data-kg-chrome-toolbar="" />
      </div>

      <div
        className="creator-window-chrome__drag-surface"
        data-chrome-drag-surface=""
        data-tauri-drag-region={ownsWindowChrome ? '' : undefined}
        aria-hidden
      />

      <nav className="creator-window-chrome__actions" aria-label="Điều hướng Creator">
        <div ref={studioChrome?.registerRight} className="creator-window-chrome__right-slot" data-kg-chrome-actions="" />
        {onRunAi ? (
          <button type="button" className="creator-window-chrome__ai-action" data-ai-action="" disabled={aiDisabled || aiBusy} aria-busy={aiBusy || undefined} onClick={onRunAi}>
            {aiBusy ? 'Đang dựng…' : 'AI Director'}
          </button>
        ) : null}
        {onOpenSettings ? (
          <span className="creator-window-chrome__settings-group">
            <button type="button" data-open-settings="" aria-label="Cài đặt Creator" onClick={onOpenSettings}>
              <Settings size={18} />
              <span className="creator-window-chrome__settings-label">Cài đặt</span>
            </button>
          </span>
        ) : null}
      </nav>
      {explanationId ? <span className="sr-only" id={explanationId}>{studioDisabledReason}</span> : null}
    </header>
  );
}
