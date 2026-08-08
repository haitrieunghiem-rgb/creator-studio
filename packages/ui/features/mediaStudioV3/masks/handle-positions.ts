/** Barrel — public API giữ nguyên; logic tách line / box-handles / box-overlays. */
export {
	getLineMaskHandlePositions,
	getLineMaskLinePoints,
	getLineMaskOverlay,
} from "./handlePositionsLine";

export { getBoxMaskHandlePositions } from "./handlePositionsBoxHandles";

export {
	getBoxMaskOverlays,
	getBoxMaskRectOverlay,
	getBoxMaskShapeOverlay,
} from "./handlePositionsBoxOverlays";
