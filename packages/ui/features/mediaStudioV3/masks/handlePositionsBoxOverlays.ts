import type { ElementBounds } from "@v3/preview/element-bounds";
import type {
	MaskHandleId,
	MaskOverlay,
	MaskRectOverlay,
	MaskShapeOverlay,
	RectangleMaskParams,
} from "@v3/masks/types";

export function getBoxMaskRectOverlay({
	centerX,
	centerY,
	width,
	height,
	rotation,
	bounds,
	handleId = { kind: "position" },
	cursor = "move",
	dashed = false,
}: {
	centerX: number;
	centerY: number;
	width: number;
	height: number;
	rotation: number;
	bounds: ElementBounds;
	handleId?: MaskHandleId;
	cursor?: string;
	dashed?: boolean;
}): MaskRectOverlay {
	return {
		id: "bounding-box",
		type: "rect",
		center: {
			x: bounds.cx + centerX * bounds.width,
			y: bounds.cy + centerY * bounds.height,
		},
		width: width * bounds.width,
		height: height * bounds.height,
		rotation,
		handleId,
		cursor,
		dashed,
	};
}

export function getBoxMaskShapeOverlay({
	centerX,
	centerY,
	width,
	height,
	rotation,
	bounds,
	pathData,
	handleId = { kind: "position" },
	cursor = "move",
}: {
	centerX: number;
	centerY: number;
	width: number;
	height: number;
	rotation: number;
	bounds: ElementBounds;
	pathData: string;
	handleId?: MaskHandleId;
	cursor?: string;
}): MaskShapeOverlay {
	return {
		id: "shape-outline",
		type: "shape",
		center: {
			x: bounds.cx + centerX * bounds.width,
			y: bounds.cy + centerY * bounds.height,
		},
		width: width * bounds.width,
		height: height * bounds.height,
		rotation,
		pathData,
		handleId,
		cursor,
	};
}

export function getBoxMaskOverlays({
	params,
	bounds,
	pathData,
	showBoundingBox = true,
}: {
	params: Pick<
		RectangleMaskParams,
		"centerX" | "centerY" | "width" | "height" | "rotation"
	>;
	bounds: ElementBounds;
	pathData?: string;
	showBoundingBox?: boolean;
}): MaskOverlay[] {
	const overlays: MaskOverlay[] = [];
	if (showBoundingBox) {
		overlays.push(
			getBoxMaskRectOverlay({
				centerX: params.centerX,
				centerY: params.centerY,
				width: params.width,
				height: params.height,
				rotation: params.rotation,
				bounds,
				dashed: Boolean(pathData),
			}),
		);
	}

	if (pathData) {
		overlays.push(
			getBoxMaskShapeOverlay({
				centerX: params.centerX,
				centerY: params.centerY,
				width: params.width,
				height: params.height,
				rotation: params.rotation,
				bounds,
				pathData,
			}),
		);
	}

	return overlays;
}
