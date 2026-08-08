/** Barrel — public API giữ nguyên; logic tách shared / position / scale / rotation. */
export type { SnapLine, ScaleEdgePreference } from "./preview-snap-shared";
export {
	MIN_SCALE,
	SNAP_THRESHOLD_SCREEN_PIXELS,
} from "./preview-snap-shared";

export type { SnapResult } from "./preview-snap-position";
export { snapPosition } from "./preview-snap-position";

export type { ScaleSnapResult } from "./preview-snap-scale";
export { snapScale } from "./preview-snap-scale";

export type { AxisSnapResult } from "./preview-snap-scale-axes";
export { snapScaleAxes } from "./preview-snap-scale-axes";

export type { RotationSnapResult } from "./preview-snap-rotation";
export { snapRotation } from "./preview-snap-rotation";
