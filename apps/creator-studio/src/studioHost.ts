import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import { writeFile } from '@tauri-apps/plugin-fs';
import { revealItemInDir } from '@tauri-apps/plugin-opener';
import { showToast, type ToastType } from '@creator-studio/core/utils/toast';
import type {
  StudioRenderedReviewRequest,
  StudioRenderedReviewResult,
} from '@v3/compat/studio-runtime';
import type {
  CreatorMusicDownloadEvent,
  CreatorMusicSearchResult,
  CreatorProject,
  CreatorVoiceEnhanceOptions,
  CreatorVoiceEnhanceProgress,
} from './contracts';
import { creatorHost } from './creatorHost';
import {
  importCreatorResourceFonts,
  listCreatorResourceFonts,
} from './creatorResourceLibrary';
import { getSharedLibraryRoot, setSharedLibraryRoot } from './sharedLibrary';
import {
  editCreatorLibraryImage,
  pickCreatorLibraryImage,
  readCreatorLibraryImage,
  saveCreatorLibraryImage,
} from './libraryEditorHost';

export { setCreatorLibraryEditorRoot } from './libraryEditorHost';

type SaveStudioExportInput = {
  buffer: ArrayBuffer;
  fileName: string;
  mimeType: string;
};

type SaveStudioExportResult = {
  success: boolean;
  outputPath?: string;
  error?: string;
  cancelled?: boolean;
  libraryWarning?: string;
};

type CreatorStudioBridge = {
  events: {
    on(eventName: string, listener: (payload: Record<string, unknown>) => void): () => void;
  };
  ui: {
    toast(message: string, kind?: string): void;
  };
  system: {
    openFolder(path: string): Promise<void>;
  };
  studio: {
    capabilities: {
      legacyAgentWorkflows: false;
      polishAgent: true;
      fontAgent: true;
      voiceAgent: true;
      youtubeBgm: true;
      internalProjectNavigation: false;
      legacyHistoryDrawer: false;
      remoteSoundLibrary: false;
      automatedVerification: true;
      externalMediaCatalog: true;
      internalMediaImport: true;
      renderedFrameEvidence: boolean;
    };
    openWorkflow(workflowId: string): Promise<void>;
    isRenderedReviewEnabled(): boolean;
    reviewRenderedFrames(input: StudioRenderedReviewRequest): Promise<StudioRenderedReviewResult>;
  };
  library: {
    approveExternalFile(path: string): Promise<boolean>;
    getFileUrl(path: string): Promise<string>;
    readAsDataUrl(path: string): Promise<string>;
    pickExternalFile(): Promise<{ path: string; name: string; isImage: boolean } | null>;
    saveEditedImage(input: {
      sourcePath: string;
      dataUrl: string;
      ext: string;
      customName?: string;
    }): Promise<{ outputPath: string }>;
    aiEditImage(input: {
      imageBase64: string;
      mimeType?: string;
      prompt: string;
      maskBase64?: string;
    }): Promise<{ dataUrl: string; model: string }>;
    reveal(path: string): Promise<void>;
  };
  font: {
    list(): Promise<unknown>;
    upload(): Promise<unknown>;
    delete(): Promise<unknown>;
    rename(): Promise<unknown>;
  };
  autoEdit: {
    agentTurn(input: unknown): Promise<unknown>;
    pickVoiceFile(): Promise<{ success: boolean; canceled?: boolean; path?: string; error?: string }>;
    enhanceVoice(input: { inputPath: string; options?: CreatorVoiceEnhanceOptions }): Promise<{
      success: boolean;
      jobId?: string;
      outputPath?: string;
      durationSec?: number;
      error?: string;
    }>;
    searchBgm(input: { query: string; limit?: number }): Promise<{
      success: boolean;
      results?: CreatorMusicSearchResult[];
      error?: string;
    }>;
    downloadBgm(input: { videoId: string; title: string }): Promise<{
      success: boolean;
      jobId?: string;
      error?: string;
    }>;
    cancelBgmDownload(input: { jobId: string }): Promise<{ success: boolean; error?: string }>;
    verifyStudioExportSources(): Promise<void>;
    saveStudioExport(input: SaveStudioExportInput): Promise<SaveStudioExportResult>;
  };
};

