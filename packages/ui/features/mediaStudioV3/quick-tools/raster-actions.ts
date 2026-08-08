import { InsertElementCommand } from "@v3/commands";
import type { EditorCore } from "@v3/core";
import { DEFAULT_GRAPHIC_SOURCE_SIZE } from "@v3/graphics";
import { buildPaintStroke, parsePaintStrokes, serializePaintStrokes, type PaintMode } from "@v3/image-editing/paint";
import { buildSelectionMask, type SelectionMaskTool } from "@v3/image-editing/selection-mask";
import { isElementLocked } from "@v3/image-editing/layer-metadata";
import { getVisibleElementsWithBounds } from "@v3/preview/element-bounds";
import { getMediaBaseFitScale } from "@v3/rendering";
import { buildGraphicElement, isMaskableElement } from "@v3/timeline/element-utils";
import type { QuickPoint } from "./quick-tool-model";

type ActionResult = { ok: true; elementType?: "image" | "video" | "graphic" } | { ok: false; reason: string };

function selectedEntry(editor: EditorCore) {
	const selected = editor.selection.getSelectedElements();
	return selected.length === 1
		? editor.timeline.getElementsWithTracks({ elements: selected })[0] ?? null
		: null;
}

export function applyPaintStroke({
	editor,
	mode,
	points,
	canvasSize,
	color,
	size,
}: {
	editor: EditorCore;
	mode: PaintMode;
	points: QuickPoint[];
	canvasSize: { width: number; height: number };
	color: string;
	size: number;
}): ActionResult {
	if (points.length === 0) return { ok: false, reason: "Nét vẽ quá ngắn." };
	const stroke = buildPaintStroke({ mode, points, canvasSize, color, size });
	const entry = selectedEntry(editor);
	if (entry?.element.type === "graphic" && entry.element.definitionId === "paint-layer") {
		if (isElementLocked(entry.element)) return { ok: false, reason: "Paint layer đang bị khóa." };
		const strokes = parsePaintStrokes(entry.element.params["paint.strokes"]);
		editor.timeline.updateElements({ updates: [{
			trackId: entry.track.id,
			elementId: entry.element.id,
			patch: { params: { ...entry.element.params, "paint.strokes": serializePaintStrokes([...strokes, stroke]) } },
		}] });
		return { ok: true, elementType: "graphic" };
	}
	if (mode === "erase") return { ok: false, reason: "Hãy chọn một paint layer trước khi dùng tẩy." };
	const baseFitScale = getMediaBaseFitScale({
		fit: "contain",
		canvasWidth: canvasSize.width,
		canvasHeight: canvasSize.height,
		sourceWidth: DEFAULT_GRAPHIC_SOURCE_SIZE,
		sourceHeight: DEFAULT_GRAPHIC_SOURCE_SIZE,
	});
	const scale = Math.max(canvasSize.width, canvasSize.height) / (DEFAULT_GRAPHIC_SOURCE_SIZE * baseFitScale);
	const element = buildGraphicElement({
		definitionId: "paint-layer",
		name: "Paint layer",
		startTime: editor.playback.getCurrentTime(),
		params: {
			"paint.strokes": serializePaintStrokes([stroke]),
			"transform.scaleX": scale,
			"transform.scaleY": scale,
		},
	});
	editor.command.execute({ command: new InsertElementCommand({ element, placement: { mode: "auto", trackType: "graphic" } }) });
	return { ok: true, elementType: "graphic" };
}

export function applySelectionMask({
	editor,
	tool,
	points,
	canvasSize,
}: {
	editor: EditorCore;
	tool: SelectionMaskTool;
	points: QuickPoint[];
	canvasSize: { width: number; height: number };
}): ActionResult {
	const entry = selectedEntry(editor);
	if (!entry || !isMaskableElement(entry.element)) {
		return { ok: false, reason: "Vùng chọn cần đúng một ảnh, video hoặc graphic đang được chọn." };
	}
	if (isElementLocked(entry.element)) return { ok: false, reason: "Layer đang bị khóa." };
	const currentTime = editor.playback.getCurrentTime();
	if (currentTime < entry.element.startTime || currentTime >= entry.element.startTime + entry.element.duration) {
		return { ok: false, reason: "Playhead phải nằm trong layer cần tạo vùng chọn." };
	}
	const scene = editor.scenes.getActiveSceneOrNull();
	if (!scene) return { ok: false, reason: "Chưa có scene Studio đang mở." };
	const elementBounds = getVisibleElementsWithBounds({
		tracks: scene.tracks,
		currentTime,
		canvasSize,
		mediaAssets: editor.media.getAssets(),
	}).find((item) => item.trackId === entry.track.id && item.elementId === entry.element.id)?.bounds;
	if (!elementBounds) return { ok: false, reason: "Không đọc được vùng hiển thị của layer." };
	const mask = buildSelectionMask({ tool, points, elementBounds });
	if (!mask) return { ok: false, reason: "Vùng chọn quá nhỏ hoặc chưa đủ điểm." };
	editor.timeline.updateElements({ updates: [{
		trackId: entry.track.id,
		elementId: entry.element.id,
		patch: { masks: [mask] },
	}] });
	return { ok: true, elementType: entry.element.type };
}
