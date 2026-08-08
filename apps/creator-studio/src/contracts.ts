import type { ProductionRecipe } from './productionRecipe';

export type WorkspaceId = 'script' | 'library' | 'studio';

export type MediaKind = 'video' | 'audio' | 'image' | 'other';
export type AspectRatio = '9:16' | '16:9' | '1:1';
export type DirectorAssetRole = 'visual' | 'voiceover' | 'music' | 'sfx' | 'audio';

export interface MediaAsset {
  id: string;
  path: string;
  name: string;
  kind: MediaKind;
  sizeBytes: number;
}

export interface DirectorAssetUse {
  assetId: string;
  role: DirectorAssetRole;
  sourceStartSec: number;
  sourceEndSec: number | null;
  gainDb: number;
  loop: boolean;
}

export interface DirectorScene {
  id: string;
  title: string;
  purpose: string;
  narration: string;
  visualIntent: string;
  assetUses: DirectorAssetUse[];
  durationSec: number;
  editNotes: string;
}

export interface DirectorSourceBinding {
  assetId: string;
  canonicalPath: string;
  sizeBytes: number;
  modifiedAtMs: number;
  sha256: string;
}

export interface StudioWorkflowStep {
  id: string;
  capability: string;
  config: Record<string, unknown>;
}

export interface StudioWorkflowDefinition {
  id: string;
  version: number;
  name: string;
  steps: StudioWorkflowStep[];
}

export interface StudioWorkflowSelection {
  definition: StudioWorkflowDefinition;
  inputs: Record<string, unknown>;
}

export interface StudioWorkflowOutput {
  kind: string;
  payload: object;
}

export type StudioWorkflowRunStatus = 'ready';

export interface StudioWorkflowRunArtifact {
  id: string;
  workflow: StudioWorkflowSelection;
  inputHash: string;
  status: StudioWorkflowRunStatus;
  sourceBindings: DirectorSourceBinding[];
  output: StudioWorkflowOutput;
  diagnostics: string[];
  createdAtMs: number;
}

interface DirectorPlanFields {
  projectTitle: string;
  strategy: string;
  productionRecipe: ProductionRecipe;
  scriptDraft: string;
  scenes: DirectorScene[];
  confidence: number;
  clarification: string;
  generationInputHash: string;
  /** Project cũ có thể thiếu field này; READY plan có media sẽ bị chặn cho tới khi dựng lại. */
  sourceBindings?: DirectorSourceBinding[];
}

export type DirectorPlan = DirectorPlanFields & (
  | { status: 'ready' }
  | { status: 'needs-clarification' }
);

export interface VoiceSettings {
  provider: 'minimax';
  model: string;
  voiceId: string;
  speed: number;
  volume: number;
  pitch: number;
}

export interface VoiceArtifact {
  sceneId: string;
  path: string;
  durationSec: number;
  sha256: string;
  generationInputHash: string;
  generatedAtMs: number;
}

export interface WorkflowVoiceArtifact {
  workflowId: string;
  unitId: string;
  provider?: 'minimax';
  path: string;
  durationSec: number;
  sha256: string;
  generationInputHash: string;
  generatedAtMs: number;
}

export interface VoiceState {
  settings: VoiceSettings;
  artifacts: VoiceArtifact[];
  /** Schema v4; optional trên wire để frontend đọc fixture/project v3 trước migration. */
  workflowArtifacts?: WorkflowVoiceArtifact[];
}

export interface CreatorLibraryState {
  favoritePaths: string[];
}

export interface ExportRecord {
  id: string;
  path: string;
  format: 'mp4' | 'webm';
  generationInputHash: string;
  exportedAtMs: number;
}

export type CreatorScriptSceneKind = 'hook' | 'body' | 'end';

export interface CreatorScriptKeywordMark {
  anchorText: string;
  displayText: string;
}

export interface CreatorScriptSourceSlot {
  sourceTag: string;
  inSec?: number;
  outSec?: number;
}

export interface CreatorScriptSegmentSplitMark {
  anchorText: string;
  layout: 'full' | 'diagonal' | 'split2-v' | 'split2-h' | 'split3' | 'split4';
  slots: CreatorScriptSourceSlot[];
}