export type CreatorVisualReviewContext = {
  projectId: string;
  expectedRevision: number;
  currentInputHash: string;
  studioProjectId: string;
  renderedReviewEligible: boolean;
  onProjectCommitted?: (project: CreatorProject) => void;
};

let activeVisualReviewContext: CreatorVisualReviewContext | null = null;
let activeWorkflowOpener: ((workflowId: string) => Promise<void>) | null = null;
type StudioEventName = 'autoEdit.bgmDownloadProgress'
  | 'autoEdit.bgmDownloadFinished'
  | 'voice:enhance-progress';
type StudioEventListener = (payload: Record<string, unknown>) => void;
const studioEventListeners: Record<StudioEventName, Set<StudioEventListener>> = {
  'autoEdit.bgmDownloadProgress': new Set(),
  'autoEdit.bgmDownloadFinished': new Set(),
  'voice:enhance-progress': new Set(),
};

function emitBgmEvent(event: CreatorMusicDownloadEvent): void {
  const eventName: StudioEventName = event.type === 'progress'
    ? 'autoEdit.bgmDownloadProgress'
    : 'autoEdit.bgmDownloadFinished';
  for (const listener of studioEventListeners[eventName]) listener(event);
}

function emitVoiceProgress(event: CreatorVoiceEnhanceProgress): void {
  for (const listener of studioEventListeners['voice:enhance-progress']) {
    listener(event as unknown as Record<string, unknown>);
  }
}

function musicError(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}

export function setCreatorWorkflowOpener(
  opener: ((workflowId: string) => Promise<void>) | null,
): void {
  activeWorkflowOpener = opener;
}

export function buildCreatorVisualReviewContext(
  project: CreatorProject,
  studioProjectId: string,
  currentRevisionId: string,
  onProjectCommitted?: (project: CreatorProject) => void,
  renderedReviewEligible = false,
): CreatorVisualReviewContext | null {
  if (!studioProjectId || studioProjectId !== currentRevisionId) return null;
  const context: CreatorVisualReviewContext = {
    projectId: project.id,
    expectedRevision: project.updatedAtMs,
    currentInputHash: project.currentInputHash,
    studioProjectId,
    renderedReviewEligible,
  };
  if (onProjectCommitted) context.onProjectCommitted = onProjectCommitted;
  return context;
}

export function setCreatorVisualReviewContext(context: CreatorVisualReviewContext | null): void {
  activeVisualReviewContext = context;
}

function safeExportFileName(value: string): string {
  const safe = value.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim();
  return safe || 'creator-export.mp4';
}

function exportExtension(fileName: string): string {
  return fileName.split('.').pop()?.toLowerCase() || 'mp4';
}

async function verifyScopedPath(path: string): Promise<void> {
  const response = await fetch(convertFileSrc(path), { headers: { Range: 'bytes=0-0' } });
  if (!response.ok) throw new Error(`File chưa được Creator Studio cấp quyền (${response.status})`);
  await response.body?.cancel();
}

function validateReviewFrames(input: StudioRenderedReviewRequest): void {
  const count = input.timestampsMs.length;
  if (count < 1 || count > 4 || input.beforeFrames.length !== count || input.afterFrames.length !== count) {
    throw new Error('Rendered review cần 1..4 cặp frame');
  }
  for (const [index, timestampMs] of input.timestampsMs.entries()) {
    if (!Number.isInteger(timestampMs)
      || timestampMs < 0
      || (index > 0 && input.timestampsMs[index - 1] >= timestampMs)) {
      throw new Error('Rendered review timestamps không hợp lệ');
    }
    for (const frame of [input.beforeFrames[index], input.afterFrames[index]]) {
      if (frame.timestampMs !== timestampMs || frame.blob.type !== 'image/jpeg' || frame.blob.size > 2 * 1024 * 1024) {
        throw new Error('Rendered review frame không khớp timestamp/JPEG bound');
      }
    }
  }
}

