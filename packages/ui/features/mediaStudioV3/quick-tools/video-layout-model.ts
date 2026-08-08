import { buildDefaultMaskInstance, registerDefaultMasks } from "@v3/masks";
import type { RectangleMaskParams } from "@v3/masks/types";
import { getMediaBaseFitScale } from "@v3/rendering";
import { getSourceSpanAtClipTime } from "@v3/retime";
import type { VideoElement } from "@v3/timeline";
import {
	addMediaTime,
	minMediaTime,
	roundMediaTime,
	subMediaTime,
	type MediaTime,
} from "@v3/wasm";

export type VideoLayoutPreset =
	| "split-fill"
	| "split-fit"
	| "split-reverse"
	| "stack"
	| "pip-top-right"
	| "pip-bottom-right"
	| "grid-3"
	| "grid-4";

export interface VideoLayoutEntry {
	trackId: string;
	element: VideoElement;
}

interface Panel {
	x: number;
	y: number;
	width: number;
	height: number;
	fit: "fill" | "fit";
}

export type VideoLayoutPlan = {
	ok: true;
	moves: Array<{
		sourceTrackId: string;
		targetTrackId: string;
		elementId: string;
		newStartTime: MediaTime;
	}>;
	updates: Array<{
		trackId: string;
		elementId: string;
		patch: Partial<VideoElement>;
	}>;
} | { ok: false; reason: string };

function buildPanels({
	preset,
	canvasSize,
}: {
	preset: VideoLayoutPreset;
	canvasSize: { width: number; height: number };
}): Panel[] {
	const { width: w, height: h } = canvasSize;
	const halfW = w / 2;
	const halfH = h / 2;
	if (preset === "split-fit") return [
		{ x: -w / 4, y: 0, width: halfW, height: h, fit: "fit" },
		{ x: w / 4, y: 0, width: halfW, height: h, fit: "fit" },
	];
	if (preset === "stack") return [
		{ x: 0, y: -h / 4, width: w, height: halfH, fit: "fill" },
		{ x: 0, y: h / 4, width: w, height: halfH, fit: "fill" },
	];
	if (preset === "pip-top-right" || preset === "pip-bottom-right") {
		const pipWidth = w * 0.34;
		const pipHeight = pipWidth * 9 / 16;
		const margin = Math.min(w, h) * 0.035;
		return [
			{ x: 0, y: 0, width: w, height: h, fit: "fill" },
			{
				x: w / 2 - margin - pipWidth / 2,
				y: (preset === "pip-top-right" ? -1 : 1) * (h / 2 - margin - pipHeight / 2),
				width: pipWidth,
				height: pipHeight,
				fit: "fill",
			},
		];
	}
	if (preset === "grid-3") return [
		{ x: -w / 4, y: 0, width: halfW, height: h, fit: "fill" },
		{ x: w / 4, y: -h / 4, width: halfW, height: halfH, fit: "fill" },
		{ x: w / 4, y: h / 4, width: halfW, height: halfH, fit: "fill" },
	];
	if (preset === "grid-4") return [
		{ x: -w / 4, y: -h / 4, width: halfW, height: halfH, fit: "fill" },
		{ x: w / 4, y: -h / 4, width: halfW, height: halfH, fit: "fill" },
		{ x: -w / 4, y: h / 4, width: halfW, height: halfH, fit: "fill" },
		{ x: w / 4, y: h / 4, width: halfW, height: halfH, fit: "fill" },
	];
	const panels = [
		{ x: -w / 4, y: 0, width: halfW, height: h, fit: "fill" as const },
		{ x: w / 4, y: 0, width: halfW, height: h, fit: "fill" as const },
	];
	return preset === "split-reverse" ? panels.reverse() : panels;
}

function buildTrimPatch(element: VideoElement, duration: MediaTime): Pick<VideoElement, "duration" | "trimEnd"> {
	if (duration >= element.duration) return { duration, trimEnd: element.trimEnd };
	const removedClipTime = subMediaTime({ a: element.duration, b: duration });
	const removedSourceTime = element.retime
		? roundMediaTime({ time: getSourceSpanAtClipTime({ clipTime: removedClipTime, retime: element.retime }) })
		: removedClipTime;
	return { duration, trimEnd: addMediaTime({ a: element.trimEnd, b: removedSourceTime }) };
}

