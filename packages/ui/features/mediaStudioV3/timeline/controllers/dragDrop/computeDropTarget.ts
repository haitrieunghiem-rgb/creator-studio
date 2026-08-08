import type { DragEvent } from "react";
import { computeDropTarget } from "@v3/timeline/components/drop-target";
import { BASE_TIMELINE_PIXELS_PER_SECOND } from "@v3/timeline/scale";
import type { DropTarget, ElementType } from "@v3/timeline";
import type { TimelineDragData } from "@v3/timeline/drag";
import { roundFrameTime } from "@v3/wasm";
import type { DragDropConfig, TimelineCoords } from "./types";
import {
	elementTypeFromDrag,
	getDurationForDrag,
	getTargetElementTypesForDrag,
} from "./helpers";

export function getMouseTimelineCoords({
	event,
	config,
}: {
	event: DragEvent;
	config: DragDropConfig;
}): TimelineCoords | null {
	const scrollContainer = config.getTracksScrollEl();
	const referenceRect =
		scrollContainer?.getBoundingClientRect() ??
		config.getContainerEl()?.getBoundingClientRect();
	if (!referenceRect) return null;

	const scrollLeft = scrollContainer?.scrollLeft ?? 0;
	const scrollTop = scrollContainer?.scrollTop ?? 0;
	const headerHeight =
		config.getHeaderEl()?.getBoundingClientRect().height ?? 0;

	return {
		mouseX: event.clientX - referenceRect.left + scrollLeft,
		mouseY: event.clientY - referenceRect.top + scrollTop - headerHeight,
	};
}

export function resolveDropTargetForDragOver({
	event,
	config,
	dragData,
}: {
	event: DragEvent;
	config: DragDropConfig;
	dragData: TimelineDragData;
}): { dropTarget: DropTarget; elementType: ElementType } | null {
	const coords = getMouseTimelineCoords({ event, config });
	if (!coords) return null;

	const hasFiles = event.dataTransfer.types.includes("Files");
	const isExternal = hasFiles && !dragData;

	const elementType = elementTypeFromDrag({ dragData });
	const duration = getDurationForDrag({
		dragData,
		mediaAssets: config.getMediaAssets(),
	});
	const targetElementTypes = getTargetElementTypesForDrag({ dragData });

	const sceneTracks = config.getSceneTracks();
	const target = computeDropTarget({
		elementType,
		mouseX: coords.mouseX,
		mouseY: coords.mouseY,
		tracks: sceneTracks,
		playheadTime: config.getCurrentPlayheadTime(),
		isExternalDrop: isExternal,
		elementDuration: duration,
		pixelsPerSecond: BASE_TIMELINE_PIXELS_PER_SECOND,
		zoomLevel: config.zoomLevel,
		targetElementTypes,
	});

	const fps = config.getActiveProjectFps();
	target.xPosition = fps
		? roundFrameTime({ time: target.xPosition, fps })
		: target.xPosition;

	return { dropTarget: target, elementType };
}