async function recordExportForCurrentRevision(outputPath: string): Promise<string | undefined> {
  const context = activeVisualReviewContext;
  if (!context) {
    return 'File đã lưu; chỉ bản dựng hiện tại mới được ghi vào Thư viện project';
  }
  try {
    const recorded = await creatorHost.recordExport(
      context.projectId,
      context.expectedRevision,
      outputPath,
    );
    const active = activeVisualReviewContext;
    if (active?.projectId === context.projectId
      && active.studioProjectId === context.studioProjectId
      && active.expectedRevision === context.expectedRevision) {
      activeVisualReviewContext = {
        ...active,
        expectedRevision: recorded.updatedAtMs,
        currentInputHash: recorded.currentInputHash,
      };
      context.onProjectCommitted?.(recorded);
    }
    return undefined;
  } catch (reason) {
    const detail = reason instanceof Error ? reason.message : String(reason);
    return `File đã lưu nhưng chưa ghi được vào Thư viện project: ${detail}`;
  }
}

async function uploadReviewFrames(
  evidenceId: string,
  phase: 'before' | 'after',
  frames: StudioRenderedReviewRequest['beforeFrames'],
): Promise<void> {
  for (const [index, frame] of frames.entries()) {
    await invoke('studio_visual_put_frame', new Uint8Array(await frame.blob.arrayBuffer()), {
      headers: {
        'x-creator-evidence-id': evidenceId,
        'x-creator-frame-phase': phase,
        'x-creator-frame-index': String(index),
        'x-creator-timestamp-ms': String(frame.timestampMs),
      },
    });
  }
}

async function reviewRenderedFrames(
  input: StudioRenderedReviewRequest,
): Promise<StudioRenderedReviewResult> {
  const context = activeVisualReviewContext;
  if (!context?.renderedReviewEligible || input.studioProjectId !== context.studioProjectId) {
    return { success: false, error: 'Visual review chỉ chạy trên current Director revision' };
  }
  let evidenceId = '';
  try {
    validateReviewFrames(input);
    const started = await invoke<{ evidenceId: string }>('studio_visual_begin', {
      input: {
        projectId: context.projectId,
        expectedRevision: context.expectedRevision,
        currentInputHash: context.currentInputHash,
        studioProjectId: context.studioProjectId,
        studioSceneId: input.studioSceneId,
        beforeSnapshotHash: input.beforeSnapshotHash,
        afterSnapshotHash: input.afterSnapshotHash,
        timestampsMs: input.timestampsMs,
      },
    });
    evidenceId = started.evidenceId;
    await uploadReviewFrames(evidenceId, 'before', input.beforeFrames);
    await uploadReviewFrames(evidenceId, 'after', input.afterFrames);
    const result = await invoke<StudioRenderedReviewResult>('studio_visual_consume_review', {
      input: { evidenceId, prompt: input.goal, context: input.context },
    });
    evidenceId = '';
    return result;
  } catch (reason) {
    if (evidenceId) {
      await invoke('studio_visual_abort', { evidenceId }).catch(() => undefined);
    }
    return { success: false, error: reason instanceof Error ? reason.message : String(reason) };
  }
}