export interface CreatorShortScriptOption {
  label: string;
  style: string;
  text: string;
  score?: number;
  reason?: string;
}

export interface CreatorShortDocument {
  opening: string;
  afterIntro: string;
  sourceAssetIds: string[];
  options?: CreatorShortScriptOption[];
  selectedOptionIndex?: number;
}

export interface CreatorScriptScene {
  id: string;
  kind: CreatorScriptSceneKind;
  title: string;
  /** Plain text canonical dùng để derive `project.script` cho AI hiện tại. */
  narration: string;
  /** Nội dung rich của editor; không chứa source binding theo filename. */
  narrationHtml: string;
  visual: string;
  keywordMarks: CreatorScriptKeywordMark[];
  /** Tên file do user gán thủ công cho cả phần, theo đúng thứ tự. */
  partSources?: string[];
  /** Source do user gán cho riêng đoạn narration đã chọn. */
  segmentSplitMarks?: CreatorScriptSegmentSplitMark[];
  /** Voiceover short thủ công của phần; rỗng nghĩa là chưa soạn. */
  shortText?: string;
  /** Các phương án short đã duyệt để dựng sẵn và chuyển qua lại trong Studio. */
  shortOptions?: CreatorShortScriptOption[];
  selectedShortOptionIndex?: number;
}

export interface CreatorScriptDocument {
  version: 1;
  scenes: CreatorScriptScene[];
  /** Short độc lập của project; không thuộc hoặc tham chiếu scene video dài. */
  short?: CreatorShortDocument;
}

export interface CreatorShortScriptOptionsInput {
  sectionTitle: string;
  sectionScript: string;
  targetDurationSec?: number;
  peakLabel?: string;
  selectedExcerpt?: string;
}

export interface CreatorShortScriptOptionsResult {
  options: CreatorShortScriptOption[];
}

export interface CreatorSentenceTextsInput {
  sentences: string[];
}

export interface CreatorSentenceTextsResult {
  texts: string[];
}

