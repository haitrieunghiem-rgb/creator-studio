import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { convertFileSrc } from '@tauri-apps/api/core';
import { Copy, Edit, Loader2, Sparkles } from '@ui/icons/lucide';
import ScriptStudio from '@ui/features/community/scriptStudio/ScriptStudio';
import { sceneUid, type Scene } from '@ui/features/community/scriptStudio/sceneModel';
import SectionShortScriptModal from '@ui/features/community/components/SectionShortScriptModal';
import { parseBodyHtml } from '@ui/features/community/scriptView/parseBody';
import type {
  CreatorProject,
  CreatorScriptDocument,
  CreatorShortDocument,
} from './contracts';
import { creatorHost } from './creatorHost';
import {
  CreatorScriptModeTabs,
  CreatorShortScriptWorkspace,
  type CreatorScriptMode,
} from './CreatorShortScriptWorkspace';
import {
  createCreatorScriptDocumentFromPlainText,
  creatorScriptDocumentToScenes,
  creatorScriptDocumentToPlainText,
  creatorScriptPatchFromScenes,
  ensureCreatorScriptDocument,
} from './creatorScriptDocument';
import { joinShortScript, splitShortScript } from './shortScriptParts';

export interface CreatorScriptPatch {
  script?: string;
  scriptDocument?: CreatorScriptDocument;
  name?: string;
  brief?: string;
}

export interface CreatorScriptWorkspaceProps {
  project: CreatorProject;
  busy: boolean;
  saved: boolean;
  isDarkMode: boolean;
  onBack: () => void;
  onChange: (patch: CreatorScriptPatch) => void;
  onRunDirector: () => void | Promise<void>;
  directorBlocked?: boolean;
  onOpenDirector: () => void;
  onChooseLibraryFolder: () => void | Promise<void>;
}

const noop = () => undefined;

