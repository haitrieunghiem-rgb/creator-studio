import React from 'react';
import { Copy, Loader2, Edit, FolderOpen, PlayCircle, Pause, CheckCircle2, Bot, BotOff, Settings, Send } from '@ui/icons/lucide';

/** Toolbar redesign: ẩn gửi Auto Edit + timer (chỉ giữ copy / AI col-3 / rewrite / settings). */
const REDESIGN_TOOLBAR_MINIMAL = true;

export interface ScriptUploadProgress {
  active: boolean;
  phase?: string;
  fileName?: string;
  uploadedBytes?: number;
  totalBytes?: number;
  percent: number;
  message?: string;
}

/** Mot file trong batch upload: phase tracking + link sau khi xong. */
export interface ScriptUploadJob {
  fileName: string;
  phase: 'pending' | 'uploading' | 'finalizing' | 'done' | 'error';
  percent: number;
  uploadedBytes?: number;
  totalBytes?: number;
  webViewLink?: string;
  error?: string;
}

export interface ScriptUploadBatch {
  uploadId: string;
  totalFiles: number;
  jobs: ScriptUploadJob[];
  finished: boolean;
}

interface Props {
  /** `redesign` = chỉ icon bar (floating panel); `legacy` = title + folder + icons. */
  variant?: 'legacy' | 'redesign';
  isDarkMode: boolean;
  t: any;
  activeScript: any;
  updateActiveScript: (field: string, value: any) => void;
  copyToExcel: () => void;
  openFolderPicker: () => void;
  generateSentenceTexts: () => void;
  isGeneratingTexts: boolean;
  aiModeOn: boolean;
  toggleAiMode: () => void;
  onOpenPromptSettings: () => void;
  existingTask: any;
  handleStartDeepWork: () => void;
  isThisScriptRunning: boolean;
  handleCompleteScriptTask: () => void;
  uploadProgress?: ScriptUploadProgress | null;
  /**
   * Mở Studio và chuyển kịch bản hiện tại sang luồng dựng.
   * trong dropdown. Disable neu bodyHtml rong.
   */
  onPushToAutoEdit?: () => void;
}

/**
 * Toolbar moi: title, source, Drive folder picker (cho upload "tu may"),
 * 1 nut AI tao text col-3 (tieu de section user go tay, khong AI), copy, deep-work timer.
 */
