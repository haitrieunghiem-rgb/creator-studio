import type { ElementAnimations } from "@v3/animation/types";
import { buildGraphicElement } from "@v3/timeline/element-utils";
import type { CreateGraphicElement } from "@v3/timeline";
import { DEFAULT_NEW_ELEMENT_DURATION } from "@v3/timeline/creation";
import { DEFAULT_GRAPHIC_SOURCE_SIZE } from "@v3/graphics";
import { buildDefaultMaskInstance, registerDefaultMasks } from "@v3/masks";
import type { RectangleMaskParams } from "@v3/masks/types";
import type { Transform } from "@v3/rendering";
import { getMediaBaseFitScale } from "@v3/rendering";
import type { ParamValue } from "@v3/params";
import { generateUUID } from "@v3/utils/id";
import {
	addMediaTime,
	mediaTimeFromSeconds,
	mediaTimeToSeconds,
	type MediaTime,
} from "@v3/wasm";

export type QuickGraphicDrawTool =
	| "ellipse"
	| "ellipse-blink"
	| "rectangle"
	| "rectangle-blink"
	| "arrow"
	| "highlight-rectangle"
	| "underline"
	| "redact-rectangle"
	| "spotlight-ellipse"
	| "spotlight-rectangle";

export type QuickDrawTool =
	| QuickGraphicDrawTool
	| "paint-brush"
	| "paint-eraser"
	| "clone-stamp"
	| "healing-brush"
	| "marquee-rectangle"
	| "marquee-ellipse"
	| "lasso-mask"
	| "zoom-region"
	| "blur-region"
	| "pixelate-region"
	| "motion-path";

export interface QuickPoint {
	x: number;
	y: number;
}

export interface QuickBounds extends QuickPoint {
	width: number;
	height: number;
}

export interface QuickZoomKeyframe {
	propertyPath: "transform.positionX" | "transform.positionY" | "transform.scaleX" | "transform.scaleY";
	time: MediaTime;
	value: ParamValue;
	interpolation: "linear";
}

const RED = "#ef4444";
const DEFAULT_QUICK_GRAPHIC_STROKE_PIXELS = 10;
const QUICK_GRAPHIC_REFERENCE_EDGE = 1080;

function getGraphicBaseFitScale(canvasSize: { width: number; height: number }): number {
	return getMediaBaseFitScale({
		fit: "contain",
		canvasWidth: canvasSize.width,
		canvasHeight: canvasSize.height,
		sourceWidth: DEFAULT_GRAPHIC_SOURCE_SIZE,
		sourceHeight: DEFAULT_GRAPHIC_SOURCE_SIZE,
	});
}

function getQuickGraphicResolutionScale(canvasSize: { width: number; height: number }): number {
	return Math.max(0.01, Math.min(canvasSize.width, canvasSize.height) / QUICK_GRAPHIC_REFERENCE_EDGE);
}

export function getQuickGraphicStrokeWidth({
	canvasSize,
	scaleX,
	scaleY,
	canvasPixels,
}: {
	canvasSize: { width: number; height: number };
	scaleX: number;
	scaleY: number;
	canvasPixels: number;
}): number {
	const renderedScale = getGraphicBaseFitScale(canvasSize) * Math.min(Math.abs(scaleX), Math.abs(scaleY));
	const resolutionIndependentPixels = Math.max(0, canvasPixels) * getQuickGraphicResolutionScale(canvasSize);
	return Math.min(64, resolutionIndependentPixels / Math.max(0.01, renderedScale));
}

export function getQuickGraphicCanvasStrokeWidth({
	canvasSize,
	scaleX,
	scaleY,
	strokeWidth,
}: {
	canvasSize: { width: number; height: number };
	scaleX: number;
	scaleY: number;
	strokeWidth: number;
}): number {
	return Math.max(0, strokeWidth)
		* getGraphicBaseFitScale(canvasSize)
		* Math.min(Math.abs(scaleX), Math.abs(scaleY));
}

