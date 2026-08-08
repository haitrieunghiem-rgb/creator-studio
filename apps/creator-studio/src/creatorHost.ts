import { Channel, invoke } from '@tauri-apps/api/core';
import type {
  CreateProjectInput,
  CreatorProject,
  CreatorMusicDownloadEvent,
  CreatorMusicDownloadInput,
  CreatorMusicDownloadStart,
  CreatorMusicSearchResult,
  CreatorResourceFontImportResult,
  CreatorResourceFontListResult,
  CreatorResourceLibraryStatus,
  CreatorSentenceTextsInput,
  CreatorSentenceTextsResult,
  CreatorShortScriptOptionsInput,
  CreatorShortScriptOptionsResult,
  CreatorVoiceEnhanceInput,
  CreatorVoiceEnhanceProgress,
  CreatorVoiceEnhanceResult,
  MediaAsset,
  LibraryRenameInput,
  LibrarySoftDeleteInput,
  LibraryMediaOperationInput,
  LibraryMediaOperationResult,
  LibraryScanResult,
  LibrarySnapshotInput,
  LibrarySnapshotResult,
  ScanLibraryInput,
  SharedLibraryFileInput,
  SharedLibraryRenameInput,
  SharedLibraryRenameResult,
  SharedLibraryTrashInput,
  SharedLibraryTrashResult,
  SharedLibraryVideoConcatInput,
  SharedLibraryVideoTrimInput,
  TtsCredentialStatus,
  TtsJobEvent,
  TtsJobStatus,
  VideoTrimInput,
  VideoTrimResult,
} from './contracts';
import type {
  CreatorScriptSectionsRegenerateInput,
  CreatorScriptSectionsRegenerateResult,
} from './creatorRestartContracts';

