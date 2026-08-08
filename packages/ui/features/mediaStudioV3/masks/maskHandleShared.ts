import type { SelectedMaskPointSelection } from "@v3/selection/editor-selection";
import type { Mask, MaskHandleId } from "@v3/masks/types";
import type { MaskableElement } from "@v3/timeline";
import type { ElementBounds } from "@v3/preview/element-bounds";

export const SEGMENT_CLICK_DRAG_THRESHOLD_PX = 4;

export interface DragState {
	trackId: string;
	elementId: string;
	handleId: MaskHandleId;
	startCanvasX: number;
	startCanvasY: number;
	startParams: Mask["params"];
}

export interface PendingSegmentInsertState {
	trackId: string;
	elementId: string;
	maskId: string;
	segmentIndex: number;
	startClientX: number;
	startClientY: number;
	startCanvasX: number;
	startCanvasY: number;
	startParams: Mask["params"];
	bounds: ElementBounds;
}

export function isMaskSelectionForElement({
	trackId,
	elementId,
	maskId,
	selection,
}: {
	trackId: string;
	elementId: string;
	maskId: string;
	selection: SelectedMaskPointSelection | null;
}): boolean {
	if (!selection) {
		return false;
	}
	return (
		selection.trackId === trackId &&
		selection.elementId === elementId &&
		selection.maskId === maskId
	);
}

export function replaceElementMask({
	masks,
	updatedMask,
}: {
	masks: MaskableElement["masks"];
	updatedMask: Mask;
}): Mask[] {
	return (masks ?? []).map((mask) =>
		mask.id === updatedMask.id ? updatedMask : mask,
	);
}

export function withUpdatedMaskParams<TMask extends Mask>({
	mask,
	params,
}: {
	mask: TMask;
	params: TMask["params"];
}): TMask {
	return {
		...mask,
		params,
	};
}
