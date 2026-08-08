/** Barrel — public API giữ nguyên; logic tách freeformTransforms/Segments/Bounds/PathBuilders. */
export type { FreeformPathPoint } from "./pathPointOps";
export {
	parseFreeformPath,
	serializeFreeformPath,
	removeFreeformPathPoints,
	getFreeformPathClosedStateAfterPointRemoval,
} from "./pathPointOps";

export type { CanvasPoint } from "./freeformTransforms";
export {
	getFreeformCenterCanvasPoint,
	freeformLocalPointToCanvas,
	freeformCanvasPointToLocal,
	getFreeformCanvasGeometry,
} from "./freeformTransforms";

export type { FreeformCanvasSegment } from "./freeformSegments";
export {
	getFreeformSegmentCount,
	getFreeformCanvasSegments,
	findClosestPointOnFreeformSegment,
	insertPointIntoFreeformSegment,
} from "./freeformSegments";

export {
	getFreeformLocalBounds,
	recenterFreeformPath,
} from "./freeformBounds";

export {
	buildFreeformPath2D,
	buildFreeformSvgPath,
} from "./freeformPathBuilders";
