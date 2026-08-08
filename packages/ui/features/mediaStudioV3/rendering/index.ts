import type { ParamValues } from "@v3/params";
import { MAIN_TRACK_NAME } from "@v3/timeline/placement/main-track";

export interface Transform {
	scaleX: number;
	scaleY: number;
	position: {
		x: number;
		y: number;
	};
	rotate: number;
}

/** Cách scale media vào canvas: contain (letterbox) hoặc cover (crop, khớp TikTok/Reels). */
export type MediaContentFit = "contain" | "cover";

export function readMediaFitFromParams({
	params,
}: {
	params: ParamValues;
}): MediaContentFit {
	return params["media.fit"] === "cover" ? "cover" : "contain";
}

/**
 * Đọc media.fit từ params; nếu thiếu (project Auto Edit cũ) thì video main track
 * trên canvas dọc 9:16 mặc định cover — khớp Remotion/ffmpeg export.
 */
export function resolveMediaFitForElement({
	params,
	elementType,
	trackName,
	canvasSize,
}: {
	params: ParamValues;
	elementType?: "video" | "image" | "sticker" | "graphic";
	trackName?: string;
	canvasSize?: { width: number; height: number };
}): MediaContentFit {
	const explicit = params["media.fit"];
	if (explicit === "cover" || explicit === "contain") {
		return explicit;
	}
	if (
		elementType === "video" &&
		trackName === MAIN_TRACK_NAME &&
		canvasSize &&
		canvasSize.height > canvasSize.width
	) {
		return "cover";
	}
	return "contain";
}

export function getMediaBaseFitScale({
	fit,
	canvasWidth,
	canvasHeight,
	sourceWidth,
	sourceHeight,
}: {
	fit: MediaContentFit;
	canvasWidth: number;
	canvasHeight: number;
	sourceWidth: number;
	sourceHeight: number;
}): number {
	if (
		canvasWidth <= 0 ||
		canvasHeight <= 0 ||
		sourceWidth <= 0 ||
		sourceHeight <= 0
	) {
		return 1;
	}

	const scaleX = canvasWidth / sourceWidth;
	const scaleY = canvasHeight / sourceHeight;
	return fit === "cover" ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);
}

export type BlendMode =
	| "normal"
	| "darken"
	| "multiply"
	| "color-burn"
	| "lighten"
	| "screen"
	| "plus-lighter"
	| "color-dodge"
	| "overlay"
	| "soft-light"
	| "hard-light"
	| "difference"
	| "exclusion"
	| "hue"
	| "saturation"
	| "color"
	| "luminosity";

export function buildTransformFromParams({
	params,
}: {
	params: ParamValues;
}): Transform {
	return {
		scaleX: readNumberParam({ params, key: "transform.scaleX", fallback: 1 }),
		scaleY: readNumberParam({ params, key: "transform.scaleY", fallback: 1 }),
		position: {
			x: readNumberParam({ params, key: "transform.positionX", fallback: 0 }),
			y: readNumberParam({ params, key: "transform.positionY", fallback: 0 }),
		},
		rotate: readNumberParam({ params, key: "transform.rotate", fallback: 0 }),
	};
}

export function readOpacityFromParams({
	params,
}: {
	params: ParamValues;
}): number {
	return readNumberParam({ params, key: "opacity", fallback: 1 });
}

export function readBlendModeFromParams({
	params,
}: {
	params: ParamValues;
}): BlendMode {
	const value = params.blendMode;
	return typeof value === "string" && isBlendMode(value) ? value : "normal";
}

function readNumberParam({
	params,
	key,
	fallback,
}: {
	params: ParamValues;
	key: string;
	fallback: number;
}): number {
	const value = params[key];
	return typeof value === "number" ? value : fallback;
}

function isBlendMode(value: string): value is BlendMode {
	return (
		value === "normal" ||
		value === "darken" ||
		value === "multiply" ||
		value === "color-burn" ||
		value === "lighten" ||
		value === "screen" ||
		value === "plus-lighter" ||
		value === "color-dodge" ||
		value === "overlay" ||
		value === "soft-light" ||
		value === "hard-light" ||
		value === "difference" ||
		value === "exclusion" ||
		value === "hue" ||
		value === "saturation" ||
		value === "color" ||
		value === "luminosity"
	);
}
