import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Plus, Sparkles, FolderOpen } from '@ui/icons/lucide';
import { usePanelTitlebarSlots } from '@ui/components/panelTitlebarContext';
import type { ScriptParagraphEditorHandle } from '../components/ScriptParagraphEditor';
import type { SourceFileItem } from './useScriptSourceFolder';
import type { ScriptUploadProgress } from '../components/ScriptToolbar';
import StudioTopbar from './StudioTopbar';
import StudioOutline from './StudioOutline';
import StudioRightPanel from './StudioRightPanel';
import SceneCard from './SceneCard';
import './scriptStudio.css';
import {
  plainFromHtml, sceneUid, totalEstimatedDur, totalWords as sumWords, type Scene,
} from './sceneModel';

const WORD_TARGET = 480;

export interface ScriptStudioProps {
  mode?: 'legacy' | 'creator';
  titleEditable?: boolean;
  creatorActions?: React.ReactNode;
  onRetakeSceneVoice?: (sceneId: string) => void;
  retakingVoiceSceneId?: string | null;
  allowSourceAssignment?: boolean;
  allowSegmentSourceAssignment?: boolean;
  allowShortScript?: boolean;
  allowRightPanel?: boolean;
  isDarkMode: boolean;
  scriptName: string;
  scriptTitle: string;
  onTitleChange: (v: string) => void;
  onBack: () => void;
  saved: boolean;

  scenes: Scene[];
  onScenesChange: (scenes: Scene[]) => void;
  onDuplicateScene?: (sceneId: string) => void;

  sectionHasShort: boolean[];
  onEditShortScript: (index: number, excerpt: string) => void;

  setActiveNarrationRef: (h: ScriptParagraphEditorHandle | null) => void;
  onAddKeywordMark: (sceneIndex: number, anchorText: string, displayText: string) => void;
  onRemoveKeywordMark: (sceneIndex: number, anchorText: string) => void;

  // ── Nguồn source (folder + per-phần + per-đoạn) ──
  sourceFolder?: string;
  sourceFiles: SourceFileItem[];
  sourceBusy: boolean;
  sourceError: string;
  onPickSourceFolder: () => void;
  onSetPartSources: (sceneIndex: number, tags: string[]) => void;
  onAddSegmentSource: (sceneIndex: number, anchorText: string, slot: { sourceTag: string; inSec?: number; outSec?: number }) => void;
  onRemoveSegmentSource: (sceneIndex: number, anchorText: string) => void;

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
  onOpenPromptSettings: () => void;
  uploadProgress?: ScriptUploadProgress | null;

  aiModeOn: boolean;
  onSetAiMode: (on: boolean) => void;
  info: string;
  onInfoChange: (v: string) => void;
  aiVersion: string;
  onAiVersionChange: (html: string) => void;
  onRegenerate: () => void;
  regenerateDisabled?: boolean;
  regenerateDisabledReason?: string;
  isRewriting: boolean;
  onReplaceUserWithAi: () => void;
}