export const creatorHost = {
  listProjects(): Promise<CreatorProject[]> {
    return invoke('project_list');
  },

  createProject(input: CreateProjectInput): Promise<CreatorProject> {
    return invoke('project_create', { input });
  },

  saveProject(project: CreatorProject): Promise<CreatorProject> {
    return invoke('project_save', { project });
  },

  deleteProject(projectId: string): Promise<void> {
    return invoke('project_delete', { projectId });
  },

  generateShortScriptOptions(input: CreatorShortScriptOptionsInput): Promise<CreatorShortScriptOptionsResult> {
    return invoke('script_short_options', { input });
  },

  generateSentenceTexts(input: CreatorSentenceTextsInput): Promise<CreatorSentenceTextsResult> {
    return invoke('script_sentence_texts', { input });
  },

  regenerateScriptSections(
    input: CreatorScriptSectionsRegenerateInput,
  ): Promise<CreatorScriptSectionsRegenerateResult> {
    return invoke('script_sections_regenerate', { input });
  },

  scanLibrary(input: ScanLibraryInput): Promise<MediaAsset[]> {
    return this.scanLibraryDetailed(input).then((result) => result.assets);
  },

  scanLibraryDetailed(input: ScanLibraryInput): Promise<LibraryScanResult> {
    return invoke('library_scan', { input });
  },

  snapshotSharedLibrary(input: LibrarySnapshotInput): Promise<LibrarySnapshotResult> {
    return invoke('shared_library_snapshot', { input });
  },

  trimVideo(input: VideoTrimInput): Promise<VideoTrimResult> {
    return invoke('video_trim', { input });
  },

  renameLibraryAsset(input: LibraryRenameInput): Promise<CreatorProject> {
    return invoke('library_asset_rename', { input });
  },

  softDeleteLibraryAsset(input: LibrarySoftDeleteInput): Promise<CreatorProject> {
    return invoke('library_asset_soft_delete', { input });
  },

  runLibraryMediaOperation(input: LibraryMediaOperationInput): Promise<LibraryMediaOperationResult> {
    return invoke('library_media_operation', { input });
  },

  openSharedLibraryAsset(input: SharedLibraryFileInput): Promise<void> {
    return invoke('shared_library_asset_open', { input });
  },

  openSharedLibraryRoot(root: string): Promise<void> {
    return invoke('shared_library_root_open', { input: { root } });
  },

  renameSharedLibraryAsset(input: SharedLibraryRenameInput): Promise<SharedLibraryRenameResult> {
    return invoke('shared_library_asset_rename', { input });
  },

  readSharedLibraryDocument(input: SharedLibraryFileInput): Promise<string> {
    return invoke('shared_library_document_read', { input });
  },

  trashSharedLibraryAssets(input: SharedLibraryTrashInput): Promise<SharedLibraryTrashResult> {
    return invoke('shared_library_assets_trash', { input });
  },

  trimSharedLibraryVideo(input: SharedLibraryVideoTrimInput): Promise<VideoTrimResult> {
    return invoke('shared_library_video_trim', { input });
  },

  concatSharedLibraryVideos(input: SharedLibraryVideoConcatInput): Promise<LibraryMediaOperationResult> {
    return invoke('shared_library_video_concat', { input });
  },

  resourceLibraryStatus(): Promise<CreatorResourceLibraryStatus> {
    return invoke('resource_library_status');
  },

  setResourceLibraryRoot(root: string): Promise<CreatorResourceLibraryStatus> {
    return invoke('resource_library_set_root', { input: { root } });
  },

  listResourceFonts(): Promise<CreatorResourceFontListResult> {
    return invoke('resource_font_list');
  },

  importResourceFonts(paths: string[]): Promise<CreatorResourceFontImportResult> {
    return invoke('resource_font_import', { input: { paths } });
  },

  runDirector(projectId: string, expectedUpdatedAtMs: number): Promise<CreatorProject> {
    return invoke('director_run', { projectId, expectedUpdatedAtMs });
  },

  verifySourceBindings(projectId: string, expectedUpdatedAtMs: number): Promise<void> {
    return invoke('source_binding_verify', { projectId, expectedUpdatedAtMs });
  },

  runStudioAgent(input: unknown): Promise<unknown> {
    return invoke('studio_agent_turn', { input });
  },

  searchYoutubeBgm(query: string, limit = 8): Promise<CreatorMusicSearchResult[]> {
    return invoke('studio_music_search', { input: { query, limit } });
  },

  downloadYoutubeBgm(
    input: CreatorMusicDownloadInput,
    onEvent: (event: CreatorMusicDownloadEvent) => void,
  ): Promise<CreatorMusicDownloadStart> {
    return invoke('studio_music_download', { input, onEvent: new Channel(onEvent) });
  },

  cancelYoutubeBgm(jobId: string): Promise<boolean> {
    return invoke('studio_music_cancel', { jobId });
  },

  enhanceStudioVoice(
    input: CreatorVoiceEnhanceInput,
    onProgress: (event: CreatorVoiceEnhanceProgress) => void,
  ): Promise<CreatorVoiceEnhanceResult> {
    return invoke('studio_voice_enhance', { input, onProgress: new Channel(onProgress) });
  },

  refineTemporal(projectId: string, expectedUpdatedAtMs: number): Promise<CreatorProject> {
    return invoke('temporal_refine_project', { projectId, expectedUpdatedAtMs });
  },

  recordExport(projectId: string, expectedUpdatedAtMs: number, path: string): Promise<CreatorProject> {
    return invoke('export_record_append', { projectId, expectedUpdatedAtMs, path });
  },

  ttsCredentialStatus(): Promise<TtsCredentialStatus> {
    return invoke('tts_minimax_credential_status');
  },

  saveTtsApiKey(apiKey: string): Promise<TtsCredentialStatus> {
    return invoke('tts_minimax_set_api_key', { apiKey });
  },

  generateTts(
    projectId: string,
    expectedUpdatedAtMs: number,
    requestId: string,
    onProgress: (event: TtsJobEvent) => void,
  ): Promise<CreatorProject> {
    const channel = new Channel<TtsJobEvent>(onProgress);
    return invoke('tts_generate_project', {
      projectId,
      expectedUpdatedAtMs,
      requestId,
      onProgress: channel,
    });
  },

  cancelTts(projectId: string, requestId: string): Promise<boolean> {
    return invoke('tts_cancel', { projectId, requestId });
  },

  ttsJobStatus(projectId: string): Promise<TtsJobStatus> {
    return invoke('tts_job_status', { projectId });
  },
};
