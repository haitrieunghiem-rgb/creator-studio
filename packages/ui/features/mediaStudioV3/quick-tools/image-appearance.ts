import { getChannel, removeElementKeyframe, setChannel } from "@v3/animation";
import type {
	AnimationPath,
	ElementAnimations,
	ScalarAnimationChannel,
} from "@v3/animation/types";
import type { EditorCore } from "@v3/core";
import {
	buildTransformFromParams,
	readOpacityFromParams,
	type Transform,
} from "@v3/rendering";
import type { ImageElement } from "@v3/timeline";
import {
	mediaTimeFromSeconds,
	mediaTimeToSeconds,
	type MediaTime,
} from "@v3/wasm";

export const IMAGE_APPEARANCE_PRESETS = [
	{ id: "none", label: "Không có" },
	{ id: "fade", label: "Mờ dần" },
	{ id: "pop", label: "Bật nảy" },
	{ id: "zoom", label: "Thu phóng" },
	{ id: "slide-left", label: "Trượt từ trái" },
	{ id: "slide-right", label: "Trượt từ phải" },
	{ id: "rise", label: "Trượt từ dưới" },
] as const;

export type ImageAppearancePresetId = typeof IMAGE_APPEARANCE_PRESETS[number]["id"];

type BuildResult =
	| { ok: true; animations: ElementAnimations | undefined }
	| { ok: false; reason: string };
type ActionResult = { ok: true } | { ok: false; reason: string };

const KEY_PREFIX = "creator-image-appearance:v1:";
const MANAGED_PATHS = [
	"opacity",
	"transform.positionX",
	"transform.positionY",
	"transform.scaleX",
	"transform.scaleY",
] as const satisfies readonly AnimationPath[];

function ownedKey(id: string): boolean {
	return id.startsWith(KEY_PREFIX);
}

function cleanOwnedKeys(animations: ElementAnimations | undefined): ElementAnimations | undefined {
	let next = animations;
	for (const propertyPath of MANAGED_PATHS) {
		const ownedIds = getChannel({ animations: next, propertyPath })?.keys
			.filter((keyframe) => ownedKey(keyframe.id))
			.map((keyframe) => keyframe.id) ?? [];
		for (const keyframeId of ownedIds) {
			next = removeElementKeyframe({
				animations: next,
				propertyPath,
				keyframeId,
			});
		}
	}
	return next;
}

function hasCustomKeys(animations: ElementAnimations | undefined): boolean {
	return MANAGED_PATHS.some((propertyPath) => (
		getChannel({ animations, propertyPath })?.keys.some((keyframe) => !ownedKey(keyframe.id))
	));
}

function channel({
	preset,
	propertyPath,
	points,
}: {
	preset: Exclude<ImageAppearancePresetId, "none">;
	propertyPath: AnimationPath;
	points: Array<{ timeSec: number; value: number }>;
}): ScalarAnimationChannel {
	return {
		keys: points.map((point, index) => ({
			id: `${KEY_PREFIX}${preset}:${propertyPath}:${index}`,
			time: mediaTimeFromSeconds({ seconds: point.timeSec }),
			value: point.value,
			segmentToNext: "linear",
			tangentMode: "flat",
		})),
	};
}

function setPresetChannel({
	animations,
	preset,
	propertyPath,
	points,
}: {
	animations: ElementAnimations | undefined;
	preset: Exclude<ImageAppearancePresetId, "none">;
	propertyPath: AnimationPath;
	points: Array<{ timeSec: number; value: number }>;
}): ElementAnimations | undefined {
	return setChannel({
		animations,
		propertyPath,
		channel: channel({ preset, propertyPath, points }),
	});
}

