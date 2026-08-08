import { useEffect, useReducer, useState } from "react";
import { usePreviewViewport } from "@v3/preview/components/preview-viewport";
import type { OnSnapLinesChange } from "@v3/preview/hooks/use-preview-interaction";
import { useEditor } from "@v3/editor/use-editor";
import { useCommittedRef } from "@v3/hooks/use-committed-ref";
import { useShiftKey } from "@v3/hooks/use-shift-key";
import { registerCanceller } from "@v3/editor/cancel-interaction";
import {
	TransformHandleController,
	type TransformHandleDeps,
} from "@v3/preview/controllers/transform-handle-controller";
import { DEFAULT_CANVAS_SIZE } from "@v3/canvas/sizes";
import type { SceneTracks } from "@v3/timeline";
import { MAIN_TRACK_NAME } from "@v3/timeline/placement/main-track";

/**
 * Tracks rỗng (ref ổn định) khi chưa có active scene — phòng thủ để selector
 * KHÔNG gọi getActiveScene() (bản throw) trong lúc đổi project. Xem
 * project-manager.loadProject: fix gốc đảm bảo không còn cửa sổ scene=null,
 * đây là lưới an toàn cho mọi đường khác (BUG-045).
 */
const EMPTY_SCENE_TRACKS: SceneTracks = {
	main: {
		id: "empty-main",
		name: MAIN_TRACK_NAME,
		type: "video",
		elements: [],
		muted: false,
		hidden: false,
	},
	overlay: [],
	audio: [],
};

export function useTransformHandles({
	onSnapLinesChange,
}: {
	onSnapLinesChange?: OnSnapLinesChange;
}) {
	const viewport = usePreviewViewport();
	const editor = useEditor();
	const isShiftHeldRef = useShiftKey();
	const selectedElements = useEditor((e) => e.selection.getSelectedElements());
	const tracks = useEditor(
		(e) =>
			e.timeline.getPreviewTracks() ??
			e.scenes.getActiveSceneOrNull()?.tracks ??
			EMPTY_SCENE_TRACKS,
	);
	const currentTime = useEditor((e) => e.playback.getCurrentTime());
	const mediaAssets = useEditor((e) => e.media.getAssets());
	const canvasSize = useEditor(
		(e) =>
			e.project.getActiveOrNull()?.settings.canvasSize ?? DEFAULT_CANVAS_SIZE,
	);
	const deps: TransformHandleDeps = {
		viewport,
		input: {
			isShiftHeld: () => isShiftHeldRef.current,
		},
		scene: {
			getSelectedElements: () => selectedElements,
			getTracks: () => tracks,
			getCurrentTime: () => currentTime,
			getMediaAssets: () => mediaAssets,
			getCanvasSize: () => canvasSize,
		},
		timeline: {
			previewElements: (updates) =>
				editor.timeline.previewElements({ updates }),
			commitPreview: () => editor.timeline.commitPreview(),
			discardPreview: () => editor.timeline.discardPreview(),
		},
		preview: {
			onSnapLinesChange,
		},
	};
	const depsRef = useCommittedRef(deps);
	const [controller] = useState(
		() => new TransformHandleController({ depsRef }),
	);

	const [, rerender] = useReducer((n: number) => n + 1, 0);
	useEffect(() => controller.subscribe(rerender), [controller]);

	useEffect(() => {
		if (!controller.isActive) return;
		return registerCanceller({ fn: () => controller.cancel() });
	}, [controller, controller.isActive]);

	useEffect(() => () => controller.destroy(), [controller]);

	const selectedWithBounds = controller.selectedWithBounds;
	const hasVisualSelection = selectedWithBounds !== null;

	return {
		selectedWithBounds,
		hasVisualSelection,
		activeHandle: controller.activeHandle,
		handleCornerPointerDown: controller.onCornerPointerDown,
		handleEdgePointerDown: controller.onEdgePointerDown,
		handleRotationPointerDown: controller.onRotationPointerDown,
		handlePointerMove: controller.onPointerMove,
		handlePointerUp: controller.onPointerUp,
		handlePointerCancel: controller.onPointerCancel,
	};
}
