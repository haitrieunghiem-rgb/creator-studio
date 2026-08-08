import type { CreatorProject, CreatorScriptDocument } from './contracts';
import { ensureCreatorScriptDocument } from './creatorScriptDocument';

function cloneScriptDocument(document: CreatorScriptDocument): CreatorScriptDocument {
  return {
    version: document.version,
    scenes: document.scenes.map((scene) => ({
      ...scene,
      keywordMarks: scene.keywordMarks.map((mark) => ({ ...mark })),
      partSources: scene.partSources?.slice(),
      segmentSplitMarks: scene.segmentSplitMarks?.map((mark) => ({
        ...mark,
        slots: mark.slots.map((slot) => ({ ...slot })),
      })),
      shortOptions: scene.shortOptions?.map((option) => ({ ...option })),
    })),
    ...(document.short ? {
      short: {
        ...document.short,
        sourceAssetIds: [...document.short.sourceAssetIds],
        options: document.short.options?.map((option) => ({ ...option })),
      },
    } : {}),
  };
}

/**
 * Ghép nội dung kịch bản vào project shell mới do Tauri cấp identity.
 * Media chỉ được tham chiếu lại; mọi artifact/output sinh từ project gốc phải dựng lại.
 */
export function buildCreatorScriptDuplicate(
  shell: CreatorProject,
  source: CreatorProject,
): CreatorProject {
  return {
    ...shell,
    name: `${source.name} (bản sao)`,
    brief: source.brief,
    script: source.script,
    scriptDocument: cloneScriptDocument(ensureCreatorScriptDocument(source)),
    outputSpec: { ...source.outputSpec },
    libraryFolder: source.libraryFolder,
    assets: source.assets.map((asset) => ({ ...asset })),
    directorPlan: null,
    workflow: null,
    workflowRuns: [],
    voice: {
      settings: { ...source.voice.settings },
      artifacts: [],
      workflowArtifacts: [],
    },
    exportRecords: [],
  };
}