export const ScriptToolbar: React.FC<Props> = ({
  variant = 'legacy',
  isDarkMode, t, activeScript, updateActiveScript,
  copyToExcel, openFolderPicker, generateSentenceTexts,
  isGeneratingTexts,
  aiModeOn, toggleAiMode, onOpenPromptSettings,
  existingTask, handleStartDeepWork, isThisScriptRunning, handleCompleteScriptTask,
  uploadProgress, onPushToAutoEdit,
}) => {
  const folderName = activeScript.driveFolder?.name as string | undefined;
  const uploadPercent = Math.max(0, Math.min(100, uploadProgress?.percent ?? 0));
  const uploadLabel = uploadProgress?.message
    || (uploadProgress?.phase === 'finalizing'
      ? 'Dang tao link...'
      : uploadProgress?.fileName
        ? `Upload: ${uploadProgress.fileName}`
        : 'Dang upload...');
  const formatBytes = (value?: number) => {
    if (!value || value < 0) return '';
    if (value >= 1024 * 1024 * 1024) return `${(value / 1024 / 1024 / 1024).toFixed(1)}GB`;
    return `${(value / 1024 / 1024).toFixed(1)}MB`;
  };

  const canPushToAutoEdit = !!onPushToAutoEdit && !!(activeScript?.bodyHtml || '').trim();

  const iconBar = (
        <div
          className={
            variant === 'redesign'
              ? 'inline-flex items-center gap-0.5 rounded-md border border-[var(--kb-border-subtle)] bg-[var(--kb-surface-alt)] p-1'
              : `flex items-center gap-1 border rounded-kb-card p-1 shadow-sm h-[36px] bg-[var(--kb-surface-overlay)] border-[var(--kb-border)]`
          }
        >
          <button onClick={copyToExcel} title="Copy (Saira)" className={`p-1.5 rounded-md transition-colors active:scale-[0.97] ${variant === 'redesign' ? 'text-[var(--kb-text-muted)] hover:bg-[var(--kb-accent-soft)] hover:text-[var(--kb-accent)]' : (isDarkMode ? 'hover:bg-white/10 text-[var(--kb-success)]' : 'hover:bg-[var(--kb-success-soft)] text-[var(--kb-success)]')}`}>
            <Copy size={16} />
          </button>
          <button onClick={generateSentenceTexts} disabled={isGeneratingTexts} title="Tao text AI (col 3 trong copy)" className={`p-1.5 rounded-md transition-colors active:scale-[0.97] disabled:opacity-50 ${variant === 'redesign' ? 'text-[var(--kb-text-muted)] hover:bg-[var(--kb-accent-soft)] hover:text-[var(--kb-accent)]' : 'text-[var(--kb-bamboo)] hover:bg-[var(--kb-bamboo-soft)]'}`}>
            {isGeneratingTexts ? <Loader2 size={16} className="kg-loading" /> : <Edit size={16} />}
          </button>
          <button
            onClick={toggleAiMode}
            title={aiModeOn ? 'Dong panel AI viet lai' : 'Bat AI viet lai (split + auto gen)'}
            className={`p-1.5 rounded-md transition-colors active:scale-[0.97] ${
              aiModeOn
                ? (variant === 'redesign' ? 'bg-[var(--kb-accent-soft)] text-[var(--kb-accent)]' : 'bg-[var(--kb-accent-soft)] text-[var(--kb-accent-text)]')
                : (variant === 'redesign' ? 'text-[var(--kb-text-muted)] hover:bg-[var(--kb-accent-soft)] hover:text-[var(--kb-accent)]' : 'hover:bg-[var(--kb-accent-soft)] hover:text-[var(--kb-accent)] text-[var(--kb-accent)]')
            }`}
          >
            {aiModeOn ? <BotOff size={16} /> : <Bot size={16} />}
          </button>
          <button
            onClick={onOpenPromptSettings}
            title="Sua prompt AI mac dinh"
            className={`p-1.5 rounded-md transition-colors active:scale-[0.97] ${
              variant === 'redesign' ? 'text-[var(--kb-text-muted)] hover:bg-[var(--kb-accent-soft)] hover:text-[var(--kb-accent)]' : 'hover:bg-[var(--kb-accent-soft)] hover:text-[var(--kb-accent)] text-[var(--kb-text-muted)]'
            }`}
          >
            <Settings size={16} />
          </button>

          {!(variant === 'redesign' && REDESIGN_TOOLBAR_MINIMAL) && onPushToAutoEdit && (
            <>
              <span className="mx-1 h-[18px] w-px bg-[var(--kb-border-subtle)]" aria-hidden />
              <button
                onClick={onPushToAutoEdit}
                disabled={!canPushToAutoEdit}
                title={canPushToAutoEdit
                  ? 'Mo Creator Studio (Auto Edit) va tu chon kich ban nay trong dropdown'
                  : 'Kich ban rong - khong the day sang Auto Edit'}
                className={`p-1.5 rounded-md transition-colors active:scale-[0.97] disabled:opacity-30 disabled:cursor-not-allowed ${
                  variant === 'redesign' ? 'text-[var(--kb-text-muted)] hover:bg-[var(--kb-accent-soft)] hover:text-[var(--kb-accent)]' : 'hover:bg-[var(--kb-accent-soft)] hover:text-[var(--kb-accent)] text-[var(--kb-accent)]'
                }`}
              >
                <Send size={16} />
              </button>
            </>
          )}

          {!(variant === 'redesign' && REDESIGN_TOOLBAR_MINIMAL) && (
            <>
              <span className="mx-1 h-[18px] w-px bg-[var(--kb-border-subtle)]" aria-hidden />

              {existingTask ? (
                <>
                  <button onClick={handleStartDeepWork} title={isThisScriptRunning ? t.pauseTimer : t.resumeTimer} className={`p-1.5 rounded-md transition-all active:scale-[0.97] ${isThisScriptRunning ? 'bg-[var(--kb-accent-soft)] text-[var(--kb-accent)] animate-pulse' : (variant === 'redesign' ? 'text-[var(--kb-text-muted)] hover:bg-[var(--kb-accent-soft)] hover:text-[var(--kb-accent)]' : 'hover:bg-[var(--kb-accent-soft)] hover:text-[var(--kb-accent)] text-[var(--kb-text-muted)]')}`}>
                    {isThisScriptRunning ? <Pause size={16} /> : <PlayCircle size={16} />}
                  </button>
                  <button onClick={handleCompleteScriptTask} title={t.completeTask} className={`p-1.5 rounded-md transition-all active:scale-[0.97] ${variant === 'redesign' ? 'text-[var(--kb-text-muted)] hover:bg-[var(--kb-accent-soft)] hover:text-[var(--kb-accent)]' : (isDarkMode ? 'hover:bg-[var(--kb-success-soft)] text-[var(--kb-success)]' : 'hover:bg-[var(--kb-success-soft)] text-[var(--kb-success)]')}`}>
                    <CheckCircle2 size={16} />
                  </button>
                </>
              ) : (
                <button onClick={handleStartDeepWork} title={t.timerStart} className={`p-1.5 rounded-md transition-all active:scale-[0.97] ${variant === 'redesign' ? 'text-[var(--kb-text-muted)] hover:bg-[var(--kb-accent-soft)] hover:text-[var(--kb-accent)]' : 'hover:bg-[var(--kb-accent-soft)] hover:text-[var(--kb-accent)] text-[var(--kb-text-muted)]'}`}>
                  <PlayCircle size={16} />
                </button>
              )}
            </>
          )}
        </div>
  );

  if (variant === 'redesign') {
    return (
      <div className="flex flex-none items-center gap-2">
        {uploadProgress && (
          <div
            className="flex h-9 min-w-[140px] max-w-[220px] flex-col justify-center gap-1 rounded-md border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] px-3 py-1.5 text-kb-2xs text-[var(--kb-text-muted)]"
            title={uploadProgress.fileName || uploadLabel}
          >
            <div className="flex items-center gap-2 leading-none">
              {uploadProgress.active && <Loader2 size={12} className="kg-loading flex-none text-[var(--kb-info)]" />}
              <span className="min-w-0 flex-1 truncate">{uploadLabel}</span>
              <span className="font-mono tabular-nums">{uploadPercent.toFixed(uploadPercent % 1 ? 1 : 0)}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[var(--kb-overlay-soft)]">
              <div className="h-full rounded-full bg-[var(--kb-accent)] transition-[width] duration-200" style={{ width: `${uploadPercent}%` }} />
            </div>
          </div>
        )}
        {iconBar}
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-2 mb-3 text-kb-sm font-normal text-[var(--kb-text)]`}>
      {/* Hang 1: Title (full width) */}
      <div className="flex items-center border rounded-kb-card px-3 shadow-sm h-[36px] bg-[var(--kb-surface-overlay)] border-[var(--kb-border)]">
        <span className="w-20 opacity-90 text-[var(--kb-text-muted)] text-kb-2xs uppercase">{t.titleLabel}</span>
        <input className={`flex-1 bg-transparent p-1 outline-none text-kb-sm text-[var(--kb-text)]`} value={activeScript.title || ''} onChange={(e) => updateActiveScript('title', e.target.value)} />
      </div>

      {/* Hang 2: Drive folder + Action toolbar */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          onClick={openFolderPicker}
          className={`flex items-center gap-1.5 px-3 h-[36px] rounded-kb-card border shadow-sm text-kb-sm transition-colors ${
            'bg-[var(--kb-surface-overlay)] border-[var(--kb-border)] text-[var(--kb-text-muted)] hover:text-[var(--kb-bamboo)] hover:border-[var(--kb-bamboo)]'
          }`}
          title="Chon folder Drive dich cho upload tu may"
        >
          <FolderOpen size={14} className="text-[var(--kb-text-muted)]" />
          <span className="truncate max-w-[200px]">{folderName ? `Folder: ${folderName}` : 'Chon Drive folder'}</span>
        </button>

        {uploadProgress && (
          <div
            className="min-w-[190px] max-w-[280px] h-[36px] px-3 py-1.5 rounded-kb-card border shadow-sm flex flex-col justify-center gap-1 bg-[var(--kb-surface-overlay)] border-[var(--kb-border)] text-[var(--kb-text)]"
            title={uploadProgress.fileName || uploadLabel}
          >
            <div className="flex items-center gap-2 text-kb-2xs leading-none">
              {uploadProgress.active && <Loader2 size={12} className="kg-loading flex-none text-[var(--kb-accent)]" />}
              <span className="truncate flex-1">{uploadLabel}</span>
              <span className="font-mono tabular-nums">{uploadPercent.toFixed(uploadPercent % 1 ? 1 : 0)}%</span>
            </div>
            <div className={`h-1.5 overflow-hidden rounded-full bg-[var(--kb-overlay-soft)]`}>
              <div
                className="h-full rounded-full bg-[var(--kb-accent)] transition-[width] duration-200"
                style={{ width: `${uploadPercent}%` }}
              />
            </div>
            {uploadProgress.totalBytes ? (
              <div className="sr-only">
                {formatBytes(uploadProgress.uploadedBytes)} / {formatBytes(uploadProgress.totalBytes)}
              </div>
            ) : null}
          </div>
        )}

        {iconBar}
      </div>
    </div>
  );
};
