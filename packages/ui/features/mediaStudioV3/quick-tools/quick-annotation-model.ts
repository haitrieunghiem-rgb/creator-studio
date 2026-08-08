import { cloneAnimations } from "@v3/animation";
import { buildDefaultEffectInstance, registerDefaultEffects } from "@v3/effects";
import { buildDefaultMaskInstance, registerDefaultMasks } from "@v3/masks";
import type { RectangleMask, RectangleMaskParams } from "@v3/masks/types";
import type { ElementBounds } from "@v3/preview/element-bounds";
import { buildTextElement } from "@v3/timeline/element-utils";
import type { CreateTextElement, CreateVideoElement, VideoElement } from "@v3/timeline";
import type { MediaTime } from "@v3/wasm";
import type { QuickBounds } from "./quick-tool-model";

export type QuickTextPreset = "text" | "callout" | "number";
export type RegionalEffectType = "blur" | "pixelate";

export function buildQuickTextElement({
	preset,
	startTime,
	markerNumber = 1,
}: {
	preset: QuickTextPreset;
	startTime: MediaTime;
	markerNumber?: number;
}): CreateTextElement {
	const isMarker = preset === "number";
	const isCallout = preset === "callout";
	return buildTextElement({
		startTime,
		raw: {
			name: isMarker ? `Số thứ tự ${markerNumber}` : isCallout ? "Callout" : "Chú thích",
			params: {
				content: isMarker ? String(markerNumber) : isCallout ? "Ghi chú nổi bật" : "Chú thích",
				fontSize: isMarker ? 54 : 48,
				fontWeight: "bold",
				textAlign: "center",
				textTransform: "none",
				color: isMarker ? "#111827" : "#ffffff",
				"background.enabled": isMarker || isCallout,
				"background.color": isMarker ? "#facc15" : isCallout ? "#111827dd" : "#00000000",
				"background.cornerRadius": isMarker ? 999 : isCallout ? 18 : 0,
				"background.paddingX": isMarker ? 18 : isCallout ? 20 : 0,
				"background.paddingY": isMarker ? 18 : isCallout ? 14 : 0,
			},
		},
	}) as CreateTextElement;
}

export function buildRegionMask({
	drawBounds,
	elementBounds,
}: {
	drawBounds: QuickBounds;
	elementBounds: ElementBounds;
}): RectangleMask {
	registerDefaultMasks();
	const mask = buildDefaultMaskInstance({
		maskType: "rectangle",
		elementSize: { width: Math.abs(elementBounds.width), height: Math.abs(elementBounds.height) },
	}) as RectangleMask;
	const params = mask.params as RectangleMaskParams;
	const dx = drawBounds.x + drawBounds.width / 2 - elementBounds.cx;
	const dy = drawBounds.y + drawBounds.height / 2 - elementBounds.cy;
	const radians = elementBounds.rotation * Math.PI / 180;
	const cos = Math.cos(radians);
	const sin = Math.sin(radians);
	const localX = dx * cos + dy * sin;
	const localY = -dx * sin + dy * cos;
	mask.params = {
		...params,
		centerX: localX / Math.abs(elementBounds.width),
		centerY: localY / Math.abs(elementBounds.height),
		width: drawBounds.width / Math.abs(elementBounds.width),
		height: drawBounds.height / Math.abs(elementBounds.height),
		rotation: -elementBounds.rotation,
		feather: 2,
		inverted: false,
	};
	return mask;
}

export function buildRegionalEffectOverlay({
	element,
	effectType,
	drawBounds,
	elementBounds,
}: {
	element: VideoElement;
	effectType: RegionalEffectType;
	drawBounds: QuickBounds;
	elementBounds: ElementBounds;
}): CreateVideoElement {
	registerDefaultEffects();
	const { id: _id, ...copy } = element;
	return {
		...copy,
		name: `${element.name} · ${effectType === "blur" ? "Làm mờ vùng" : "Pixelate vùng"}`,
		animations: cloneAnimations({
			animations: element.animations,
			shouldRegenerateKeyframeIds: true,
		}),
		effects: [...(element.effects ?? []), buildDefaultEffectInstance({ effectType })],
		masks: [buildRegionMask({ drawBounds, elementBounds })],
	};
}
