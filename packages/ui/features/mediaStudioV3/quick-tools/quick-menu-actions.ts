import { executeAiCommand } from "@v3/ai";
import {
	DuplicateElementsCommand,
	InsertElementCommand,
	UpdateElementsCommand,
} from "@v3/commands";
import type { EditorCore } from "@v3/core";
import { buildTransformFromParams } from "@v3/rendering";
import type { TimelineElement } from "@v3/timeline";
import { mediaTimeFromSeconds, ZERO_MEDIA_TIME } from "@v3/wasm";
import { buildQuickTextElement, type QuickTextPreset } from "./quick-annotation-model";
import { buildPanKeyframes } from "./quick-motion-model";
import {
	getQuickGraphicReferenceStrokeWidth,
	getQuickGraphicStrokeWidth,
} from "./quick-tool-model";

type ActionResult = { ok: true } | { ok: false; reason: string };

export const QUICK_GRAPHIC_STROKE_PRESETS = [4, 6, 10, 16] as const;
export type QuickGraphicStrokePixels = typeof QUICK_GRAPHIC_STROKE_PRESETS[number];

function getSingleStrokedGraphic({ editor }: { editor: EditorCore }) {
	const entries = editor.timeline.getElementsWithTracks({ elements: editor.selection.getSelectedElements() });
	const entry = entries.length === 1 ? entries[0] : null;
	if (!entry || entry.element.type !== "graphic" || Number(entry.element.params.strokeWidth ?? 0) <= 0) {
		return null;
	}
	return entry;
}

export function getSelectedGraphicStrokeWidth({ editor }: { editor: EditorCore }): number | null {
	const entry = getSingleStrokedGraphic({ editor });
	const canvasSize = editor.project.getActiveOrNull()?.settings.canvasSize;
	if (!entry || !canvasSize) return null;
	const transform = buildTransformFromParams({ params: entry.element.params });
	return getQuickGraphicReferenceStrokeWidth({
		canvasSize,
		scaleX: transform.scaleX,
		scaleY: transform.scaleY,
		strokeWidth: Number(entry.element.params.strokeWidth),
	});
}

export function setSelectedGraphicStrokeWidth({
	editor,
	canvasPixels,
}: {
	editor: EditorCore;
	canvasPixels: QuickGraphicStrokePixels;
}): ActionResult {
	const entry = getSingleStrokedGraphic({ editor });
	if (!entry) return { ok: false, reason: "Hãy chọn đúng một hình có đường viền." };
	const canvasSize = editor.project.getActiveOrNull()?.settings.canvasSize;
	if (!canvasSize) return { ok: false, reason: "Chưa có project Studio đang mở." };
	const transform = buildTransformFromParams({ params: entry.element.params });
	const strokeWidth = getQuickGraphicStrokeWidth({
		canvasSize,
		scaleX: transform.scaleX,
		scaleY: transform.scaleY,
		canvasPixels,
	});
	editor.timeline.updateElements({
		updates: [{
			trackId: entry.track.id,
			elementId: entry.element.id,
			patch: { params: { ...entry.element.params, strokeWidth } },
		}],
	});
	return { ok: true };
}

export function insertQuickText({
	editor,
	preset,
}: {
	editor: EditorCore;
	preset: QuickTextPreset;
}): ActionResult {
	const scene = editor.scenes.getActiveSceneOrNull();
	if (!scene) return { ok: false, reason: "Chưa có scene Studio đang mở." };
	let markerNumber = 1;
	for (const track of scene.tracks.overlay) {
		for (const element of track.elements) {
			if (element.type === "text" && element.name.startsWith("Số thứ tự ")) markerNumber += 1;
		}
	}
	editor.command.execute({
		command: new InsertElementCommand({
			element: buildQuickTextElement({
				preset,
				startTime: editor.playback.getCurrentTime(),
				markerNumber,
			}),
			placement: { mode: "auto", trackType: "text" },
		}),
	});
	return { ok: true };
}

export function duplicateSelected({ editor }: { editor: EditorCore }): ActionResult {
	const selected = editor.selection.getSelectedElements();
	if (selected.length === 0) return { ok: false, reason: "Hãy chọn ít nhất một đối tượng trên timeline." };
	editor.command.execute({ command: new DuplicateElementsCommand({ elements: selected }) });
	return { ok: true };
}

export function setSelectedAnnotationDuration({
	editor,
	seconds,
}: {
	editor: EditorCore;
	seconds: 2 | 5;
}): ActionResult {
	const entries = editor.timeline.getElementsWithTracks({ elements: editor.selection.getSelectedElements() })
		.filter(({ element }) => element.type !== "video" && element.type !== "audio");
	if (entries.length === 0) {
		return { ok: false, reason: "Hãy chọn chữ, graphic, sticker, ảnh hoặc effect cần đổi thời lượng." };
	}
	editor.command.execute({
		command: new UpdateElementsCommand({
			updates: entries.map(({ track, element }) => ({
				trackId: track.id,
				elementId: element.id,
				patch: { duration: mediaTimeFromSeconds({ seconds }) },
			})),
		}),
	});
	return { ok: true };
}

function getSingleVisual({ editor }: { editor: EditorCore }) {
	const entries = editor.timeline.getElementsWithTracks({ elements: editor.selection.getSelectedElements() });
	const entry = entries.length === 1 ? entries[0] : null;
	if (!entry || entry.element.type === "audio" || entry.element.type === "effect") return null;
	return entry as typeof entry & { element: Exclude<TimelineElement, { type: "audio" | "effect" }> };
}

export function applyKenBurns({ editor }: { editor: EditorCore }): ActionResult {
	const entry = getSingleVisual({ editor });
	if (!entry) return { ok: false, reason: "Ken Burns cần đúng một đối tượng hình đang được chọn." };
	const result = executeAiCommand({
		name: "studio.kenBurnsZoom",
		args: {
			element: { trackId: entry.track.id, elementId: entry.element.id },
			scaleFrom: 1,
			scaleTo: 1.12,
			startTime: ZERO_MEDIA_TIME,
			endTime: entry.element.duration,
		},
	});
	return result.ok ? { ok: true } : { ok: false, reason: result.error || "Không tạo được Ken Burns." };
}

export function applyAutoPan({
	editor,
	direction,
}: {
	editor: EditorCore;
	direction: "left-to-right" | "right-to-left";
}): ActionResult {
	const entry = getSingleVisual({ editor });
	if (!entry) return { ok: false, reason: "Pan tự động cần đúng một đối tượng hình đang được chọn." };
	if (Object.keys(entry.element.animations ?? {}).some((path) => path.startsWith("transform."))) {
		return { ok: false, reason: "Đối tượng đã có animation transform; hãy sửa keyframe hiện có hoặc bỏ animation trước." };
	}
	const canvasSize = editor.project.getActiveOrNull()?.settings.canvasSize;
	if (!canvasSize) return { ok: false, reason: "Chưa có project Studio đang mở." };
	const keyframes = buildPanKeyframes({
		baseTransform: buildTransformFromParams({ params: entry.element.params }),
		direction,
		canvasSize,
		duration: entry.element.duration,
	});
	if (keyframes.length === 0) return { ok: false, reason: "Đối tượng quá ngắn để tạo pan." };
	editor.timeline.upsertKeyframes({
		keyframes: keyframes.map((keyframe) => ({
			...keyframe,
			trackId: entry.track.id,
			elementId: entry.element.id,
		})),
	});
	return { ok: true };
}