export function buildImageAppearanceAnimations({
	animations,
	preset,
	baseTransform,
	baseOpacity,
	canvasSize,
	duration,
}: {
	animations: ElementAnimations | undefined;
	preset: ImageAppearancePresetId;
	baseTransform: Transform;
	baseOpacity: number;
	canvasSize: { width: number; height: number };
	duration: MediaTime;
}): BuildResult {
	let next = cleanOwnedKeys(animations);
	if (preset === "none") return { ok: true, animations: next };
	if (hasCustomKeys(next)) {
		return {
			ok: false,
			reason: "Ảnh đã có keyframe vị trí/scale/opacity tùy chỉnh.",
		};
	}

	const durationSec = Math.min(0.45, mediaTimeToSeconds({ time: duration }));
	if (durationSec < 0.08) {
		return { ok: false, reason: "Ảnh quá ngắn để thêm hiệu ứng xuất hiện." };
	}
	const end = durationSec;
	const settle = durationSec * 0.7;
	const fadeEnd = Math.min(durationSec * 0.45, 0.18);
	const add = (propertyPath: AnimationPath, points: Array<{ timeSec: number; value: number }>) => {
		next = setPresetChannel({ animations: next, preset, propertyPath, points });
	};

	add("opacity", [{ timeSec: 0, value: 0 }, { timeSec: fadeEnd, value: baseOpacity }]);
	if (preset === "pop") {
		add("transform.scaleX", [
			{ timeSec: 0, value: baseTransform.scaleX * 0.72 },
			{ timeSec: settle, value: baseTransform.scaleX * 1.08 },
			{ timeSec: end, value: baseTransform.scaleX },
		]);
		add("transform.scaleY", [
			{ timeSec: 0, value: baseTransform.scaleY * 0.72 },
			{ timeSec: settle, value: baseTransform.scaleY * 1.08 },
			{ timeSec: end, value: baseTransform.scaleY },
		]);
	} else if (preset === "zoom") {
		add("transform.scaleX", [
			{ timeSec: 0, value: baseTransform.scaleX * 1.16 },
			{ timeSec: end, value: baseTransform.scaleX },
		]);
		add("transform.scaleY", [
			{ timeSec: 0, value: baseTransform.scaleY * 1.16 },
			{ timeSec: end, value: baseTransform.scaleY },
		]);
	} else if (preset === "slide-left" || preset === "slide-right") {
		const direction = preset === "slide-left" ? -1 : 1;
		add("transform.positionX", [
			{ timeSec: 0, value: baseTransform.position.x + direction * canvasSize.width * 0.12 },
			{ timeSec: end, value: baseTransform.position.x },
		]);
	} else if (preset === "rise") {
		add("transform.positionY", [
			{ timeSec: 0, value: baseTransform.position.y + canvasSize.height * 0.12 },
			{ timeSec: end, value: baseTransform.position.y },
		]);
	}

	return { ok: true, animations: next };
}

export function getImageAppearancePreset({
	animations,
}: {
	animations: ElementAnimations | undefined;
}): ImageAppearancePresetId | null {
	if (hasCustomKeys(animations)) return null;
	const presets = new Set<string>();
	for (const propertyPath of MANAGED_PATHS) {
		for (const keyframe of getChannel({ animations, propertyPath })?.keys ?? []) {
			if (ownedKey(keyframe.id)) presets.add(keyframe.id.slice(KEY_PREFIX.length).split(":", 1)[0]);
		}
	}
	if (presets.size === 0) return "none";
	if (presets.size !== 1) return null;
	const [preset] = presets;
	return IMAGE_APPEARANCE_PRESETS.some((candidate) => candidate.id === preset)
		? preset as ImageAppearancePresetId
		: null;
}

function getSingleSelectedImage({ editor }: { editor: EditorCore }) {
	const entries = editor.timeline.getElementsWithTracks({
		elements: editor.selection.getSelectedElements(),
	});
	const entry = entries.length === 1 ? entries[0] : null;
	return entry?.element.type === "image"
		? entry as typeof entry & { element: ImageElement }
		: null;
}

export function getSelectedImageAppearancePreset({
	editor,
}: {
	editor: EditorCore;
}): ImageAppearancePresetId | null | undefined {
	const entry = getSingleSelectedImage({ editor });
	return entry ? getImageAppearancePreset({ animations: entry.element.animations }) : undefined;
}

export function applySelectedImageAppearance({
	editor,
	preset,
}: {
	editor: EditorCore;
	preset: ImageAppearancePresetId;
}): ActionResult {
	const entry = getSingleSelectedImage({ editor });
	if (!entry) return { ok: false, reason: "Hãy chọn đúng một ảnh trong Preview." };
	const canvasSize = editor.project.getActiveOrNull()?.settings.canvasSize;
	if (!canvasSize) return { ok: false, reason: "Chưa có project Studio đang mở." };

	const result = buildImageAppearanceAnimations({
		animations: entry.element.animations,
		preset,
		baseTransform: buildTransformFromParams({ params: entry.element.params }),
		baseOpacity: readOpacityFromParams({ params: entry.element.params }),
		canvasSize,
		duration: entry.element.duration,
	});
	if (!result.ok) return result;
	if (result.animations === entry.element.animations) return { ok: true };

	editor.timeline.updateElements({
		updates: [{
			trackId: entry.track.id,
			elementId: entry.element.id,
			patch: { animations: result.animations },
		}],
	});
	if (preset !== "none") {
		editor.playback.seek({ time: entry.element.startTime });
		editor.playback.play();
	}
	return { ok: true };
}
