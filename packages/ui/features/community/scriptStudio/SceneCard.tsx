import React, { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Film, RefreshCw, X } from '@ui/icons/lucide';
import ScriptParagraphEditor, { type ScriptParagraphEditorHandle } from '../components/ScriptParagraphEditor';
import { hydrateSceneVoice, type Scene } from './sceneModel';
import SourcePickerModal from './SourcePickerModal';
import type { SourceFileItem } from './useScriptSourceFolder';

type SegmentSlotLite = { sourceTag: string; inSec?: number; outSec?: number };

interface Props {
  allowSourceAssignment?: boolean;
  allowSegmentSourceAssignment?: boolean;
  scene: Scene;
  active: boolean;
  isDarkMode: boolean;
  sourceFiles: SourceFileItem[];
  onFocus: (id: string) => void;
  onChangeNarration: (id: string, html: string) => void;
  onNarrationFocus: (id: string, handle: ScriptParagraphEditorHandle | null) => void;
  registerEl: (id: string, el: HTMLElement | null) => void;
  onKeywordSave: (id: string, anchorText: string, displayText: string) => void;
  onRemoveKeywordMark: (id: string, anchorText: string) => void;
  onSetPartSources: (id: string, tags: string[]) => void;
  onAddSegmentSource: (id: string, anchorText: string, slot: SegmentSlotLite) => void;
  onRemoveSegmentSource: (id: string, anchorText: string) => void;
  onRetakeVoice?: (id: string) => void;
  retakingVoice?: boolean;
  voiceRetakeBusy?: boolean;
}

/**
 * Một phần kịch bản — ô lời thoại + chip keyword + NGUỒN (per-phần & per-đoạn).
 * Bôi đen → chuột phải → Gắn keyword / Gán nguồn cho đoạn.
 */
