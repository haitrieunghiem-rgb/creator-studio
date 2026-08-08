import React from 'react';
import { useTranslation } from 'react-i18next';
import { StickyNote, Sparkles, RefreshCw, ArrowLeftRight, Loader2 } from '@ui/icons/lucide';
import ScriptParagraphEditor, { type ScriptParagraphEditorHandle } from '../components/ScriptParagraphEditor';

interface Props {
  isDarkMode: boolean;
  /** true = tab "Trợ lý" (AI), false = tab "Ghi chú". */
  aiModeOn: boolean;
  onSelectNotes: () => void;
  onSelectAi: () => void;
  /** Ghi chú / brief / tư liệu (= script.info). */
  info: string;
  onInfoChange: (v: string) => void;
  /** AI rewrite. */
  aiVersion: string;
  onAiVersionChange: (html: string) => void;
  onRegenerate: () => void;
  regenerateDisabled?: boolean;
  regenerateDisabledReason?: string;
  isRewriting: boolean;
  onReplaceUserWithAi: () => void;
}

const StudioRightPanel: React.FC<Props> = ({
  isDarkMode, aiModeOn, onSelectNotes, onSelectAi,
  info, onInfoChange, aiVersion, onAiVersionChange, onRegenerate,
  regenerateDisabled, regenerateDisabledReason, isRewriting, onReplaceUserWithAi,
}) => {
  const { t } = useTranslation();
  const aiRef = React.useRef<ScriptParagraphEditorHandle | null>(null);
  const hasAi = !!aiVersion?.trim();

  return (
    <section className="sidepanel">
      <div className="tabs">
        <button className={'tab' + (!aiModeOn ? ' is-active' : '')} onClick={onSelectNotes}>
          <StickyNote size={15} />{t('scriptStudio.assistant.notes')}
        </button>
        <button className={'tab ai' + (aiModeOn ? ' is-active' : '')} onClick={onSelectAi}>
          <Sparkles size={15} />{t('scriptStudio.assistant.tab')}
        </button>
      </div>
      <div className="tabs-rule" />

      {!aiModeOn ? (
        <div className="panel-scroll" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="ref-source">
            <span className="ref-fav"><StickyNote size={16} /></span>
            <span className="meta">
              <div className="nm">{t('scriptStudio.assistant.notesTitle')}</div>
              <div className="url">{t('scriptStudio.assistant.notesMeta')}</div>
            </span>
          </div>
          <textarea
            className="notes-area"
            value={info}
            placeholder={t('scriptStudio.assistant.notesPlaceholder')}
            onChange={(e) => onInfoChange(e.target.value)}
          />
        </div>
      ) : (
        <div className="panel-scroll">
          <div className="ai-intro">
            <span className="badge-ai"><Sparkles size={16} />{t('scriptStudio.assistant.title')}</span>
            <p>{t('scriptStudio.assistant.description')}</p>
          </div>
          <div className="ai-actions">
            <button className="ai-btn primary" onClick={onRegenerate} disabled={isRewriting || regenerateDisabled} title={regenerateDisabled ? regenerateDisabledReason : undefined}>
              {isRewriting ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}
              {t(isRewriting ? 'scriptStudio.assistant.writing' : hasAi ? 'scriptStudio.assistant.rewrite' : 'scriptStudio.assistant.ask')}
            </button>
            <button className="ai-btn" onClick={onReplaceUserWithAi} disabled={!hasAi || isRewriting} title={t('scriptStudio.assistant.replaceTitle')}>
              <ArrowLeftRight size={15} />{t('scriptStudio.assistant.replace')}
            </button>
          </div>
          {hasAi ? (
            <div className="ai-version">
              <ScriptParagraphEditor
                ref={aiRef}
                variant="scene"
                value={aiVersion}
                onChange={onAiVersionChange}
                onContextMenuOnSelection={() => { /* no-op trong panel AI */ }}
                isDarkMode={isDarkMode}
                placeholder=""
              />
            </div>
          ) : (
            <div className="ai-empty">
              {isRewriting ? (<><Loader2 size={14} className="spin" />{t('scriptStudio.assistant.writing')}</>) : t('scriptStudio.assistant.empty')}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default StudioRightPanel;
