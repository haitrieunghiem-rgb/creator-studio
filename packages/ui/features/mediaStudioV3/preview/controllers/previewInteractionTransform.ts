import { buildTransformFromParams } from "@v3/rendering";
import { isVisualElement } from "@v3/timeline/element-utils";
import type { TimelineElement, TimelineTrack, VisualElement } from "@v3/timeline";
import { isElementLocked } from "@v3/image-editing/layer-metadata";
import {
	SNAP_THRESHOLD_SCREEN_PIXELS,
	snapPosition,
	type SnapLine,
} from "@v3/preview/preview-snap";
import { buildDragSelection } from "./previewInteractionSelect";
import { releaseCapturedPointer as releasePointer } from "./previewInteractionPanZoom";
import {
	IDLE_GESTURE,
	type DragElementSnapshot,
	type DraggingGesture,
	type GestureSession,
	type PendingGesture,
	type Point,
	type PreviewInteractionDepsRef,
} from "./previewInteractionTypes";

function toDragElementSnapshots({
	elementsWithTracks,
}: {
	elementsWithTracks: Array<{ track: TimelineTrack; element: TimelineElement }>;
}): DragElementSnapshot[] {
	const isVisualTrackedElement = (value: {
		track: TimelineTrack;
		element: TimelineElement;
	}): value is { track: TimelineTrack; element: VisualElement } =>
		isVisualElement(value.element);

	return elementsWithTracks
		.filter(isVisualTrackedElement)
		.filter(({ element }) => !isElementLocked(element))
		.map(({ track, element }) => ({
			trackId: track.id,
			elementId: element.id,
			initialTransform: buildTransformFromParams({ params: element.params }),
			initialParams: element.params,
		}));
}

export function beginDragFromPending({
	pending,
	depsRef,
}: {
	pending: PendingGesture;
	depsRef: PreviewInteractionDepsRef;
}): GestureSession {
	const deps = depsRef.current;
	const dragTarget = pending.selectedHit ?? pending.topmostHit;
	if (!dragTarget) {
		releasePointer({ pointerState: pending });
		return IDLE_GESTURE;
	}

	const dragSelection = buildDragSelection({
		selectedElements: pending.selectedElements,
		dragTarget,
	});
	const draggableElements = toDragElementSnapshots({
		elementsWithTracks: deps.timeline.getElementsWithTracks({
			elements: dragSelection,
		}),
	});

	if (draggableElements.length === 0) {
		releasePointer({ pointerState: pending });
		return IDLE_GESTURE;
	}

	if (pending.selectedHit === null) {
		deps.selection.setSelected([
			{
				trackId: dragTarget.trackId,
				elementId: dragTarget.elementId,
			},
		]);
	}

	return {
		kind: "dragging",
		origin: pending.origin,
		pointerId: pending.pointerId,
		captureTarget: pending.captureTarget,
		bounds: {
			width: dragTarget.bounds.width,
			height: dragTarget.bounds.height,
			rotation: dragTarget.bounds.rotation,
		},
		elements: draggableElements,
	};
}

export function updateDragPreview({
	drag,
	currentPos,
	depsRef,
}: {
	drag: DraggingGesture;
	currentPos: Point;
	depsRef: PreviewInteractionDepsRef;
}): void {
	const deps = depsRef.current;
	const firstElement = drag.elements[0];
	if (!firstElement) return;

	const deltaX = currentPos.x - drag.origin.x;
	const deltaY = currentPos.y - drag.origin.y;

	const proposedPosition = {
		x: firstElement.initialTransform.position.x + deltaX,
		y: firstElement.initialTransform.position.y + deltaY,
	};

	const shouldSnap = !deps.input.isShiftHeld();
	const snapThreshold = deps.viewport.screenPixelsToLogicalThreshold({
		screenPixels: SNAP_THRESHOLD_SCREEN_PIXELS,
	});
	const { snappedPosition, activeLines } = shouldSnap
		? snapPosition({
				proposedPosition,
				canvasSize: deps.scene.getCanvasSize(),
				elementSize: drag.bounds,
				rotation: drag.bounds.rotation,
				snapThreshold,
			})
		: {
				snappedPosition: proposedPosition,
				activeLines: [] as SnapLine[],
			};

	deps.preview.onSnapLinesChange?.(activeLines);

	const deltaSnappedX =
		snappedPosition.x - firstElement.initialTransform.position.x;
	const deltaSnappedY =
		snappedPosition.y - firstElement.initialTransform.position.y;

	deps.timeline.previewElements(
		drag.elements.map(({ trackId, elementId, initialTransform, initialParams }) => ({
			trackId,
			elementId,
			updates: {
				params: {
					...initialParams,
					"transform.positionX": initialTransform.position.x + deltaSnappedX,
					"transform.positionY": initialTransform.position.y + deltaSnappedY,
				},
			},
		})),
	);
}