const ScriptStudio: React.FC<ScriptStudioProps> = (props) => {
  const { t } = useTranslation();
  const {
    isDarkMode, scriptName, scriptTitle, onBack, saved,
    scenes, onScenesChange, sectionHasShort, onEditShortScript,
    setActiveNarrationRef,
    aiModeOn, onSetAiMode,
  } = props;
  const creatorMode = props.mode === 'creator';
  const allowSourceAssignment = props.allowSourceAssignment ?? !creatorMode;
  const allowSegmentSourceAssignment = props.allowSegmentSourceAssignment ?? allowSourceAssignment;
  const allowShortScript = props.allowShortScript ?? !creatorMode;
  const allowRightPanel = props.allowRightPanel ?? !creatorMode;

  const { center: tbCenter, right: tbRight } = usePanelTitlebarSlots();
  const hasChrome = !!(tbCenter || tbRight);

  const [activeId, setActiveId] = useState<string | null>(scenes[0]?.id ?? null);
  const [outlineOpen, setOutlineOpen] = useState(true); // Sidebar phần luôn hiện mặc định.
  const [panelOpen, setPanelOpen] = useState(false);
  const sceneEls = useRef<Record<string, HTMLElement | null>>({});
  const editorScrollRef = useRef<HTMLDivElement | null>(null);
  const activeNarrationRef = useRef<ScriptParagraphEditorHandle | null>(null);
  // Ref tới props + scenes mới nhất — để handler truyền xuống SceneCard giữ identity
  // ổn định (deps []), nhờ vậy React.memo(SceneCard) bỏ qua card không đổi khi gõ.
  const propsRef = useRef(props);
  propsRef.current = props;
  const scenesRef = useRef(scenes);
  scenesRef.current = scenes;

  useEffect(() => {
    if (scenes.length === 0) { if (activeId !== null) setActiveId(null); return; }
    if (!scenes.some((s) => s.id === activeId)) setActiveId(scenes[0]!.id);
  }, [scenes, activeId]);

  const theme = isDarkMode ? 'dark' : 'light';
  const totalDur = totalEstimatedDur(scenes);
  const totalW = sumWords(scenes);

  const scrollToScene = useCallback((id: string) => {
    const el = sceneEls.current[id];
    const cont = editorScrollRef.current;
    if (el && cont) cont.scrollTo({ top: Math.max(0, el.offsetTop - 28), behavior: 'smooth' });
  }, []);

  // ── Handler ổn định cho SceneCard (id-based, đọc scenesRef/propsRef) ──────
  const handleSceneFocus = useCallback((id: string) => setActiveId(id), []);

  const handleSceneNarrationChange = useCallback((id: string, html: string) => {
    const cur = scenesRef.current.find((x) => x.id === id);
    if (!cur) return;
    const hadVisualOnly = !plainFromHtml(cur.narrationHtml) && !!(cur.visual || '').trim();
    const next = scenesRef.current.map((s) =>
      s.id === id
        ? { ...s, narrationHtml: html, ...(hadVisualOnly && plainFromHtml(html) ? { visual: '' } : {}) }
        : s,
    );
    propsRef.current.onScenesChange(next);
  }, []);

  const handleSceneNarrationFocus = useCallback((id: string, handle: ScriptParagraphEditorHandle | null) => {
    setActiveId(id);
    activeNarrationRef.current = handle;
    propsRef.current.setActiveNarrationRef(handle);
  }, []);

  const handleRegisterSceneEl = useCallback((id: string, el: HTMLElement | null) => {
    sceneEls.current[id] = el;
  }, []);

  const handleKeywordSave = useCallback((id: string, anchor: string, display: string) => {
    const idx = scenesRef.current.findIndex((s) => s.id === id);
    if (idx < 0) return;
    propsRef.current.onAddKeywordMark(idx, anchor, display);
  }, []);

  const handleRemoveKeywordMark = useCallback((id: string, anchor: string) => {
    const idx = scenesRef.current.findIndex((s) => s.id === id);
    if (idx < 0) return;
    propsRef.current.onRemoveKeywordMark(idx, anchor);
  }, []);

  const handleSetPartSources = useCallback((id: string, tags: string[]) => {
    const idx = scenesRef.current.findIndex((s) => s.id === id);
    if (idx < 0) return;
    propsRef.current.onSetPartSources(idx, tags);
  }, []);

  const handleAddSegmentSource = useCallback(
    (id: string, anchor: string, slot: { sourceTag: string; inSec?: number; outSec?: number }) => {
      const idx = scenesRef.current.findIndex((s) => s.id === id);
      if (idx < 0) return;
      propsRef.current.onAddSegmentSource(idx, anchor, slot);
    },
    [],
  );

  const handleRemoveSegmentSource = useCallback((id: string, anchor: string) => {
    const idx = scenesRef.current.findIndex((s) => s.id === id);
    if (idx < 0) return;
    propsRef.current.onRemoveSegmentSource(idx, anchor);
  }, []);

  const renameScene = useCallback((id: string, title: string) => {
    const next = scenesRef.current.map((scene) => (
      scene.id === id ? { ...scene, title } : scene
    ));
    propsRef.current.onScenesChange(next);
  }, []);

  const moveScene = useCallback((id: string, targetIndex: number) => {
    const current = scenesRef.current;
    const sourceIndex = current.findIndex((scene) => scene.id === id);
    const destination = Math.max(0, Math.min(current.length - 1, targetIndex));
    if (sourceIndex < 0 || sourceIndex === destination) return;
    const next = current.slice();
    const [moved] = next.splice(sourceIndex, 1);
    if (!moved) return;
    next.splice(destination, 0, moved);
    propsRef.current.onScenesChange(next);
    setActiveId(id);
  }, []);

  const addScene = (title: string) => {
    const s: Scene = { id: sceneUid(), kind: 'body', title, narrationHtml: '', visual: '' };
    onScenesChange([...scenes, s]);
    setActiveId(s.id);
    setTimeout(() => scrollToScene(s.id), 60);
  };

  const deleteScene = (id: string) => {
    const idx = scenes.findIndex((s) => s.id === id);
    const next = scenes.filter((s) => s.id !== id);
    onScenesChange(next);
    if (id === activeId) setActiveId(next[Math.max(0, idx - 1)]?.id ?? next[0]?.id ?? null);
    if (activeNarrationRef.current && id === activeId) {
      activeNarrationRef.current = null;
      setActiveNarrationRef(null);
    }
  };

  const selectScene = (id: string) => { setActiveId(id); scrollToScene(id); };

  const editShort = (index: number) => {
    const excerpt = activeNarrationRef.current?.getPlainSelection() || '';
    onEditShortScript(index, excerpt);
  };

  const toggleOutline = useCallback(() => setOutlineOpen((p) => !p), []);
  const togglePanel = useCallback(() => setPanelOpen((p) => !p), []);

  const topbarProps = useMemo(() => ({
    scriptName,
    scriptTitle,
    onTitleChange: props.onTitleChange,
    saved,
    aiModeOn,
    onBack,
    onCopy: props.onCopy,
    onGenerateTexts: props.onGenerateTexts,
    isGeneratingTexts: props.isGeneratingTexts,
    canPushToAutoEdit: props.canPushToAutoEdit,
    onPushToAutoEdit: props.onPushToAutoEdit,
    pushingAutoEdit: props.pushingAutoEdit,
    existingTask: props.existingTask,
    isThisScriptRunning: props.isThisScriptRunning,
    onStartDeepWork: props.onStartDeepWork,
    onCompleteTask: props.onCompleteTask,
    timerLabels: props.timerLabels,
    outlineOpen,
    onToggleOutline: toggleOutline,
    panelOpen,
    onTogglePanel: togglePanel,
    onOpenPromptSettings: props.onOpenPromptSettings,
    uploadProgress: props.uploadProgress,
    mode: props.mode,
    titleEditable: props.titleEditable,
    creatorActions: props.creatorActions,
    allowRightPanel,
    theme: theme as 'light' | 'dark',
  }), [
    scriptName, scriptTitle, props.onTitleChange, saved, aiModeOn, onBack,
    props.onCopy, props.onGenerateTexts, props.isGeneratingTexts,
    props.canPushToAutoEdit, props.onPushToAutoEdit, props.pushingAutoEdit,
    props.existingTask, props.isThisScriptRunning, props.onStartDeepWork,
    props.onCompleteTask, props.timerLabels, outlineOpen, toggleOutline,
    panelOpen, togglePanel, props.onOpenPromptSettings, props.uploadProgress,
    props.mode, props.titleEditable, props.creatorActions, allowRightPanel, theme,
  ]);

  return (
    <div className="kg-script-studio flex flex-1 min-h-0 flex-col" data-theme={theme}>
      {hasChrome && tbCenter && typeof document !== 'undefined' && createPortal(
        <StudioTopbar {...topbarProps} chromePart="chrome-left" />,
        tbCenter,
      )}
      {hasChrome && tbRight && typeof document !== 'undefined' && createPortal(
        <StudioTopbar {...topbarProps} chromePart="chrome-right" />,
        tbRight,
      )}
      {!hasChrome && <StudioTopbar {...topbarProps} />}

      <div className="body">
        {outlineOpen ? (
          <StudioOutline
            scenes={scenes}
            activeId={activeId}
            onSelect={selectScene}
            onAdd={addScene}
            totalDur={totalDur}
            totalWords={totalW}
            target={WORD_TARGET}
            sectionHasShort={sectionHasShort}
            onEditShortScript={editShort}
            onDelete={deleteScene}
            allowShortScript={allowShortScript}
            allowSectionManagement={creatorMode}
            onRename={renameScene}
            onMove={moveScene}
            onDuplicate={props.onDuplicateScene}
          />
        ) : null}

        <div className="editor" ref={editorScrollRef}>
          <div className="editor-inner editor-inner-compact">
            {scenes.length > 0 && allowSourceAssignment ? (
              <div className="flex flex-wrap items-center gap-2 mb-2 px-1 text-kb-xs text-[var(--kb-text-muted)]">
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-kb-chip border border-[var(--kb-border)] hover:text-[var(--kb-accent)] hover:border-[var(--kb-accent)] disabled:opacity-50"
                  onClick={props.onPickSourceFolder}
                  disabled={props.sourceBusy}
                  title={t('scriptStudio.source.folderTitle')}
                >
                  <FolderOpen size={13} />
                  {t(props.sourceBusy ? 'scriptStudio.source.scanning' : 'scriptStudio.source.folder')}
                </button>
                {props.sourceFolder ? (
                  <span className="truncate max-w-[260px]" title={props.sourceFolder}>
                    {props.sourceFolder.split(/[\\/]/).pop()} · {t('scriptStudio.source.fileCount', { count: props.sourceFiles.length })}
                  </span>
                ) : (
                  <span>{t('scriptStudio.source.empty')}</span>
                )}
                {props.sourceError ? <span className="text-[var(--kb-danger)]">{props.sourceError}</span> : null}
              </div>
            ) : null}
            {scenes.map((s) => (
              <SceneCard
                key={s.id}
                scene={s}
                active={s.id === activeId}
                isDarkMode={isDarkMode}
                sourceFiles={props.sourceFiles}
                onFocus={handleSceneFocus}
                onChangeNarration={handleSceneNarrationChange}
                onNarrationFocus={handleSceneNarrationFocus}
                registerEl={handleRegisterSceneEl}
                onKeywordSave={handleKeywordSave}
                onRemoveKeywordMark={handleRemoveKeywordMark}
                onSetPartSources={handleSetPartSources}
                onAddSegmentSource={handleAddSegmentSource}
                onRemoveSegmentSource={handleRemoveSegmentSource}
                allowSourceAssignment={allowSourceAssignment}
                allowSegmentSourceAssignment={allowSegmentSourceAssignment}
                onRetakeVoice={props.onRetakeSceneVoice}
                retakingVoice={props.retakingVoiceSceneId === s.id}
                voiceRetakeBusy={Boolean(props.retakingVoiceSceneId)}
              />
            ))}

            {scenes.length === 0 ? (
              <div className="empty-state">
                <span className="empty-mark"><Sparkles size={26} /></span>
                <h3>{t('scriptStudio.empty.title')}</h3>
                <p>{t(creatorMode ? 'scriptStudio.empty.creatorHint' : 'scriptStudio.empty.legacyHint')}</p>
              </div>
            ) : null}

            {!outlineOpen && (
              <button
                type="button"
                className="add-scene-inline"
                onClick={() => addScene(t('scriptStudio.empty.sectionName', { count: scenes.length + 1 }))}
              >
                <Plus size={16} />
                {t('scriptStudio.empty.addSection')}
              </button>
            )}
          </div>
        </div>

        {panelOpen && allowRightPanel ? (
          <StudioRightPanel
            isDarkMode={isDarkMode}
            aiModeOn={aiModeOn}
            onSelectNotes={() => onSetAiMode(false)}
            onSelectAi={() => onSetAiMode(true)}
            info={props.info}
            onInfoChange={props.onInfoChange}
            aiVersion={props.aiVersion}
            onAiVersionChange={props.onAiVersionChange}
            onRegenerate={props.onRegenerate}
            regenerateDisabled={props.regenerateDisabled}
            regenerateDisabledReason={props.regenerateDisabledReason}
            isRewriting={props.isRewriting}
            onReplaceUserWithAi={props.onReplaceUserWithAi}
          />
        ) : null}
      </div>

    </div>
  );
};

export default ScriptStudio;
