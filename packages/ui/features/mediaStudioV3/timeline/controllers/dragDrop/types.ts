import type { DragEvent } from "react";
import type { FrameRate } from "opencut-wasm";
import type { TimelineDragSource } from "@v3/timeline/drag-source";
import type {
	TrackType,
	DropTarget,
	ElementType,
	SceneTracks,
	TimelineTrack,
	CreateTimelineElement,
} from "@v3/timeline";
import type { MediaAsset } from "@v3/media/types";
import type { ProcessedMediaAsset } from "@v3/media/processing";
import type { Command } from "@v3/commands/base-command";
import type { MediaTime } from "@v3/wasm";

// Re-export so callers who import from the original path still see the same
// shapes via the barrel in drag-drop-controller.ts.

export interface DragDropConfig {
	zoomLevel: number;
	getContainerEl: () => HTMLDivElement | null;
	getHeaderEl: () => HTMLElement | null;
	getTracksScrollEl: () => HTMLDivElement | null;
	getActiveProjectFps: () => FrameRate | null;
	getActiveProjectId: () => string | null;
	getSceneTracks: () => SceneTracks;
	getCurrentPlayheadTime: () => MediaTime;
	getMediaAssets: () => MediaAsset[];
	dragSource: TimelineDragSource;
	addMediaAsset: (args: {
		projectId: string;
		asset: ProcessedMediaAsset;
	}) => Promise<MediaAsset | null>;
	executeCommand: (command: Command) => void;
	insertElement: (args: {
		placement: { mode: "explicit"; trackId: string };
		element: CreateTimelineElement;
	}) => void;
	addClipEffect: (args: {
		trackId: string;
		elementId: string;
		effectType: string;
	}) => void;
	importLayeredPsds?: (args: {
		files: File[];
		startTime: MediaTime;
	}) => Promise<void>;
	importProjectFiles?: (args: {
		fcpxmlFiles: File[];
		prprojFiles: File[];
	}) => Promise<void>;
}

export interface DragDropConfigRef {
	readonly current: DragDropConfig;
}

// --- Internal state types ---

export interface DragOverState {
	kind: "over";
	dropTarget: DropTarget | null;
	elementType: ElementType | null;
}

export type DragDropState = { kind: "idle" } | DragOverState;

export interface TimelineCoords {
	mouseX: number;
	mouseY: number;
}