export function getQuickGraphicReferenceStrokeWidth({
	canvasSize,
	scaleX,
	scaleY,
	strokeWidth,
}: {
	canvasSize: { width: number; height: number };
	scaleX: number;
	scaleY: number;
	strokeWidth: number;
}): number {
	return getQuickGraphicCanvasStrokeWidth({ canvasSize, scaleX, scaleY, strokeWidth })
		/ getQuickGraphicResolutionScale(canvasSize);
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

export function normalizeQuickDrawBounds({
	start,
	end,
	canvasSize,
	lockAspect,
}: {
	start: QuickPoint;
	end: QuickPoint;
	canvasSize: { width: number; height: number };
	lockAspect: boolean;
}): QuickBounds {
	const dx = end.x - start.x;
	const dy = end.y - start.y;
	const width = lockAspect ? Math.max(Math.abs(dx), Math.abs(dy)) : Math.abs(dx);
	const height = lockAspect ? width : Math.abs(dy);
	const rawX = dx < 0 ? start.x - width : start.x;
	const rawY = dy < 0 ? start.y - height : start.y;
	const safeWidth = Math.min(width, canvasSize.width);
	const safeHeight = Math.min(height, canvasSize.height);
	return {
		x: clamp(rawX, 0, Math.max(0, canvasSize.width - safeWidth)),
		y: clamp(rawY, 0, Math.max(0, canvasSize.height - safeHeight)),
		width: safeWidth,
		height: safeHeight,
	};
}

function buildBlinkAnimations(): ElementAnimations {
	const durationSec = mediaTimeToSeconds({ time: DEFAULT_NEW_ELEMENT_DURATION });
	const keys = [];
	for (let time = 0; time < durationSec; time += 0.4) {
		keys.push({
			id: generateUUID(),
			time: mediaTimeFromSeconds({ seconds: time }),
			value: Math.round(time / 0.4) % 2 === 0 ? 1 : 0,
			segmentToNext: "step" as const,
			tangentMode: "flat" as const,
		});
	}
	return { opacity: { keys } };
}

function buildSpotlightElement({
	tool,
	bounds,
	canvasSize,
	startTime,
}: {
	tool: "spotlight-ellipse" | "spotlight-rectangle";
	bounds: QuickBounds;
	canvasSize: { width: number; height: number };
	startTime: MediaTime;
}): CreateGraphicElement {
	registerDefaultMasks();
	const baseFitScale = getGraphicBaseFitScale(canvasSize);
	const fittedSourceSize = DEFAULT_GRAPHIC_SOURCE_SIZE * baseFitScale;
	const mask = buildDefaultMaskInstance({
		maskType: tool === "spotlight-ellipse" ? "ellipse" : "rectangle",
		elementSize: canvasSize,
	});
	const params = mask.params as RectangleMaskParams;
	mask.params = {
		...params,
		centerX: (bounds.x + bounds.width / 2 - canvasSize.width / 2) / canvasSize.width,
		centerY: (bounds.y + bounds.height / 2 - canvasSize.height / 2) / canvasSize.height,
		width: bounds.width / canvasSize.width,
		height: bounds.height / canvasSize.height,
		feather: 24,
		inverted: true,
	};
	return {
		...buildGraphicElement({
			definitionId: "rectangle",
			name: tool === "spotlight-ellipse" ? "Spotlight tròn" : "Spotlight chữ nhật",
			startTime,
			params: {
				fill: "#000000",
				strokeWidth: 0,
				"transform.scaleX": canvasSize.width / fittedSourceSize,
				"transform.scaleY": canvasSize.height / fittedSourceSize,
				opacity: 0.68,
			},
		}),
		masks: [mask],
	};
}

export function buildQuickDrawElement({
	tool,
	bounds,
	canvasSize,
	startTime,
	dragVector,
}: {
	tool: QuickGraphicDrawTool;
	bounds: QuickBounds;
	canvasSize: { width: number; height: number };
	startTime: MediaTime;
	dragVector?: QuickPoint;
}): CreateGraphicElement | null {
	if (tool === "arrow" || tool === "underline") {
		if (!dragVector || Math.hypot(dragVector.x, dragVector.y) < 4) return null;
	} else if (bounds.width < 4 || bounds.height < 4) {
		return null;
	}
	if (tool === "spotlight-ellipse" || tool === "spotlight-rectangle") {
		return buildSpotlightElement({ tool, bounds, canvasSize, startTime });
	}

	const centerX = bounds.x + bounds.width / 2 - canvasSize.width / 2;
	const centerY = bounds.y + bounds.height / 2 - canvasSize.height / 2;
	const isArrow = tool === "arrow";
	const isUnderline = tool === "underline";
	const isLine = isArrow || isUnderline;
	const distance = dragVector ? Math.hypot(dragVector.x, dragVector.y) : bounds.width;
	const baseFitScale = getGraphicBaseFitScale(canvasSize);
	const fittedSourceSize = DEFAULT_GRAPHIC_SOURCE_SIZE * baseFitScale;
	const scaleX = (isLine ? distance : bounds.width) / fittedSourceSize;
	const scaleY = (isArrow
		? Math.max(36, Math.min(canvasSize.width, canvasSize.height) * 0.045)
		: isUnderline ? 12 : bounds.height)
		/ fittedSourceSize;
	const strokeWidth = getQuickGraphicStrokeWidth({
		canvasSize,
		scaleX,
		scaleY,
		canvasPixels: DEFAULT_QUICK_GRAPHIC_STROKE_PIXELS,
	});
	const blinking = tool === "ellipse-blink" || tool === "rectangle-blink";
	const definitionId = isArrow ? "arrow" : tool.startsWith("ellipse") ? "ellipse" : "rectangle";
	const fill = tool === "highlight-rectangle"
		? "#facc1559"
		: tool === "redact-rectangle" ? "#000000" : isLine ? RED : "#00000000";
	const name = isArrow
		? "Mũi tên đỏ"
		: isUnderline ? "Gạch chân"
			: tool === "highlight-rectangle" ? "Tô sáng"
				: tool === "redact-rectangle" ? "Che nội dung"
					: definitionId === "ellipse" ? "Hình tròn đỏ" : "Hình chữ nhật đỏ";
	const element = buildGraphicElement({
		definitionId,
		name,
		startTime,
		params: {
			fill,
			stroke: RED,
			strokeWidth: isLine || tool === "highlight-rectangle" || tool === "redact-rectangle" ? 0 : strokeWidth,
			"transform.positionX": centerX,
			"transform.positionY": centerY,
			"transform.scaleX": scaleX,
			"transform.scaleY": scaleY,
			"transform.rotate": isLine && dragVector
				? Math.atan2(dragVector.y, dragVector.x) * 180 / Math.PI
				: 0,
		},
	});
	return blinking ? { ...element, animations: buildBlinkAnimations() } : element;
}

export function buildZoomRegionKeyframes({
	bounds,
	canvasSize,
	baseTransform,
	localStartTime,
	availableDuration,
}: {
	bounds: QuickBounds;
	canvasSize: { width: number; height: number };
	baseTransform: Transform;
	localStartTime: MediaTime;
	availableDuration: MediaTime;
}): QuickZoomKeyframe[] {
	const durationSec = Math.min(3, mediaTimeToSeconds({ time: availableDuration }));
	if (durationSec < 0.4 || bounds.width < 4 || bounds.height < 4) return [];
	const factor = Math.min(
		4,
		Math.max(1, Math.min(canvasSize.width / bounds.width, canvasSize.height / bounds.height)),
	);
	const targetOffsetX = bounds.x + bounds.width / 2 - canvasSize.width / 2;
	const targetOffsetY = bounds.y + bounds.height / 2 - canvasSize.height / 2;
	const zoom = {
		scaleX: baseTransform.scaleX * factor,
		scaleY: baseTransform.scaleY * factor,
		positionX: factor * (baseTransform.position.x - targetOffsetX),
		positionY: factor * (baseTransform.position.y - targetOffsetY),
	};
	const transitionSec = Math.min(0.6, durationSec * 0.25);
	const smoothstep = (value: number) => value * value * (3 - 2 * value);
	const phases = [
		{ seconds: 0, progress: 0 },
		{ seconds: transitionSec / 3, progress: smoothstep(1 / 3) },
		{ seconds: transitionSec * 2 / 3, progress: smoothstep(2 / 3) },
		{ seconds: transitionSec, progress: 1 },
		{ seconds: durationSec - transitionSec, progress: 1 },
		{ seconds: durationSec - transitionSec * 2 / 3, progress: smoothstep(2 / 3) },
		{ seconds: durationSec - transitionSec / 3, progress: smoothstep(1 / 3) },
		{ seconds: durationSec, progress: 0 },
	];
	const baseValues = [
		baseTransform.scaleX,
		baseTransform.scaleY,
		baseTransform.position.x,
		baseTransform.position.y,
	];
	const zoomValues = [zoom.scaleX, zoom.scaleY, zoom.positionX, zoom.positionY];
	const paths = ["transform.scaleX", "transform.scaleY", "transform.positionX", "transform.positionY"] as const;
	return paths.flatMap((propertyPath, valueIndex) => phases.map(({ seconds, progress }) => ({
		propertyPath,
		time: addMediaTime({ a: localStartTime, b: mediaTimeFromSeconds({ seconds }) }),
		value: baseValues[valueIndex]! + (zoomValues[valueIndex]! - baseValues[valueIndex]!) * progress,
		interpolation: "linear" as const,
	})));
}
