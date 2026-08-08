import { useCallback, useEffect, useRef, useState } from "react";
import { usePreviewViewport } from "@v3/preview/components/preview-viewport";
import { useEditor } from "@v3/editor/use-editor";
import { useShiftKey } from "@v3/hooks/use-shift-key";
import type { SnapLine } from "@v3/preview/preview-snap";
import type { MaskHandleId } from "@v3/masks/types";
import { registerCanceller } from "@v3/editor/cancel-interaction";
import {
	type DragState,
	type PendingSegmentInsertState,
} from "./maskHandleShared";
import { useMaskHandleSelection } from "./useMaskHandleSelection";
import {
	beginSegmentInsert,
	commitSegmentInsertOnPointerUp,
	promoteSegmentInsertToDrag,
} from "./maskHandleSegmentEdit";
import {
	appendFreeformPathPointOnCanvas,
	beginHandleDrag,
	closeFreeformPathOnFirstPointClick,
	commitHandleDragOnPointerUp,
	updateDragPreview,
} from "./maskHandleDragHandle";

export function useMaskHandles({
	onSnapLinesChange,
}: {
	onSnapLinesChange?: (lines: SnapLine[]) => void;
}) {
	const editor = useEditor();
	const isShiftHeldRef = useShiftKey();
	const viewport = usePreviewViewport();
	const [activeHandleId, setActiveHandleId] = useState<MaskHandleId | null>(null);
	const dragStateRef = useRef<DragState | null>(null);
	const pendingSegmentInsertRef = useRef<PendingSegmentInsertState | null>(
		null,
	);
	const captureRef = useRef<{ element: Element; pointerId: number } | null>(
		null,
	);

	const {
		canvasSize,
		selectedWithMask,
		handlePositions,
		overlays,
		customMaskPointIds,
		isCreatingFreeformPathMask,
		updateFreeformPathMaskPointSelection,
	} = useMaskHandleSelection();

	const clearMaskHandleState = useCallback(() => {
		dragStateRef.current = null;
		pendingSegmentInsertRef.current = null;
		setActiveHandleId(null);
		onSnapLinesChange?.([]);
	}, [onSnapLinesChange]);

	const releaseCapturedPointer = useCallback(() => {
		const capture = captureRef.current;
		if (!capture) return;

		if (capture.element.hasPointerCapture(capture.pointerId)) {
			capture.element.releasePointerCapture(capture.pointerId);
		}

		captureRef.current = null;
	}, []);

	useEffect(() => {
		if (!activeHandleId) return;

		return registerCanceller({
			fn: () => {
				editor.timeline.discardPreview();
				clearMaskHandleState();
				releaseCapturedPointer();
			},
		});
	}, [
		activeHandleId,
		clearMaskHandleState,
		editor.timeline,
		releaseCapturedPointer,
	]);

	const segmentRefs = { pendingSegmentInsertRef, dragStateRef };
	const dragRefs = { dragStateRef };

	const handlePointerDown = useCallback(
		({
			event,
			handleId,
		}: {
			event: React.PointerEvent;
			handleId: MaskHandleId;
		}) => {
			if (!selectedWithMask) return;
			if (event.button !== 0) return;
			event.stopPropagation();

			if (isCreatingFreeformPathMask) {
				if (
					closeFreeformPathOnFirstPointClick({
						selectedWithMask,
						customMaskPointIds,
						handleId,
						editor,
					})
				) {
					return;
				}
				return;
			}

			if (
				beginSegmentInsert({
					event,
					handleId,
					selectedWithMask,
					refs: segmentRefs,
					setActiveHandleId,
					captureRef,
					viewport,
				})
			) {
				return;
			}

			beginHandleDrag({
				event,
				handleId,
				selectedWithMask,
				refs: dragRefs,
				setActiveHandleId,
				captureRef,
				viewport,
				updateFreeformPathMaskPointSelection,
				editor,
			});
		},
		[
			customMaskPointIds,
			editor,
			isCreatingFreeformPathMask,
			selectedWithMask,
			updateFreeformPathMaskPointSelection,
			viewport,
		],
	);

	const handleCanvasPointerDown = useCallback(
		({ event }: { event: React.PointerEvent }) => {
			if (!selectedWithMask || !isCreatingFreeformPathMask) {
				return;
			}
			if (event.button !== 0) {
				return;
			}
			if (selectedWithMask.mask.type !== "freeform") {
				return;
			}

			event.stopPropagation();
			appendFreeformPathPointOnCanvas({
				event,
				selectedWithMask,
				viewport,
				editor,
			});
		},
		[editor, isCreatingFreeformPathMask, selectedWithMask, viewport],
	);

	const handlePointerMove = useCallback(
		({ event }: { event: React.PointerEvent }) => {
			promoteSegmentInsertToDrag({
				event,
				refs: segmentRefs,
				setActiveHandleId,
			});

			if (!selectedWithMask) return;

			updateDragPreview({
				event,
				selectedWithMask,
				refs: dragRefs,
				canvasSize,
				viewport,
				isShiftHeld: () => isShiftHeldRef.current,
				onSnapLinesChange,
				editor,
			});
		},
		[
			canvasSize,
			editor,
			isShiftHeldRef,
			onSnapLinesChange,
			selectedWithMask,
			viewport,
		],
	);

	const handlePointerUp = useCallback(() => {
		if (
			commitSegmentInsertOnPointerUp({
				editor,
				refs: segmentRefs,
				clearMaskHandleState,
				releaseCapturedPointer,
			})
		) {
			return;
		}

		commitHandleDragOnPointerUp({
			editor,
			refs: dragRefs,
			clearMaskHandleState,
		});
		releaseCapturedPointer();
	}, [clearMaskHandleState, editor, releaseCapturedPointer]);

	return {
		selectedWithMask,
		handlePositions,
		overlays,
		isCreatingFreeformPathMask,
		handleCanvasPointerDown,
		activeHandleId,
		handlePointerDown,
		handlePointerMove,
		handlePointerUp,
	};
}