function buildPanelPatch({
	element,
	asset,
	canvasSize,
	panel,
	duration,
	gap,
	borderWidth,
}: {
	element: VideoElement;
	asset?: { width?: number; height?: number };
	canvasSize: { width: number; height: number };
	panel: Panel;
	duration: MediaTime;
	gap: number;
	borderWidth: number;
}): Partial<VideoElement> {
	const sourceWidth = asset?.width && asset.width > 0 ? asset.width : canvasSize.width;
	const sourceHeight = asset?.height && asset.height > 0 ? asset.height : canvasSize.height;
	const baseFitScale = getMediaBaseFitScale({
		fit: "contain",
		canvasWidth: canvasSize.width,
		canvasHeight: canvasSize.height,
		sourceWidth,
		sourceHeight,
	});
	const panelWidth = Math.max(4, panel.width - gap);
	const panelHeight = Math.max(4, panel.height - gap);
	const scaleCandidates = [
		panelWidth / (sourceWidth * baseFitScale),
		panelHeight / (sourceHeight * baseFitScale),
	];
	const scale = panel.fit === "fit" ? Math.min(...scaleCandidates) : Math.max(...scaleCandidates);
	const renderedWidth = sourceWidth * baseFitScale * scale;
	const renderedHeight = sourceHeight * baseFitScale * scale;
	registerDefaultMasks();
	const mask = buildDefaultMaskInstance({
		maskType: "rectangle",
		elementSize: { width: renderedWidth, height: renderedHeight },
	});
	const params = mask.params as RectangleMaskParams;
	mask.params = {
		...params,
		centerX: 0,
		centerY: 0,
		width: Math.min(1, panelWidth / renderedWidth),
		height: Math.min(1, panelHeight / renderedHeight),
		feather: 0,
		inverted: false,
		strokeColor: "#ffffff",
		strokeWidth: borderWidth,
	};
	return {
		...buildTrimPatch(element, duration),
		params: {
			...element.params,
			"media.fit": "contain",
			"transform.positionX": panel.x,
			"transform.positionY": panel.y,
			"transform.scaleX": scale,
			"transform.scaleY": scale,
			"transform.rotate": 0,
		},
		masks: [mask],
	};
}

export function buildVideoLayoutPlan({
	preset,
	entries,
	mediaAssets,
	canvasSize,
	targetTrackIds,
	gap = 0,
	borderWidth = 0,
}: {
	preset: VideoLayoutPreset;
	entries: VideoLayoutEntry[];
	mediaAssets: ReadonlyArray<{ id: string; width?: number; height?: number }>;
	canvasSize: { width: number; height: number };
	targetTrackIds: string[];
	gap?: number;
	borderWidth?: number;
}): VideoLayoutPlan {
	const panels = buildPanels({ preset, canvasSize });
	if (entries.length !== panels.length || targetTrackIds.length !== entries.length - 1) {
		return { ok: false, reason: `Bố cục này cần đúng ${panels.length} clip video.` };
	}
	if (entries.some(({ element }) => Object.keys(element.animations ?? {}).some((path) => path.startsWith("transform.")))) {
		return { ok: false, reason: "Clip đang có animation vị trí/kích thước. Hãy bỏ animation đó trước khi ghép khung." };
	}
	if (entries.some(({ element }) => (element.masks?.length ?? 0) > 0)) {
		return { ok: false, reason: "Clip đã có mask. Hãy bỏ mask đó trước khi áp bố cục mới." };
	}
	const duration = entries.slice(1).reduce(
		(value, entry) => minMediaTime({ a: value, b: entry.element.duration }),
		entries[0]!.element.duration,
	);
	const assetById = new Map(mediaAssets.map((asset) => [asset.id, asset]));
	return {
		ok: true,
		moves: entries.slice(1).map((entry, index) => ({
			sourceTrackId: entry.trackId,
			targetTrackId: targetTrackIds[index]!,
			elementId: entry.element.id,
			newStartTime: entries[0]!.element.startTime,
		})),
		updates: entries.map((entry, index) => ({
			trackId: index === 0 ? entry.trackId : targetTrackIds[index - 1]!,
			elementId: entry.element.id,
			patch: buildPanelPatch({
				element: entry.element,
				asset: assetById.get(entry.element.mediaId),
				canvasSize,
				panel: panels[index]!,
				duration,
				gap,
				borderWidth,
			}),
		})),
	};
}
