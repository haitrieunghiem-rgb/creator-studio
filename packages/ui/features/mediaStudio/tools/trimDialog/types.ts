import type { LibraryEntry } from '../../library/useCreatorLibrary';

export type DragMode = 'start' | 'end' | 'range' | 'playhead' | null;

export interface ActiveRange {
  id: string;
  start: number;
  end: number;
}

export type Props = {
  entry: LibraryEntry;
  onClose: () => void;
  onJobQueued: (job: { jobId: string; title?: string; outputPath?: string }) => void;
};

export const MIN_CLIP_SEC = 0.05;
export const TIMELINE_TRACK_HEIGHT = 52;
export const FILMSTRIP_MIN_FRAMES = 10;
export const FILMSTRIP_MAX_FRAMES = 28;
export const FILMSTRIP_TARGET_PX_PER_FRAME = 56;
