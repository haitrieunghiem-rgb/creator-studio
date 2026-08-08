import type { Scene } from '@ui/features/community/scriptStudio/sceneModel';
import type {
  CreatorProject,
  CreatorScriptDocument,
  CreatorScriptScene,
  CreatorShortDocument,
  DirectorPlan,
} from './contracts';

const SCRIPT_DOCUMENT_VERSION = 1 as const;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r\n?/g, '\n')
    .replace(/\n/g, '<br>');
}

function decodeHtmlFallback(html: string): string {
  return html
    .replace(/<br\s*\/?\s*>/gi, '\n')
    .replace(/<\/(?:div|p)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/\n$/, '');
}

function cloneShortDocument(short: CreatorShortDocument): CreatorShortDocument {
  return {
    ...short,
    sourceAssetIds: [...short.sourceAssetIds],
    options: short.options?.map((option) => ({ ...option })),
  };
}

/** Chuyển rich HTML của một scene về plain text, giữ ranh giới dòng. */
export function creatorNarrationHtmlToPlainText(html: string): string {
  if (!html) return '';
  if (typeof document === 'undefined') return decodeHtmlFallback(html);

  const root = document.createElement('div');
  root.innerHTML = html;
  const chunks: string[] = [];
  const visit = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      chunks.push(node.textContent ?? '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node as HTMLElement;
    if (element.tagName === 'BR') {
      chunks.push('\n');
      return;
    }
    for (const child of Array.from(element.childNodes)) visit(child);
    if (element.tagName === 'DIV' || element.tagName === 'P') chunks.push('\n');
  };
  for (const child of Array.from(root.childNodes)) visit(child);
  return chunks.join('').replace(/\u00a0/g, ' ').replace(/\r/g, '').replace(/\n$/, '');
}

export function createCreatorScriptDocumentFromPlainText(
  script: string,
  current?: CreatorScriptDocument,
): CreatorScriptDocument {
  const short = current?.short ? { short: cloneShortDocument(current.short) } : {};
  if (!script) return { version: SCRIPT_DOCUMENT_VERSION, scenes: [], ...short };
  return {
    version: SCRIPT_DOCUMENT_VERSION,
    scenes: [{
      id: 'script-main',
      kind: 'body',
      title: 'Kịch bản',
      narration: script,
      narrationHtml: escapeHtml(script),
      visual: '',
      keywordMarks: [],
    }],
    ...short,
  };
}

export function createCreatorScriptDocumentFromDirectorPlan(
  plan: DirectorPlan,
): CreatorScriptDocument {
  const scenes: CreatorScriptScene[] = plan.scenes.map((scene) => ({
    id: scene.id,
    kind: 'body',
    title: scene.title,
    narration: scene.narration,
    narrationHtml: escapeHtml(scene.narration),
    visual: scene.visualIntent,
    keywordMarks: [],
  }));
  if (scenes.length === 0 || scenes.every((scene) => !scene.narration)) {
    return createCreatorScriptDocumentFromPlainText(plan.scriptDraft);
  }
  return { version: SCRIPT_DOCUMENT_VERSION, scenes };
}

export function ensureCreatorScriptDocument(project: CreatorProject): CreatorScriptDocument {
  if (project.scriptDocument?.version === SCRIPT_DOCUMENT_VERSION
    && Array.isArray(project.scriptDocument.scenes)) {
    return project.scriptDocument;
  }
  if (project.script) return createCreatorScriptDocumentFromPlainText(project.script);
  if (project.directorPlan?.status === 'ready') {
    return createCreatorScriptDocumentFromDirectorPlan(project.directorPlan);
  }
  return { version: SCRIPT_DOCUMENT_VERSION, scenes: [] };
}

export function creatorScriptDocumentToPlainText(document: CreatorScriptDocument): string {
  return document.scenes.map((scene) => scene.narration).join('\n\n');
}

export function patchCreatorScriptSceneNarration(
  project: CreatorProject,
  sceneId: string,
  narration: string,
): CreatorProject {
  const current = ensureCreatorScriptDocument(project);
  let found = false;
  const scriptDocument: CreatorScriptDocument = {
    ...current,
    scenes: current.scenes.map((scene) => {
      if (scene.id !== sceneId) return scene;
      found = true;
      return { ...scene, narration, narrationHtml: escapeHtml(narration) };
    }),
  };
  if (!found) throw new Error('Phần voice đã chọn không còn trong kịch bản');
  return {
    ...project,
    script: creatorScriptDocumentToPlainText(scriptDocument),
    scriptDocument,
  };
}

export function creatorScriptDocumentToScenes(document: CreatorScriptDocument): Scene[] {
  return document.scenes.map((scene) => ({
    id: scene.id,
    kind: scene.kind,
    title: scene.title,
    narrationHtml: scene.narrationHtml,
    visual: scene.visual,
    keywordMarks: scene.keywordMarks.map((mark) => ({ ...mark })),
    partSources: scene.partSources?.map((source) => source),
    segmentSplitMarks: scene.segmentSplitMarks?.map((mark) => ({
      ...mark,
      slots: mark.slots.map((slot) => ({ ...slot })),
    })),
  }));
}

export function creatorScriptPatchFromScenes(
  scenes: Scene[],
  current?: CreatorScriptDocument,
): { script: string; scriptDocument: CreatorScriptDocument } {
  const previousById = new Map(current?.scenes.map((scene) => [scene.id, scene]));
  const scriptDocument: CreatorScriptDocument = {
    version: SCRIPT_DOCUMENT_VERSION,
    scenes: scenes.map((scene) => {
      const previous = previousById.get(scene.id);
      return {
        id: scene.id,
        kind: scene.kind,
        title: scene.title,
        narration: previous?.narrationHtml === scene.narrationHtml
          ? previous.narration
          : creatorNarrationHtmlToPlainText(scene.narrationHtml),
        narrationHtml: scene.narrationHtml,
        visual: scene.visual,
        keywordMarks: (scene.keywordMarks ?? []).map((mark) => ({ ...mark })),
        partSources: scene.partSources?.map((source) => source),
        segmentSplitMarks: scene.segmentSplitMarks?.map((mark) => ({
          ...mark,
          slots: mark.slots.map((slot) => ({ ...slot })),
        })),
        shortText: previous?.shortText,
        shortOptions: previous?.shortOptions?.map((option) => ({ ...option })),
        selectedShortOptionIndex: previous?.selectedShortOptionIndex,
      };
    }),
    ...(current?.short ? { short: cloneShortDocument(current.short) } : {}),
  };
  return {
    script: creatorScriptDocumentToPlainText(scriptDocument),
    scriptDocument,
  };
}