const SceneCard: React.FC<Props> = ({
  scene, active, isDarkMode, sourceFiles,
  onFocus, onChangeNarration, onNarrationFocus, registerEl,
  onKeywordSave, onRemoveKeywordMark,
  onSetPartSources, onAddSegmentSource, onRemoveSegmentSource,
  onRetakeVoice, retakingVoice = false, voiceRetakeBusy = false,
  allowSourceAssignment = true,
  allowSegmentSourceAssignment = allowSourceAssignment,
}) => {
  const { t } = useTranslation();
  const narrationRef = useRef<ScriptParagraphEditorHandle | null>(null);
  const voice = hydrateSceneVoice(scene);
  const marks = scene.keywordMarks || [];
  const partSources = scene.partSources || [];
  const segMarks = scene.segmentSplitMarks || [];
  const id = scene.id;

  const [modal, setModal] = useState<null | { mode: 'part' } | { mode: 'segment'; anchor: string }>(null);

  const setEl = useCallback((el: HTMLElement | null) => registerEl(id, el), [registerEl, id]);
  const handleChange = useCallback((html: string) => onChangeNarration(id, html), [onChangeNarration, id]);
  const handleKeywordSave = useCallback(
    (anchor: string, display: string) => onKeywordSave(id, anchor, display),
    [onKeywordSave, id],
  );
  const handleAssignSource = useCallback(
    (anchor: string) => setModal({ mode: 'segment', anchor }),
    [],
  );

  return (
    <article
      ref={setEl}
      className={'scene scene-minimal' + (active ? ' is-active' : '')}
      onMouseDown={(e) => { if (e.button !== 0) return; onFocus(id); }}
    >
      <div className="scene-body scene-body-minimal">
        <ScriptParagraphEditor
          ref={narrationRef}
          variant="scene"
          value={voice.narrationHtml}
          onChange={handleChange}
          onKeywordSave={handleKeywordSave}
          onAssignSourceToSegment={allowSegmentSourceAssignment ? handleAssignSource : undefined}
          onFocusEditor={() => { onFocus(id); onNarrationFocus(id, narrationRef.current); }}
          isDarkMode={isDarkMode}
          placeholder={t('scriptStudio.source.narrationPlaceholder')}
        />

        {marks.length > 0 ? (
          <div className="keyword-marks">
            {marks.map((m) => (
              <span key={m.anchorText} className="keyword-mark-chip" title={t('scriptStudio.source.keywordTiming', { anchor: m.anchorText })}>
                <strong>{m.displayText}</strong>
                <span className="keyword-mark-anchor">← {m.anchorText}</span>
                <button
                  type="button"
                  className="keyword-mark-remove"
                  title={t('scriptStudio.source.deleteKeyword')}
                  onClick={() => onRemoveKeywordMark(id, m.anchorText)}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        ) : null}

        {/* ── Nguồn của phần + đoạn ─────────────────────────────────────── */}
        {allowSourceAssignment ? <div className="scene-source-row flex flex-wrap items-center gap-1.5 mt-1.5">
          <button
            type="button"
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--kb-border)] bg-[var(--kb-surface)] px-2 text-kb-xs font-medium text-[var(--kb-text-muted)] transition-colors hover:border-[var(--kb-accent)] hover:text-[var(--kb-accent)]"
            onClick={() => setModal({ mode: 'part' })}
            title={t('scriptStudio.source.sectionTitle')}
          >
            <Film size={13} /> {t('scriptStudio.source.section')}{partSources.length ? ` (${partSources.length})` : ''}
          </button>
          {onRetakeVoice ? (
            <button
              type="button"
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--kb-border)] bg-[var(--kb-surface)] px-2 text-kb-xs font-medium text-[var(--kb-text-muted)] transition-colors hover:border-[var(--kb-accent)] hover:text-[var(--kb-accent)] disabled:opacity-50"
              onClick={() => onRetakeVoice(id)}
              disabled={voiceRetakeBusy}
              title={t('scriptStudio.source.retakeTitle')}
            >
              <RefreshCw size={13} className={retakingVoice ? 'spin' : undefined} />
              {t(retakingVoice ? 'scriptStudio.source.retaking' : 'scriptStudio.source.retake')}
            </button>
          ) : null}
          {partSources.map((tag) => (
            <span key={tag} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-kb-chip text-kb-xs bg-[var(--kb-accent)]/12 text-[var(--kb-accent)]">
              {tag}
              <button
                type="button"
                className="opacity-70 hover:opacity-100"
                title={t('scriptStudio.source.removeFile')}
                onClick={() => onSetPartSources(id, partSources.filter((x) => x !== tag))}
              >
                <X size={11} />
              </button>
            </span>
          ))}
        </div> : null}

        {allowSegmentSourceAssignment && segMarks.length > 0 ? (
          <div className="scene-segment-marks flex flex-wrap items-center gap-1.5 mt-1">
            {segMarks.map((m) => {
              const slot = m.slots[0];
              return (
                <span
                  key={m.anchorText}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-kb-chip text-kb-xs border border-[var(--kb-border)]"
                  title={t('scriptStudio.source.segmentTitle', { anchor: m.anchorText })}
                >
                  <strong className="text-[var(--kb-accent)]">{slot?.sourceTag}</strong>
                  <span className="text-[var(--kb-text-muted)] truncate max-w-[140px]">← {m.anchorText}</span>
                  <button
                    type="button"
                    className="opacity-70 hover:opacity-100"
                    title={t('scriptStudio.source.removeSegment')}
                    onClick={() => onRemoveSegmentSource(id, m.anchorText)}
                  >
                    <X size={11} />
                  </button>
                </span>
              );
            })}
          </div>
        ) : null}
      </div>

      {allowSourceAssignment && modal ? (
        <SourcePickerModal
          open
          isDarkMode={isDarkMode}
          mode={modal.mode}
          files={sourceFiles}
          initialTags={modal.mode === 'part' ? partSources : undefined}
          initialSlot={
            modal.mode === 'segment'
              ? segMarks.find((m) => m.anchorText === modal.anchor)?.slots[0]
              : undefined
          }
          onSavePart={(tags) => onSetPartSources(id, tags)}
          onSaveSegment={(slot) => {
            if (modal.mode === 'segment') onAddSegmentSource(id, modal.anchor, slot);
          }}
          onClose={() => setModal(null)}
        />
      ) : null}
    </article>
  );
};

export default React.memo(SceneCard);
