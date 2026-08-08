import { useCallback, useEffect, useRef, useState } from 'react';
import { Clapperboard, FileText as ScrollText, Library, Loader2 as LoaderCircle, Sparkles, X } from '@ui/icons/lucide';
import { StudioFloatingWindow } from '@v3/components/editor/StudioFloatingWindow';
import type {
  CreatorProject,
  TtsCredentialStatus,
  TtsJobEvent,
} from './contracts';
import { CreatorAiContextPanel } from './CreatorAiContextPanel';
import { VoiceControls } from './VoiceControls';
import './creatorDirectorDrawer.css';

export function CreatorDirectorDrawer({
  project,
  busy,
  status,
  credentialStatus,
  progress,
  ttsRunning,
  retryAvailable,
  onPrepareProject,
  onAiBusyChange,
  onVersionDirtyChange,
  onPatch,
  onRun,
  onSaveApiKey,
  onCancelTts,
  onRetryTts,
  onClose,
  floating = false,
}: {
  project: CreatorProject;
  busy: boolean;
  status: string;
  credentialStatus: TtsCredentialStatus | null;
  progress: TtsJobEvent | null;
  ttsRunning: boolean;
  retryAvailable: boolean;
  onPrepareProject: (projectId: string) => Promise<CreatorProject>;
  onAiBusyChange: (busy: boolean) => void;
  onVersionDirtyChange?: (dirty: boolean) => void;
  onPatch: (patch: Partial<CreatorProject>) => void;
  onRun: () => Promise<void>;
  onSaveApiKey: (apiKey: string) => Promise<boolean>;
  onCancelTts: () => Promise<boolean>;
  onRetryTts: () => Promise<boolean>;
  onClose: () => void;
  floating?: boolean;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [versionDirty, setVersionDirty] = useState(false);
  const handleVersionDirtyChange = useCallback((dirty: boolean) => {
    setVersionDirty(dirty);
    onVersionDirtyChange?.(dirty);
  }, [onVersionDirtyChange]);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (floating) return undefined;
    closeRef.current?.focus();
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [floating]);

  const content = (
    <>
      <div className="creator-director-scroll">
        <label>
          Đích cần đạt
          <textarea
            disabled={busy}
            value={project.brief}
            onChange={(event) => onPatch({ brief: event.target.value })}
            rows={7}
            maxLength={20_000}
            placeholder="Mô tả video, khán giả và điều không được làm…"
          />
        </label>
        <label>
          Tỷ lệ khung hình
          <select
            aria-label="Tỷ lệ khung hình"
            disabled={busy}
            value={project.outputSpec.aspectRatio}
            onChange={(event) => onPatch({ outputSpec: { aspectRatio: event.target.value as CreatorProject['outputSpec']['aspectRatio'] } })}
          >
            <option value="9:16">Dọc · 9:16</option>
            <option value="16:9">Ngang · 16:9</option>
            <option value="1:1">Vuông · 1:1</option>
          </select>
        </label>
        <CreatorAiContextPanel
          project={project}
          busy={busy}
          onPrepareProject={onPrepareProject}
          onAiBusyChange={onAiBusyChange}
          onVersionDirtyChange={handleVersionDirtyChange}
          onPatch={onPatch}
        />
        <div className="creator-director-context">
          <span><ScrollText size={14} />{project.script ? 'Có kịch bản' : 'AI sẽ đề xuất kịch bản'}</span>
          <span><Library size={14} />{project.assets.length} media</span>
          <span><Clapperboard size={14} />{project.directorPlan?.scenes.length ?? 0} cảnh</span>
        </div>
        <section className="creator-voice-section" aria-labelledby="creator-voice-title">
          <h3 id="creator-voice-title">Giọng và TTS</h3>
          <VoiceControls
            settings={project.voice.settings}
            credentialStatus={credentialStatus}
            progress={progress}
            running={ttsRunning}
            busy={busy}
            retryAvailable={retryAvailable}
            onSettingsChange={(settings) => onPatch({ voice: { ...project.voice, settings } })}
            onSaveApiKey={onSaveApiKey}
            onCancel={onCancelTts}
            onRetry={onRetryTts}
          />
        </section>
        {project.directorPlan?.status === 'needs-clarification' ? (
          <div className="creator-ai-question" role="status">
            <strong>AI cần một thông tin:</strong><span>{project.directorPlan.clarification}</span>
          </div>
        ) : null}
        <div className="creator-ai-status" role="status">{status}</div>
      </div>
      <footer>
        <button className="creator-director-run" disabled={busy || versionDirty || !project.brief.trim()} onClick={() => void onRun()}>
          {busy ? <LoaderCircle className="spin" size={17} /> : <Sparkles size={17} />}
          {busy ? 'AI đang tự dựng…' : 'Tự dựng'}
        </button>
      </footer>
    </>
  );

  if (floating) {
    return (
      <StudioFloatingWindow
        kind="workflow"
        title="AI Director"
        subtitle="Dựng bản nháp"
        onClose={onClose}
      >
        <div className="creator-director-floating-content creator-director-floating-content--scroll">
          {content}
        </div>
      </StudioFloatingWindow>
    );
  }

  return (
    <aside className="creator-director-drawer" role="dialog" aria-label="AI Director" aria-modal="false">
      <header>
        <div><Sparkles size={16} /><strong>AI Director</strong></div>
        <button ref={closeRef} className="creator-drawer-close" onClick={onClose} aria-label="Đóng AI Director"><X size={16} /></button>
      </header>
      {content}
    </aside>
  );
}
