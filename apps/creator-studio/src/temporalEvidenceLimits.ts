export const MAX_TEMPORAL_VIDEOS = 16;
export const TEMPORAL_FRAME_COUNT = 12;
export const TEMPORAL_COLUMNS = 4;
export const TEMPORAL_FRAME_WIDTH = 320;
export const TEMPORAL_FRAME_HEIGHT = 180;
export const TEMPORAL_CELL_FOOTER_HEIGHT = 30;
export const TEMPORAL_SHEET_WIDTH = TEMPORAL_COLUMNS * TEMPORAL_FRAME_WIDTH;
export const MAX_TEMPORAL_SHEET_BYTES = 1024 * 1024;
export const TEMPORAL_ANALYSIS_TIMEOUT_MS = 30_000;
export const TEMPORAL_TOTAL_TIMEOUT_MS = 180_000;
export const TEMPORAL_DECODE_CONCURRENCY = 2;

const PROJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function temporalAnalysisRuntimeDir(projectId: string): string {
  if (!PROJECT_ID.test(projectId)) throw new Error('Project id không hợp lệ cho temporal evidence');
  return `creator-studio/projects/${projectId}/.runtime/temporal-analysis`;
}

export function temporalSheetFileName(index: number): string {
  return `temporal-video-${String(index + 1).padStart(2, '0')}.jpg`;
}
