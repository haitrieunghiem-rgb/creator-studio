import { FEATHER_HANDLE_SCALE } from "@v3/masks/feather";
import type { ElementBounds } from "@v3/preview/element-bounds";
import type {
	MaskHandleId,
	MaskHandlePosition,
	MaskLineOverlay,
} from "@v3/masks/types";
import {
	CURSOR,
	LINE_EXTENT_MULTIPLIER,
	LINE_HANDLE_OFFSET_SCREEN_PX,
} from "./handlePositionsShared";

/**
 * The renderer defines the split line as:
 *   - normal direction: (cos(rotation), sin(rotation))
 *   - line direction (parallel to cut): (-sin(rotation), cos(rotation))
 *   - reference point: (centerX * width, centerY * height) from element centre
 *
 * So rotation=0 → normal points right → line runs vertically.
 */
export function getLineMaskLinePoints({
	centerX,
	centerY,
	rotation,
	bounds,
}: {
	centerX: number;
	centerY: number;
	rotation: number;
	bounds: ElementBounds;
}): { start: { x: number; y: number }; end: { x: number; y: number } } {
	const angleRad = (rotation * Math.PI) / 180;
	const normalX = Math.cos(angleRad);
	const normalY = Math.sin(angleRad);
	const lineDirX = -normalY;
	const lineDirY = normalX;

	const cx = bounds.cx + centerX * bounds.width;
	const cy = bounds.cy + centerY * bounds.height;

	const extent = Math.max(bounds.width, bounds.height) * LINE_EXTENT_MULTIPLIER;

	return {
		start: {
			x: cx - lineDirX * extent,
			y: cy - lineDirY * extent,
		},
		end: {
			x: cx + lineDirX * extent,
			y: cy + lineDirY * extent,
		},
	};
}

export function getLineMaskOverlay({
	centerX,
	centerY,
	rotation,
	bounds,
	handleId = { kind: "position" },
	cursor = "move",
}: {
	centerX: number;
	centerY: number;
	rotation: number;
	bounds: ElementBounds;
	handleId?: MaskHandleId;
	cursor?: string;
}): MaskLineOverlay {
	const { start, end } = getLineMaskLinePoints({
		centerX,
		centerY,
		rotation,
		bounds,
	});

	return {
		id: "line",
		type: "line",
		start,
		end,
		handleId,
		cursor,
	};
}

export function getLineMaskHandlePositions({
	centerX,
	centerY,
	rotation,
	feather,
	bounds,
	displayScale,
}: {
	centerX: number;
	centerY: number;
	rotation: number;
	feather: number;
	bounds: ElementBounds;
	displayScale: number;
}): MaskHandlePosition[] {
	const angleRad = (rotation * Math.PI) / 180;
	const normalX = Math.cos(angleRad);
	const normalY = Math.sin(angleRad);

	const cx = bounds.cx + centerX * bounds.width;
	const cy = bounds.cy + centerY * bounds.height;

	const iconOffsetCanvas = LINE_HANDLE_OFFSET_SCREEN_PX / displayScale;
	const featherOffset = iconOffsetCanvas + feather * FEATHER_HANDLE_SCALE;

	return [
		{
			id: { kind: "rotation" },
			x: cx + normalX * iconOffsetCanvas,
			y: cy + normalY * iconOffsetCanvas,
			cursor: CURSOR.rotate,
			kind: "icon",
			icon: "rotate",
		},
		{
			id: { kind: "feather" },
			x: cx - normalX * featherOffset,
			y: cy - normalY * featherOffset,
			cursor: CURSOR.resizeHorizontal,
			kind: "icon",
			icon: "feather",
		},
	];
}
