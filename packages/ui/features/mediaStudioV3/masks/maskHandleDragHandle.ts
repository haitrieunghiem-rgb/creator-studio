import type { MutableRefObject } from "react";
import { getMaskDefinition } from "@v3/masks";
import { appendPointToFreeformPathMask } from "@v3/masks/freeform/definition";
import {
	SNAP_THRESHOLD_SCREEN_PIXELS,
	type SnapLine,
} from "@v3/preview/preview-snap";
import type { MaskHandleId } from "@v3/masks/types";
import type { MaskableElement } from "@v3/timeline";
import type { TCanvasSize } from "@v3/project/types";
import type { EditorCore } from "@v3/core";
import {
	replaceElementMask,
	withUpdatedMaskParams,
	type DragState,
} from "./maskHandleShared";
import type { SelectedWithMask } from "./useMaskHandleSelection";

export interface DragHandleRefs {
	dragStateRef: MutableRefObject<DragState | null>;
}

export interface DragViewport {
	screenToCanvas: (args: {
		clientX: number;
		clientY: number;
	}) => { x: number; y: number } | null;
	screenPixelsToLogicalThreshold: (args: {
		screenPixels: number;
	}) => { x: number; y: number };
}

export function beginHandleDrag({
	event,
	handleId,
	selectedWithMask,
	refs,
	setActiveHandleId,
	captureRef,
	viewport,
	updateFreeformPathMaskPointSelection,
	editor,
}: {
	event: React.PointerEvent;
	handleId: MaskHandleId;
	selectedWithMask: SelectedWithMask;
	refs: DragHandleRefs;
	setActiveHandleId: (id: MaskHandleId | null) => void;
	captureRef: MutableRefObject<{ element: Element; pointerId: number } | null>;
	viewport: DragViewport;
	updateFreeformPathMaskPointSelection: (args: {
		pointId: string;
		toggleSelection: boolean;
	}) => void;
	editor: EditorCore;
}): void {
	const anchorHandle =
		selectedWithMask.mask.type === "freeform" && handleId.kind === "anchor"
			? handleId
			: null;

	if (anchorHandle) {
		updateFreeformPathMaskPointSelection({
			pointId: anchorHandle.pointId,
			toggleSelection: event.shiftKey,
		});
		if (event.shiftKey) {
			return;
		}
	} else if (selectedWithMask.mask.type === "freeform") {
		editor.selection.clearMaskPointSelection();
	}

	const pos = viewport.screenToCanvas({
		clientX: event.clientX,
		clientY: event.clientY,
	});
	if (!pos) return;

	refs.dragStateRef.current = {
		trackId: selectedWithMask.trackId,
		elementId: selectedWithMask.elementId,
		handleId,
		startCanvasX: pos.x,
		startCanvasY: pos.y,
		startParams: { ...selectedWithMask.mask.params },
	};
	setActiveHandleId(handleId);
	const captureTarget = event.currentTarget;
	captureTarget.setPointerCapture(event.pointerId);
	captureRef.current = {
		element: captureTarget,
		pointerId: event.pointerId,
	};
}

export function appendFreeformPathPointOnCanvas({
	event,
	selectedWithMask,
	viewport,
	editor,
}: {
	event: React.PointerEvent;
	selectedWithMask: SelectedWithMask;
	viewport: DragViewport;
	editor: EditorCore;
}): void {
	if (selectedWithMask.mask.type !== "freeform") {
		return;
	}

	const pos = viewport.screenToCanvas({
		clientX: event.clientX,
		clientY: event.clientY,
	});
	if (!pos) {
		return;
	}

	const nextParams = appendPointToFreeformPathMask({
		params: selectedWithMask.mask.params,
		canvasPoint: pos,
		bounds: selectedWithMask.bounds,
	});
	const updatedMask = withUpdatedMaskParams({
		mask: selectedWithMask.mask,
		params: nextParams,
	});

	editor.timeline.updateElements({
		updates: [
			{
				trackId: selectedWithMask.trackId,
				elementId: selectedWithMask.elementId,
				patch: {
					masks: replaceElementMask({
						masks: selectedWithMask.element.masks,
						updatedMask,
					}),
				} as Partial<MaskableElement>,
			},
		],
	});
}

