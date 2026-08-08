import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  ChevronLeft, FileText, Check, Loader2, Copy, Edit, Send, PlayCircle, Pause,
  CheckCircle2, Layers, PanelRightOpen, Settings,
} from '@ui/icons/lucide';
import type { ScriptUploadProgress } from '../components/ScriptToolbar';

export type StudioTopbarPart = 'full' | 'chrome-left' | 'chrome-right';

interface Props {
  mode?: 'legacy' | 'creator';
  titleEditable?: boolean;
  creatorActions?: React.ReactNode;
  allowRightPanel?: boolean;
  scriptName: string;
  scriptTitle: string;
  onTitleChange: (value: string) => void;
  saved: boolean;
  aiModeOn: boolean;
  onBack: () => void;

  onCopy: () => void;
  onGenerateTexts: () => void;
  isGeneratingTexts: boolean;

  canPushToAutoEdit: boolean;
  onPushToAutoEdit: () => void;
  pushingAutoEdit: boolean;

  existingTask: any;
  isThisScriptRunning: boolean;
  onStartDeepWork: () => void;
  onCompleteTask: () => void;
  timerLabels: { start: string; pause: string; resume: string; complete: string };

  outlineOpen: boolean;
  onToggleOutline: () => void;
  panelOpen: boolean;
  onTogglePanel: () => void;
  onOpenPromptSettings: () => void;

  uploadProgress?: ScriptUploadProgress | null;
  chromePart?: StudioTopbarPart;
  theme?: 'light' | 'dark';
}