export function CreatorScriptWorkspace({
  project,
  busy,
  saved,
  isDarkMode,
  onBack,
  onChange,
  onRunDirector,
  directorBlocked = false,
  onOpenDirector,
  onChooseLibraryFolder,
}: CreatorScriptWorkspaceProps) {
  const [scriptMode, setScriptMode] = useState<CreatorScriptMode>('long');
  const [shortEditorOpen, setShortEditorOpen] = useState(false);
  const [aiModeOn, setAiModeOn] = useState(false);
  const [aiVersion, setAiVersion] = useState(project.directorPlan?.scriptDraft ?? '');
  const [sentenceTexts, setSentenceTexts] = useState<string[]>([]);
  const [generatingTexts, setGeneratingTexts] = useState(false);
  const [aiToolError, setAiToolError] = useState('');
  const scriptDocument = useMemo(
    () => ensureCreatorScriptDocument(project),
    [project.scriptDocument, project.script, project.directorPlan],
  );
  const scenes = useMemo(
    () => creatorScriptDocumentToScenes(scriptDocument),
    [scriptDocument],
  );
  const bodyHtml = useMemo(
    () => scenes.map((scene) => `<div>${scene.narrationHtml}</div>`).join(''),
    [scenes],
  );
  const parsedSections = useMemo(() => parseBodyHtml(bodyHtml), [bodyHtml]);
  const short = useMemo<CreatorShortDocument>(() => ({
    opening: scriptDocument.short?.opening ?? '',
    afterIntro: scriptDocument.short?.afterIntro ?? '',
    sourceAssetIds: scriptDocument.short?.sourceAssetIds ?? [],
    ...(scriptDocument.short?.options ? { options: scriptDocument.short.options } : {}),
    ...(scriptDocument.short?.selectedOptionIndex === undefined
      ? {}
      : { selectedOptionIndex: scriptDocument.short.selectedOptionIndex }),
  }), [project, scriptDocument.short]);

  useEffect(() => {
    setAiVersion(project.directorPlan?.scriptDraft ?? '');
  }, [project.directorPlan?.scriptDraft]);

  useEffect(() => {
    setSentenceTexts([]);
    setAiToolError('');
  }, [project.id, project.script]);

  const commitScenes = useCallback((next: Scene[]) => {
    onChange(creatorScriptPatchFromScenes(next, scriptDocument));
  }, [onChange, scriptDocument]);

  const duplicateScene = useCallback((sceneId: string) => {
    const index = scriptDocument.scenes.findIndex((scene) => scene.id === sceneId);
    const source = scriptDocument.scenes[index];
    if (!source) return;
    const titleSuffix = ' (bản sao)';
    const baseTitle = source.title.trim() || `Phần ${index + 1}`;
    const titleLimit = 512 - Array.from(titleSuffix).length;
    const duplicate = {
      ...source,
      id: sceneUid(),
      title: `${Array.from(baseTitle).slice(0, titleLimit).join('')}${titleSuffix}`,
      keywordMarks: source.keywordMarks.map((mark) => ({ ...mark })),
      partSources: source.partSources?.slice(),
      segmentSplitMarks: source.segmentSplitMarks?.map((mark) => ({
        ...mark,
        slots: mark.slots.map((slot) => ({ ...slot })),
      })),
      shortOptions: source.shortOptions?.map((option) => ({ ...option })),
    };
    const nextDocument: CreatorScriptDocument = {
      ...scriptDocument,
      scenes: [
        ...scriptDocument.scenes.slice(0, index + 1),
        duplicate,
        ...scriptDocument.scenes.slice(index + 1),
      ],
    };
    onChange({
      script: creatorScriptDocumentToPlainText(nextDocument),
      scriptDocument: nextDocument,
    });
  }, [onChange, scriptDocument]);

  const addKeywordMark = useCallback((index: number, anchorText: string, displayText: string) => {
    const current = scenes[index];
    if (!current) return;
    const keywordMarks = [
      ...(current.keywordMarks ?? []).filter((mark) => mark.anchorText !== anchorText),
      { anchorText, displayText },
    ];
    commitScenes(scenes.map((scene, sceneIndex) => (
      sceneIndex === index ? { ...scene, keywordMarks } : scene
    )));
  }, [commitScenes, scenes]);

  const removeKeywordMark = useCallback((index: number, anchorText: string) => {
    const current = scenes[index];
    if (!current) return;
    commitScenes(scenes.map((scene, sceneIndex) => (
      sceneIndex === index
        ? { ...scene, keywordMarks: (scene.keywordMarks ?? []).filter((mark) => mark.anchorText !== anchorText) }
        : scene
    )));
  }, [commitScenes, scenes]);

  const sourceFiles = useMemo(() => project.assets.filter((asset) => asset.kind === 'video').map((asset) => ({
    name: asset.name,
    path: asset.path,
    kind: 'video' as const,
    previewUrl: convertFileSrc(asset.path),
  })), [project.assets]);
  const videoAssets = useMemo(
    () => project.assets.filter((asset) => asset.kind === 'video'),
    [project.assets],
  );
  const saveShort = (
    patch: Partial<CreatorShortDocument>,
    selection?: { options: CreatorShortDocument['options']; selectedIndex: number },
  ) => {
    const nextDocument: CreatorScriptDocument = {
      ...scriptDocument,
      short: {
        ...short,
        ...patch,
        ...(selection ? {
          options: selection.options,
          selectedOptionIndex: selection.selectedIndex,
        } : {
          options: undefined,
          selectedOptionIndex: undefined,
        }),
      },
    };
    onChange({ script: project.script, scriptDocument: nextDocument });
  };

  const selectShortSources = (assetIds: string[]) => {
    onChange({
      scriptDocument: {
        ...scriptDocument,
        short: { ...short, sourceAssetIds: assetIds },
      },
    });
  };

  const generateSentenceTexts = async () => {
    const sentences = parsedSections.flatMap((section) => (
      section.sentences.map((sentence) => sentence.plainText)
    ));
    if (sentences.length === 0 || generatingTexts) return;
    setGeneratingTexts(true);
    setAiToolError('');
    try {
      const result = await creatorHost.generateSentenceTexts({ sentences });
      setSentenceTexts(result.texts);
    } catch (reason) {
      setAiToolError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setGeneratingTexts(false);
    }
  };

  const creatorActions = (
    <>
      <button
        type="button"
        className="iconbtn"
        title="Tạo text AI cho cột copy"
        aria-label="Tạo text AI"
        disabled={busy || generatingTexts || parsedSections.every((section) => section.sentences.length === 0)}
        onClick={() => void generateSentenceTexts()}
      >
        {generatingTexts ? <Loader2 size={16} className="spin" /> : <Edit size={16} />}
        <span className="sr-only">Tạo text AI</span>
      </button>
      <button
        type="button"
        className="iconbtn"
        title="Copy bảng → dán Sheets/Excel"
        aria-label="Copy bảng kịch bản"
        onClick={() => {
          void import('@ui/features/community/scriptView/copyExport').then(({ copyScriptToExcel }) => (
            copyScriptToExcel({
              title: project.name,
              source: project.libraryFolder ?? undefined,
              info: project.brief,
              bodyHtml,
              sectionTitles: scenes.map((scene) => scene.title),
              sentenceTexts,
            })
          ));
        }}
      ><Copy size={16} /><span className="sr-only">Copy bảng</span></button>
      <button
        type="button"
        className="iconbtn is-active"
        title={directorBlocked ? 'Lưu gói tham chiếu trước khi chạy AI' : project.brief.trim() ? 'AI tự dựng lại' : 'Nhập mục tiêu trong AI Director trước'}
        aria-label="AI dựng lại"
        disabled={busy || directorBlocked || !project.brief.trim()}
        onClick={() => void onRunDirector()}
      >
        <Sparkles size={16} />
        <span className="sr-only">AI dựng lại</span>
      </button>
    </>
  );

  return (
    <div className="creator-script-workspace">
    {aiToolError ? <div className="creator-error-banner" role="alert">{aiToolError}</div> : null}
    <CreatorScriptModeTabs mode={scriptMode} onChange={setScriptMode} />
    {scriptMode === 'long' ? <ScriptStudio
      mode="creator"
      titleEditable
      creatorActions={creatorActions}
      allowSourceAssignment
      allowRightPanel
      isDarkMode={isDarkMode}
      scriptName={project.name}
      scriptTitle={project.name}
      onTitleChange={(name) => onChange({ name })}
      onBack={onBack}
      saved={saved}
      scenes={scenes}
      onScenesChange={commitScenes}
      onDuplicateScene={duplicateScene}
      sectionHasShort={scriptDocument.scenes.map(() => false)}
      onEditShortScript={noop}
      setActiveNarrationRef={noop}
      onAddKeywordMark={addKeywordMark}
      onRemoveKeywordMark={removeKeywordMark}
      sourceFolder={project.libraryFolder ?? undefined}
      sourceFiles={sourceFiles}
      sourceBusy={false}
      sourceError=""
      onPickSourceFolder={() => void onChooseLibraryFolder()}
      onSetPartSources={(index, partSources) => {
        commitScenes(scenes.map((scene, sceneIndex) => (
          sceneIndex === index ? { ...scene, partSources } : scene
        )));
      }}
      onAddSegmentSource={(index, anchorText, slot) => {
        commitScenes(scenes.map((scene, sceneIndex) => {
          if (sceneIndex !== index) return scene;
          const segmentSplitMarks = [
            ...(scene.segmentSplitMarks ?? []).filter((mark) => mark.anchorText !== anchorText),
            { anchorText, layout: 'full' as const, slots: [slot] },
          ];
          return { ...scene, segmentSplitMarks };
        }));
      }}
      onRemoveSegmentSource={(index, anchorText) => {
        commitScenes(scenes.map((scene, sceneIndex) => (
          sceneIndex === index
            ? { ...scene, segmentSplitMarks: (scene.segmentSplitMarks ?? []).filter((mark) => mark.anchorText !== anchorText) }
            : scene
        )));
      }}
      onCopy={noop}
      onGenerateTexts={noop}
      isGeneratingTexts={false}
      canPushToAutoEdit={false}
      onPushToAutoEdit={noop}
      pushingAutoEdit={false}
      existingTask={null}
      isThisScriptRunning={false}
      onStartDeepWork={noop}
      onCompleteTask={noop}
      timerLabels={{ start: '', pause: '', resume: '', complete: '' }}
      onOpenPromptSettings={onOpenDirector}
      aiModeOn={aiModeOn}
      onSetAiMode={setAiModeOn}
      info={project.brief}
      onInfoChange={(brief) => onChange({ brief })}
      aiVersion={aiVersion}
      onAiVersionChange={setAiVersion}
      onRegenerate={() => { if (!directorBlocked) void onRunDirector(); }}
      regenerateDisabled={directorBlocked}
      regenerateDisabledReason="Lưu gói tham chiếu trước khi chạy AI"
      isRewriting={busy}
      onReplaceUserWithAi={() => {
        const script = aiVersion.trim();
        if (!script) return;
        onChange({
          script,
          scriptDocument: createCreatorScriptDocumentFromPlainText(script, scriptDocument),
        });
      }}
    /> : (
      <CreatorShortScriptWorkspace
        short={short}
        videoAssets={videoAssets}
        busy={busy}
        saved={saved}
        onChangeSourceAssetIds={selectShortSources}
        onChooseLibraryFolder={onChooseLibraryFolder}
        onChangeShort={saveShort}
        onOpenAi={() => setShortEditorOpen(true)}
      />
    )}
    {shortEditorOpen ? (
      <SectionShortScriptModal
        open
        sectionIndex={0}
        sectionTitle="Short độc lập"
        payload={{
          sectionTitle: 'Short độc lập',
          sectionScript: [project.brief, project.script].filter(Boolean).join('\n\n'),
          peakLabel: project.name,
          narrationPlain: project.script,
          overlayLines: sentenceTexts,
        }}
        value={joinShortScript(short)}
        initialOptions={short.options}
        initialSelectedIndex={short.selectedOptionIndex}
        aiOptionCount={5}
        splitIntro
        fetchOptions={async (input) => (
          await creatorHost.generateShortScriptOptions(input)
        ).options}
        onSave={(text, selection) => saveShort(splitShortScript(text), selection)}
        onClose={() => setShortEditorOpen(false)}
      />
    ) : null}
    </div>
  );
}
