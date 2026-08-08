import { InsertElementCommand } from "@v3/commands";
import type { EditorCore } from "@v3/core";
import { getVisibleElementsWithBounds } from "@v3/preview/element-bounds";
import { buildTransformFromParams } from "@v3/rendering";
import { resolveTransformAtTime } from "@v3/rendering/animation-values";
import type { TimelineElement, VisualElement } from "@v3/timeline";
import {
	maxMediaTime,
	subMediaTime,
	ZERO_MEDIA_TIME,
} from "@v3/wasm";
import { buildRegionalEffectOverlay, type RegionalEffectType } from "./quick-annotation-model";
import { buildMotionPathKeyframes } from "./quick-motion-model";
import type { QuickBounds, QuickPoint } from "./quick-tool-model";

type ActionResult = { ok: true } | { ok: false; reason: string };

function hasTransformAnimations(element: TimelineElement): boolean {
	return Object.keys(element.animations ?? {}).some((path) => path.startsWith("transform."));
}

function getSelectedEntry({ editor }: { editor: EditorCore }) {
	const selected = editor.selection.getSelectedElements();
	if (selected.length !== 1) return null;
	return editor.timeline.getElementsWithTracks({ elements: selected })[0] ?? null;
}

function isVisual(element: TimelineElement): element is VisualElement {
	return element.type !== "audio" && element.type !== "effect";
}

function isAtPlayhead({ editor, element }: { editor: EditorCore; element: TimelineElement }): boolean {
	const currentTime = editor.playback.getCurrentTime();
	return currentTime >= element.startTime && currentTime < element.startTime + element.duration;
}

export function applyRegionalEffect({
	editor,
	effectType,
	drawBounds,
	canvasSize,
}: {
	editor: EditorCore;
	effectType: RegionalEffectType;
	drawBounds: QuickBounds;
	canvasSize: { width: number; height: number };
}): ActionResult {
	const entry = getSelectedEntry({ editor });
	if (!entry || entry.element.type !== "video") {
		return { ok: false, reason: "Làm mờ vùng cần đúng một clip video đang được chọn." };
	}
	if (!isAtPlayhead({ editor, element: entry.element })) {
		return { ok: false, reason: "Playhead phải nằm trong clip video cần làm mờ." };
	}
	if (hasTransformAnimations(entry.element)) {
		return { ok: false, reason: "Clip đang có animation transform; hãy hoàn tất animation trước khi khoanh vùng." };
	}
	if ((entry.element.masks?.length ?? 0) > 0) {
		return { ok: false, reason: "Clip đã có mask. Hãy làm mờ vùng trước, rồi chỉnh mask của lớp vừa tạo." };
	}
	const scene = editor.scenes.getActiveSceneOrNull();
	if (!scene) return { ok: false, reason: "Chưa có scene Studio đang mở." };
	const visible = getVisibleElementsWithBounds({
		tracks: scene.tracks,
		currentTime: editor.playback.getCurrentTime(),
		canvasSize,
		mediaAssets: editor.media.getAssets(),
	}).find((item) => item.trackId === entry.track.id && item.elementId === entry.element.id);
	if (!visible) return { ok: false, reason: "Không đọc được vùng hiển thị của clip." };
	const overlay = buildRegionalEffectOverlay({
		element: entry.element,
		effectType,
		drawBounds,
		elementBounds: visible.bounds,
	});
	editor.command.execute({
		command: new InsertElementCommand({
			element: overlay,
			placement: { mode: "auto", trackType: "video" },
		}),
	});
	return { ok: true };
}

export function applyMotionPath({
	editor,
	start,
	end,
}: {
	editor: EditorCore;
	start: QuickPoint;
	end: QuickPoint;
}): ActionResult {
	const entry = getSelectedEntry({ editor });
	if (!entry || !isVisual(entry.element)) {
		return { ok: false, reason: "Đường chuyển động cần đúng một đối tượng hình đang được chọn." };
	}
	if (!isAtPlayhead({ editor, element: entry.element })) {
		return { ok: false, reason: "Playhead phải nằm trong đối tượng cần chuyển động." };
	}
	if (hasTransformAnimations(entry.element)) {
		return { ok: false, reason: "Đối tượng đã có animation transform; hãy sửa keyframe hiện có hoặc bỏ animation trước." };
	}
	const currentTime = editor.playback.getCurrentTime();
	const localStartTime = subMediaTime({ a: currentTime, b: entry.element.startTime });
	const availableDuration = maxMediaTime({
		a: ZERO_MEDIA_TIME,
		b: subMediaTime({ a: entry.element.duration, b: localStartTime }),
	});
	const baseTransform = resolveTransformAtTime({
		baseTransform: buildTransformFromParams({ params: entry.element.params }),
		animations: entry.element.animations,
		localTime: localStartTime,
	});
	const keyframes = buildMotionPathKeyframes({
		baseTransform,
		delta: { x: end.x - start.x, y: end.y - start.y },
		localStartTime,
		availableDuration,
	});
	if (keyframes.length === 0) {
		return { ok: false, reason: "Đường kéo quá ngắn hoặc phần timeline còn lại không đủ dài." };
	}
	editor.timeline.upsertKeyframes({
		keyframes: keyframes.map((keyframe) => ({
			...keyframe,
			trackId: entry.track.id,
			elementId: entry.element.id,
		})),
	});
	return { ok: true };
}
