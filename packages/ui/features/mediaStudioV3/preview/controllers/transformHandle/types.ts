import type { MediaAsset } from "@v3/media/types";
import type { Corner, Edge, ElementBounds } from "@v3/preview/element-bounds";
import type { SnapLine } from "@v3/preview/preview-snap";
import type { ElementAnimations } from "@v3/animation/types";
import type { ParamValues } from "@v3/params";
import type { Transform } from "@v3/rendering";
import type {
	ElementRef,
	SceneTracks,
	TimelineElement,
	VisualElement,
} from "@v3/timeline";

// ---------------------------------------------------------------------------
// Primitive aliases (internal)
// ---------------------------------------------------------------------------

export type Point = { readonly x: number; readonly y: number };
export type CanvasSize = { readonly width: number; readonly height: number };
export type HandleType = Corner | Edge | "rotation";

// ---------------------------------------------------------------------------
// Pointer-capture state (internal)
// ---------------------------------------------------------------------------

export interface CapturedPointerState {
	readonly pointerId: number;
	readonly captureTarget: HTMLElement;
}

export interface CornerScaleSession extends CapturedPointerState {
	readonly kind: "corner-scale";
	readonly corner: Corner;
	readonly trackId: string;
	readonly elementId: string;
	readonly initialTransform: Transform;
	readonly initialParams: ParamValues;
	readonly initialDistance: number;
	readonly initialBoundsCx: number;
	readonly initialBoundsCy: number;
	readonly baseWidth: number;
	readonly baseHeight: number;
	readonly shouldClearScaleAnimation: boolean;
	readonly animationsWithoutScale: ElementAnimations | undefined;
}

export interface EdgeScaleSession extends CapturedPointerState {
	readonly kind: "edge-scale";
	readonly edge: Edge;
	readonly trackId: string;
	readonly elementId: string;
	readonly initialTransform: Transform;
	readonly initialParams: ParamValues;
	readonly initialBoundsCx: number;
	readonly initialBoundsCy: number;
	readonly baseWidth: number;
	readonly baseHeight: number;
	readonly rotationRad: number;
	readonly shouldClearScaleAnimation: boolean;
	readonly animationsWithoutScale: ElementAnimations | undefined;
}

export interface RotationSession extends CapturedPointerState {
	readonly kind: "rotation";
	readonly trackId: string;
	readonly elementId: string;
	readonly initialTransform: Transform;
	readonly initialParams: ParamValues;
	readonly initialAngle: number;
	readonly initialBoundsCx: number;
	readonly initialBoundsCy: number;
}

export type TransformSession =
	| { readonly kind: "idle" }
	| CornerScaleSession
	| EdgeScaleSession
	| RotationSession;

export const IDLE_SESSION: TransformSession = { kind: "idle" };

export interface VisualSelectionContext {
	readonly trackId: string;
	readonly elementId: string;
	readonly element: VisualElement;
	readonly bounds: ElementBounds;
	readonly resolvedTransform: Transform;
}

// ---------------------------------------------------------------------------
// Exported public interfaces (preserved exactly)
// ---------------------------------------------------------------------------

export interface PreviewViewportAdapter {
	screenToCanvas: ({
		clientX,
		clientY,
	}: {
		clientX: number;
		clientY: number;
	}) => Point | null;
	screenPixelsToLogicalThreshold: ({
		screenPixels,
	}: {
		screenPixels: number;
	}) => Point;
}

export interface InputAdapter {
	isShiftHeld: () => boolean;
}

export interface SceneReader {
	getSelectedElements: () => readonly ElementRef[];
	getTracks: () => SceneTracks;
	getCurrentTime: () => number;
	getMediaAssets: () => MediaAsset[];
	getCanvasSize: () => CanvasSize;
}

export interface TimelinePreviewUpdate {
	readonly trackId: string;
	readonly elementId: string;
	readonly updates: Partial<TimelineElement>;
}

export interface TimelineOps {
	previewElements: (updates: readonly TimelinePreviewUpdate[]) => void;
	commitPreview: () => void;
	discardPreview: () => void;
}

export interface PreviewOptions {
	onSnapLinesChange?: (lines: SnapLine[]) => void;
}

export interface TransformHandleDeps {
	viewport: PreviewViewportAdapter;
	input: InputAdapter;
	scene: SceneReader;
	timeline: TimelineOps;
	preview: PreviewOptions;
}

export interface TransformHandleDepsRef {
	readonly current: TransformHandleDeps;
}