export function updateDragPreview({
	event,
	selectedWithMask,
	refs,
	canvasSize,
	viewport,
	isShiftHeld,
	onSnapLinesChange,
	editor,
}: {
	event: React.PointerEvent;
	selectedWithMask: SelectedWithMask;
	refs: DragHandleRefs;
	canvasSize: TCanvasSize;
	viewport: DragViewport;
	isShiftHeld: () => boolean;
	onSnapLinesChange?: (lines: SnapLine[]) => void;
	editor: EditorCore;
}): void {
	const drag = refs.dragStateRef.current;
	if (!drag) return;

	const pos = viewport.screenToCanvas({
		clientX: event.clientX,
		clientY: event.clientY,
	});
	if (!pos) return;

	const deltaX = pos.x - drag.startCanvasX;
	const deltaY = pos.y - drag.startCanvasY;
	const def = getMaskDefinition(selectedWithMask.mask.type);

	const rawParams = def.computeParamUpdate({
		handleId: drag.handleId,
		startParams: drag.startParams,
		deltaX,
		deltaY,
		startCanvasX: drag.startCanvasX,
		startCanvasY: drag.startCanvasY,
		bounds: selectedWithMask.bounds,
		canvasSize,
	});
	const proposedParams = { ...drag.startParams, ...rawParams };

	const snapThreshold = viewport.screenPixelsToLogicalThreshold({
		screenPixels: SNAP_THRESHOLD_SCREEN_PIXELS,
	});
	const { params: nextParams, activeLines } = isShiftHeld()
		? { params: proposedParams, activeLines: [] as SnapLine[] }
		: (def.interaction.snap?.({
				handleId: drag.handleId,
				startParams: drag.startParams,
				proposedParams,
				bounds: selectedWithMask.bounds,
				canvasSize,
				snapThreshold,
			}) ?? { params: proposedParams, activeLines: [] as SnapLine[] });

	onSnapLinesChange?.(activeLines);

	const updatedMask = withUpdatedMaskParams({
		mask: selectedWithMask.mask,
		params: nextParams as typeof selectedWithMask.mask.params,
	});
	editor.timeline.previewElements({
		updates: [
			{
				trackId: drag.trackId,
				elementId: drag.elementId,
				updates: {
					masks: replaceElementMask({
						masks: selectedWithMask.element.masks,
						updatedMask,
					}),
				} as Partial<MaskableElement>,
			},
		],
	});
}

export function commitHandleDragOnPointerUp({
	editor,
	refs,
	clearMaskHandleState,
}: {
	editor: EditorCore;
	refs: DragHandleRefs;
	clearMaskHandleState: () => void;
}): void {
	if (!refs.dragStateRef.current) {
		return;
	}
	editor.timeline.commitPreview();
	clearMaskHandleState();
}

export function closeFreeformPathOnFirstPointClick({
	selectedWithMask,
	customMaskPointIds,
	handleId,
	editor,
}: {
	selectedWithMask: SelectedWithMask;
	customMaskPointIds: string[];
	handleId: MaskHandleId;
	editor: EditorCore;
}): boolean {
	const firstPointId = customMaskPointIds[0];
	if (
		!firstPointId ||
		handleId.kind !== "anchor" ||
		handleId.pointId !== firstPointId ||
		customMaskPointIds.length < 3 ||
		selectedWithMask.mask.type !== "freeform"
	) {
		return false;
	}

	const updatedMask = withUpdatedMaskParams({
		mask: selectedWithMask.mask,
		params: {
			...selectedWithMask.mask.params,
			closed: true,
		},
	});
	editor.timeline.updateElements({
		updates: [
			{
				trackId: selectedWithMask.trackId,
				elementId: selectedWithMask.elementId,
				patch: {
					masks: replaceElementMask({
						masks: selectedWithMask.element.masks,
						updatedMask,
					}),
				} as Partial<MaskableElement>,
			},
		],
	});
	return true;
}