const StudioTopbar: React.FC<Props> = ({
  scriptName, scriptTitle, onTitleChange, saved, aiModeOn, onBack,
  onCopy, onGenerateTexts, isGeneratingTexts,
  canPushToAutoEdit, onPushToAutoEdit, pushingAutoEdit,
  existingTask, isThisScriptRunning, onStartDeepWork, onCompleteTask, timerLabels,
  outlineOpen, onToggleOutline, panelOpen, onTogglePanel, onOpenPromptSettings, uploadProgress,
  mode = 'legacy', titleEditable = true, creatorActions, allowRightPanel = false,
  chromePart = 'full', theme = 'light',
}) => {
  const { t } = useTranslation();
  const uploadPercent = Math.max(0, Math.min(100, uploadProgress?.percent ?? 0));
  const displayTitle = (scriptTitle || scriptName || '').trim() || t('scriptStudio.defaultTitle');

  const left = (
    <>
      <button className="iconbtn" title={t('scriptStudio.back')} onClick={onBack}><ChevronLeft size={17} /></button>
      <div className="tb-divider" />
      <div className="doc-id">
        <span className="doc-mark"><FileText size={17} /></span>
        {titleEditable ? (
          <input
            className="doc-name doc-name-input"
            value={scriptTitle || scriptName || ''}
            onChange={(e) => onTitleChange(e.target.value)}
            aria-label={t('scriptStudio.titleAria')}
            spellCheck={false}
            title={displayTitle}
          />
        ) : (
          <span className="doc-name" title={displayTitle}>{displayTitle}</span>
        )}
        <span className={'badge ' + (mode === 'creator' || aiModeOn ? 'ai' : 'draft')}>
          <span className="dot" />{t(mode === 'creator' ? 'scriptStudio.mode.proactive' : aiModeOn ? 'scriptStudio.mode.compare' : 'scriptStudio.mode.draft')}
        </span>
      </div>
      <span className="save-state">
        {saved ? <span className="ico"><Check size={14} /></span> : <span className="ico spin"><Loader2 size={14} /></span>}
        {t(saved ? 'scriptStudio.save.saved' : 'scriptStudio.save.saving')}
      </span>
    </>
  );

  const outlineButton = (
    <button
      className={'iconbtn' + (outlineOpen ? ' is-active' : '')}
      title={t(outlineOpen ? 'scriptStudio.topbar.hideOutline' : 'scriptStudio.topbar.showOutline')}
      onClick={onToggleOutline}
    >
      <Layers size={16} />
    </button>
  );

  const right = mode === 'creator' ? (
    <>
      {creatorActions}
      {outlineButton}
      {allowRightPanel ? (
        <button className={'iconbtn' + (panelOpen ? ' is-active' : '')} title={t(panelOpen ? 'scriptStudio.topbar.hidePanel' : 'scriptStudio.topbar.showPanel')} onClick={onTogglePanel}>
          <PanelRightOpen size={16} />
        </button>
      ) : null}
      <button className="iconbtn" title={t('scriptStudio.topbar.openDirector')} onClick={onOpenPromptSettings}><Settings size={16} /></button>
    </>
  ) : (
    <>
      {uploadProgress && (
        <div
          title={uploadProgress.fileName || uploadProgress.message || t('scriptStudio.topbar.uploading')}
          className="tb-upload"
        >
          <div className="tb-upload-row">
            {uploadProgress.active && <Loader2 size={11} className="spin" />}
            <span className="tb-upload-msg">
              {uploadProgress.message || uploadProgress.fileName || t('scriptStudio.topbar.uploading')}
            </span>
            <span className="tb-upload-pct">{uploadPercent.toFixed(uploadPercent % 1 ? 1 : 0)}%</span>
          </div>
          <div className="tb-upload-bar">
            <span style={{ width: `${uploadPercent}%` }} />
          </div>
        </div>
      )}

      <button className="iconbtn" title={t('scriptStudio.topbar.copy')} onClick={onCopy}><Copy size={16} /></button>
      <button className="iconbtn" title={t('scriptStudio.topbar.generateTexts')} onClick={onGenerateTexts} disabled={isGeneratingTexts}>
        {isGeneratingTexts ? <Loader2 size={16} className="spin" /> : <Edit size={16} />}
      </button>
      <button
        className="iconbtn"
        title={t(canPushToAutoEdit ? 'scriptStudio.topbar.push' : 'scriptStudio.topbar.pushUnavailable')}
        onClick={onPushToAutoEdit}
        disabled={!canPushToAutoEdit || pushingAutoEdit}
      >
        {pushingAutoEdit ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
      </button>

      <div className="tb-divider" />

      {existingTask ? (
        <>
          <button
            className={'iconbtn' + (isThisScriptRunning ? ' amber is-active' : '')}
            title={isThisScriptRunning ? timerLabels.pause : timerLabels.resume}
            onClick={onStartDeepWork}
          >
            {isThisScriptRunning ? <Pause size={16} /> : <PlayCircle size={16} />}
          </button>
          <button className="iconbtn" title={timerLabels.complete} onClick={onCompleteTask}><CheckCircle2 size={16} /></button>
        </>
      ) : (
        <button className="iconbtn" title={timerLabels.start} onClick={onStartDeepWork}><PlayCircle size={16} /></button>
      )}

      <div className="tb-divider" />

      {outlineButton}
      <button className={'iconbtn' + (panelOpen ? ' is-active' : '')} title={t(panelOpen ? 'scriptStudio.topbar.hidePanel' : 'scriptStudio.topbar.showPanel')} onClick={onTogglePanel}>
        <PanelRightOpen size={16} />
      </button>
      <button className="iconbtn" title={t('scriptStudio.topbar.promptSettings')} onClick={onOpenPromptSettings}><Settings size={16} /></button>
    </>
  );

  if (chromePart === 'chrome-left') {
    return (
      <div className="kg-script-studio studio-chrome-slot" data-theme={theme} style={{ display: 'contents' }}>
        <div className="studio-chrome-left">{left}</div>
      </div>
    );
  }

  if (chromePart === 'chrome-right') {
    return (
      <div className="kg-script-studio studio-chrome-slot" data-theme={theme} style={{ display: 'contents' }}>
        <div className="studio-chrome-right">{right}</div>
      </div>
    );
  }

  return (
    <div className="topbar">
      <div className="tb-left">{left}</div>
      <div className="tb-right">{right}</div>
    </div>
  );
};

export default StudioTopbar;