const bridge: CreatorStudioBridge = {
  events: {
    on(eventName, listener) {
      if (!(eventName in studioEventListeners)) return () => undefined;
      const listeners = studioEventListeners[eventName as StudioEventName];
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  },
  ui: {
    toast(message, kind) {
      const type: ToastType = kind === 'error' || kind === 'success' || kind === 'warn'
        ? kind : 'info';
      showToast(message, type);
    },
  },
  system: {
    openFolder(path) {
      return creatorHost.openSharedLibraryRoot(path);
    },
  },
  studio: {
    capabilities: {
      legacyAgentWorkflows: false,
      polishAgent: true,
      fontAgent: true,
      voiceAgent: true,
      youtubeBgm: true,
      internalProjectNavigation: false,
      legacyHistoryDrawer: false,
      remoteSoundLibrary: false,
      automatedVerification: true,
      externalMediaCatalog: true,
      internalMediaImport: true,
      renderedFrameEvidence: true,
    },
    async openWorkflow(workflowId) {
      if (!activeWorkflowOpener) throw new Error('Workflow Creator chưa sẵn sàng');
      await activeWorkflowOpener(workflowId);
    },
    isRenderedReviewEnabled: () => activeVisualReviewContext?.renderedReviewEligible === true,
    reviewRenderedFrames,
  },
  library: {
    async approveExternalFile(path) {
      await verifyScopedPath(path);
      return true;
    },
    async getFileUrl(path) {
      return convertFileSrc(path);
    },
    readAsDataUrl: readCreatorLibraryImage,
    pickExternalFile: pickCreatorLibraryImage,
    saveEditedImage: saveCreatorLibraryImage,
    aiEditImage: editCreatorLibraryImage,
    async reveal(path) {
      await revealItemInDir(path);
    },
  },
  font: {
    list: listCreatorResourceFonts,
    upload: importCreatorResourceFonts,
    async delete() {
      return { success: false, error: 'Creator chưa hỗ trợ xóa font trong app; hãy quản lý trong kho tài nguyên' };
    },
    async rename() {
      return { success: false, error: 'Đổi tên font trực tiếp trong folder Fonts rồi mở lại Studio' };
    },
  },
  autoEdit: {
    agentTurn(input) {
      return invoke('studio_agent_turn', { input });
    },
    async pickVoiceFile() {
      try {
        const selected = await open({
          multiple: false,
          directory: false,
          title: 'Chọn file voice',
          filters: [{ name: 'Voice', extensions: ['mp3', 'wav', 'm4a'] }],
        });
        return typeof selected === 'string'
          ? { success: true, path: selected }
          : { success: true, canceled: true };
      } catch (reason) {
        return { success: false, error: musicError(reason) };
      }
    },
    async enhanceVoice({ inputPath, options }) {
      try {
        const result = await creatorHost.enhanceStudioVoice({
          inputPath,
          libraryRoot: getSharedLibraryRoot(),
          options,
        }, emitVoiceProgress);
        return { success: true, ...result };
      } catch (reason) {
        return { success: false, error: musicError(reason) };
      }
    },
    async searchBgm({ query, limit }) {
      try {
        return { success: true, results: await creatorHost.searchYoutubeBgm(query, limit) };
      } catch (reason) {
        return { success: false, error: musicError(reason) };
      }
    },
    async downloadBgm({ videoId, title }) {
      try {
        const result = await creatorHost.downloadYoutubeBgm({
          videoId,
          title,
          libraryRoot: getSharedLibraryRoot(),
        }, emitBgmEvent);
        return { success: true, jobId: result.jobId };
      } catch (reason) {
        return { success: false, error: musicError(reason) };
      }
    },
    async cancelBgmDownload({ jobId }) {
      try {
        const canceled = await creatorHost.cancelYoutubeBgm(jobId);
        return canceled
          ? { success: true }
          : { success: false, error: 'Music job không còn hoạt động' };
      } catch (reason) {
        return { success: false, error: musicError(reason) };
      }
    },
    async verifyStudioExportSources() {
      const context = activeVisualReviewContext;
      if (!context) return;
      await creatorHost.verifySourceBindings(context.projectId, context.expectedRevision);
    },
    async saveStudioExport({ buffer, fileName }): Promise<SaveStudioExportResult> {
      const safeName = safeExportFileName(fileName);
      const extension = exportExtension(safeName);
      const outputPath = await save({
        title: 'Lưu video đã xuất',
        defaultPath: safeName,
        filters: [{ name: 'Video', extensions: [extension] }],
      });
      if (!outputPath) return { success: false, cancelled: true };
      try {
        await writeFile(outputPath, new Uint8Array(buffer));
        const libraryWarning = await recordExportForCurrentRevision(outputPath);
        return libraryWarning
          ? { success: true, outputPath, libraryWarning }
          : { success: true, outputPath };
      } catch (reason) {
        return {
          success: false,
          error: reason instanceof Error ? reason.message : String(reason),
        };
      }
    },
  },
};

export function installCreatorStudioBridge(): void {
  const host = globalThis as typeof globalThis & { creator?: CreatorStudioBridge };
  host.creator ??= bridge;
}

export async function pickLibraryFolder(): Promise<string | null> {
  const selected = await open({
    directory: true,
    multiple: false,
    recursive: true,
    title: 'Chọn folder khác cho Thư viện',
  });
  return typeof selected === 'string' ? setSharedLibraryRoot(selected) : null;
}

export function libraryAssetUrl(path: string): string {
  return convertFileSrc(path);
}

export async function revealLibraryAsset(path: string): Promise<void> {
  await revealItemInDir(path);
}
