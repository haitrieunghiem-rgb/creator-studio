import type { MutableRefObject } from "react";
import type { MaskHandleId } from "@v3/masks/types";
import type { EditorCore } from "@v3/core";
import type { DragViewport } from "./maskHandleDragHandle";
import {
	SEGMENT_CLICK_DRAG_THRESHOLD_PX,
	type DragState,
	type PendingSegmentInsertState,
} from "./maskHandleShared";
import type { SelectedWithMask } from "./useMaskHandleSelection";

export interface SegmentEditRefs {
	pendingSegmentInsertRef: MutableRefObject<PendingSegmentInsertState | null>;
	dragStateRef: MutableRefObject<DragState | null>;
}

export function beginSegmentInsert({
	event,
	handleId,
	selectedWithMask,
	refs,
	setActiveHandleId,
	captureRef,
	viewport,
}: {
	event: React.PointerEvent;
	handleId: MaskHandleId;
	selectedWithMask: SelectedWithMask;
	refs: SegmentEditRefs;
	setActiveHandleId: (id: MaskHandleId | null) => void;
	captureRef: MutableRefObject<{ element: Element; pointerId: number } | null>;
	viewport: DragViewport;
}): boolean {
	if (selectedWithMask.mask.type !== "freeform" || handleId.kind !== "segment") {
		return false;
	}

	const pos = viewport.screenToCanvas({
		clientX: event.clientX,
		clientY: event.clientY,
	});
	if (!pos) return true;

	setActiveHandleId(handleId);
	refs.pendingSegmentInsertRef.current = {
		trackId: selectedWithMask.trackId,
		elementId: selectedWithMask.elementId,
		maskId: selectedWithMask.mask.id,
		segmentIndex: handleId.index,
		startClientX: event.clientX,
		startClientY: event.clientY,
		startCanvasX: pos.x,
		startCanvasY: pos.y,
		startParams: { ...selectedWithMask.mask.params },
		bounds: selectedWithMask.bounds,
	};
	const captureTarget = event.currentTarget;
	captureTarget.setPointerCapture(event.pointerId);
	captureRef.current = {
		element: captureTarget,
		pointerId: event.pointerId,
	};
	return true;
}

export function promoteSegmentInsertToDrag({
	event,
	refs,
	setActiveHandleId,
}: {
	event: React.PointerEvent;
	refs: SegmentEditRefs;
	setActiveHandleId: (id: MaskHandleId | null) => void;
}): void {
	const pendingSegmentInsert = refs.pendingSegmentInsertRef.current;
	if (!pendingSegmentInsert || refs.dragStateRef.current) {
		return;
	}

	const distance = Math.hypot(
		event.clientX - pendingSegmentInsert.startClientX,
		event.clientY - pendingSegmentInsert.startClientY,
	);
	if (distance < SEGMENT_CLICK_DRAG_THRESHOLD_PX) {
		return;
	}

	refs.dragStateRef.current = {
		trackId: pendingSegmentInsert.trackId,
		elementId: pendingSegmentInsert.elementId,
		handleId: { kind: "position" },
		startCanvasX: pendingSegmentInsert.startCanvasX,
		startCanvasY: pendingSegmentInsert.startCanvasY,
		startParams: pendingSegmentInsert.startParams,
	};
	refs.pendingSegmentInsertRef.current = null;
	setActiveHandleId({ kind: "position" });
}

export function commitSegmentInsertOnPointerUp({
	editor,
	refs,
	clearMaskHandleState,
	releaseCapturedPointer,
}: {
	editor: EditorCore;
	refs: SegmentEditRefs;
	clearMaskHandleState: () => void;
	releaseCapturedPointer: () => void;
}): boolean {
	const pendingSegmentInsert = refs.pendingSegmentInsertRef.current;
	if (!pendingSegmentInsert || refs.dragStateRef.current) {
		return false;
	}

	editor.timeline.insertFreeformPathMaskPoint({
		trackId: pendingSegmentInsert.trackId,
		elementId: pendingSegmentInsert.elementId,
		maskId: pendingSegmentInsert.maskId,
		segmentIndex: pendingSegmentInsert.segmentIndex,
		canvasPoint: {
			x: pendingSegmentInsert.startCanvasX,
			y: pendingSegmentInsert.startCanvasY,
		},
		bounds: pendingSegmentInsert.bounds,
	});
	clearMaskHandleState();
	releaseCapturedPointer();
	return true;
}