export interface CreatorProject {
  schemaVersion: number;
  id: string;
  name: string;
  brief: string;
  script: string;
  /** Optional trên wire để frontend vẫn đọc được project Creator cũ chưa migrate. */
  scriptDocument?: CreatorScriptDocument;
  outputSpec: { aspectRatio: AspectRatio };
  libraryFolder: string | null;
  assets: MediaAsset[];
  currentInputHash: string;
  directorPlan: DirectorPlan | null;
  /** Optional trên wire để frontend vẫn đọc được project Creator schema 1/2. */
  workflow?: StudioWorkflowSelection | null;
  /** Optional trên wire để frontend vẫn đọc được project Creator schema 1/2. */
  workflowRuns?: StudioWorkflowRunArtifact[];
  /** Schema v4; optional trên wire để frontend đọc fixture/project v3 trước migration. */
  library?: CreatorLibraryState;
  voice: VoiceState;
  exportRecords: ExportRecord[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CreateProjectInput {
  name: string;
  brief: string;
}

export interface ScanLibraryInput {
  folder: string;
  limit?: number;
}

export interface LibraryScanResult {
  assets: MediaAsset[];
  warnings: string[];
  partial: boolean;
  skippedEntries: number;
  totalEntries: number;
  truncatedEntries: number;
}

export interface LibrarySnapshotInput {
  sourceRoot: string;
  targetRoot: string;
}

export interface LibrarySnapshotResult {
  snapshotPath: string;
  manifestPath: string;
  fileCount: number;
  totalBytes: number;
}

export interface VideoTrimInput {
  projectId: string;
  expectedUpdatedAtMs: number;
  sourcePath: string;
  startSec: number;
  endSec: number;
  outputFormat: 'source' | 'mp4';
  customName?: string;
  outputDirectory?: string;
}

export interface VideoTrimResult {
  outputPath: string;
}

export interface SharedLibraryVideoTrimInput {
  root: string;
  sourcePath: string;
  startSec: number;
  endSec: number;
  outputFormat: 'source' | 'mp4';
  customName?: string;
  outputDirectory?: string;
}

export interface SharedLibraryVideoConcatInput {
  root: string;
  sourcePaths: string[];
}

export interface WorkflowResultCommitInput {
  projectId: string;
  expectedUpdatedAtMs: number;
  workflowId: string;
  workflowVersion: number;
  usedAssetIds: string[];
  output: StudioWorkflowOutput;
  diagnostics: string[];
}

export interface LibraryRenameInput {
  projectId: string;
  expectedUpdatedAtMs: number;
  assetId: string;
  newName: string;
}

export interface LibrarySoftDeleteInput {
  projectId: string;
  expectedUpdatedAtMs: number;
  assetId: string;
}

export type LibraryDocumentReadInput = LibrarySoftDeleteInput;

export interface LibraryMediaOperationInput {
  projectId: string;
  expectedUpdatedAtMs: number;
  assetIds: string[];
  mode: 'concat' | 'collage';
  customName?: string;
}

export interface LibraryMediaOperationResult {
  outputPath: string;
}

export interface SharedLibraryFileInput {
  root: string;
  path: string;
}

export interface SharedLibraryRenameInput extends SharedLibraryFileInput {
  newName: string;
}

export interface SharedLibraryRenameResult {
  path: string;
  name: string;
}

export interface SharedLibraryTrashInput {
  root: string;
  paths: string[];
}

export interface SharedLibraryTrashResult {
  trashed: number;
}

export interface CreatorMusicSearchResult {
  videoId: string;
  title: string;
  duration: number;
  thumbnail: string;
  uploader: string;
  viewCount: number;
}

export interface CreatorMusicDownloadInput {
  videoId: string;
  title: string;
  libraryRoot: string;
}

export type CreatorMusicDownloadEvent =
  | { type: 'progress'; jobId: string; ratio: number; message: string }
  | { type: 'finished'; jobId: string; ok: boolean; outputPath?: string; error?: string };

export interface CreatorMusicDownloadStart {
  jobId: string;
}

export interface CreatorVoiceEnhanceOptions {
  highpassHz?: number;
  warmthGainDb?: number;
  denoiseDb?: number;
  deesser?: number;
  compressorRatio?: number;
  compressorThresholdDb?: number;
  pitchSemitones?: number;
  playbackSpeed?: number;
  presenceGainDb?: number;
  loudnessLufs?: number;
  bitrateKbps?: number;
}

export interface CreatorVoiceEnhanceInput {
  inputPath: string;
  libraryRoot: string;
  options?: CreatorVoiceEnhanceOptions;
}

export interface CreatorVoiceEnhanceProgress {
  jobId: string;
  ratio: number;
  message: string;
}

export interface CreatorVoiceEnhanceResult {
  jobId: string;
  outputPath: string;
  durationSec: number;
}

export type TtsCredentialStatus = 'configured' | 'missing' | 'unavailable';

export interface CreatorResourceLibraryStatus {
  root: string | null;
  folders: {
    fonts: string;
  } | null;
  counts: {
    fonts: number;
  };
}

export interface CreatorResourceFontEntry {
  id: string;
  family: string;
  filePath: string;
  format: 'truetype' | 'opentype' | 'woff' | 'woff2';
  sizeBytes: number;
  mtimeMs: number;
}

export interface CreatorResourceFontListResult {
  success: boolean;
  entries: CreatorResourceFontEntry[];
}

export interface CreatorResourceFontImportResult {
  success: boolean;
  added: CreatorResourceFontEntry[];
  errors: string[];
}

export type TtsJobEvent = { sequence: number } & (
  | { type: 'started'; totalScenes: number }
  | { type: 'scene-skipped' | 'scene-started' | 'cache-hit' | 'cache-rejected' | 'scene-ready'; sceneId: string }
  | { type: 'provider-attempt'; sceneId: string; attempt: number; max: number }
  | { type: 'duration-retry'; sceneId: string; attempt: number; durationMs: number; maxExpectedMs: number }
  | { type: 'completed'; artifactCount: number }
  | { type: 'canceled' }
  | { type: 'failed'; sceneId: string | null }
);

export type TtsJobStatus =
  | { status: 'idle' }
  | { status: 'running'; requestId: string };
