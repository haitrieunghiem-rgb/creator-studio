import type { SelectedKeyframeRef } from "@v3/animation/types";
import type { MediaTime } from "@v3/wasm";

// ─── Constants ───────────────────────────────────────────────────────────────

export const KEYFRAME_INDICATOR_MIN_WIDTH_PX = 40;
export const ELEMENT_RING_WIDTH_PX = 1.5;
export const THUMBNAIL_ASPECT_RATIO = 16 / 9;

// ─── Local interfaces ────────────────────────────────────────────────────────

export interface KeyframeIndicator {
	time: MediaTime;
	offsetPx: number;
	keyframes: SelectedKeyframeRef[];
}
