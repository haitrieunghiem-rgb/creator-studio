import { FEATHER_HANDLE_SCALE } from "@v3/masks/feather";
import type { ElementBounds } from "@v3/preview/element-bounds";
import type {
	MaskFeatures,
	MaskHandleId,
	MaskHandlePosition,
} from "@v3/masks/types";
import {
	BOX_HANDLE_OFFSET_SCREEN_PX,
	CURSOR,
	rotatePoint,
} from "./handlePositionsShared";

export function getBoxMaskHandlePositions({
	centerX,
	centerY,
	width,
	height,
	rotation,
	feather,
	sizeMode,
	showScaleHandle = true,
	bounds,
	displayScale,
}: {
	centerX: number;
	centerY: number;
	width: number;
	height: number;
	rotation: number;
	feather: number;
	sizeMode: MaskFeatures["sizeMode"];
	showScaleHandle?: boolean;
	bounds: ElementBounds;
	displayScale: number;
}): MaskHandlePosition[] {
	const cx = bounds.cx + centerX * bounds.width;
	const cy = bounds.cy + centerY * bounds.height;
	const angleRad = (rotation * Math.PI) / 180;
	const halfWidth = (width * bounds.width) / 2;
	const halfHeight = (height * bounds.height) / 2;

	const handles: MaskHandlePosition[] = [];
	const handleOffsetCanvas = BOX_HANDLE_OFFSET_SCREEN_PX / displayScale;

	const rotHandle = rotatePoint({
		localX: 0,
		localY: -halfHeight - handleOffsetCanvas,
		cx,
		cy,
		angleRad,
	});
	handles.push({
		id: { kind: "rotation" },
		x: rotHandle.x,
		y: rotHandle.y,
		cursor: CURSOR.rotate,
		kind: "icon",
		icon: "rotate",
	});

	const featherHandle = rotatePoint({
		localX: 0,
		localY: halfHeight + handleOffsetCanvas + feather * FEATHER_HANDLE_SCALE,
		cx,
		cy,
		angleRad,
	});
	handles.push({
		id: { kind: "feather" },
		x: featherHandle.x,
		y: featherHandle.y,
		cursor: CURSOR.resizeVertical,
		kind: "icon",
		icon: "feather",
	});

	if (sizeMode === "width-height") {
		const corners: {
			localX: number;
			localY: number;
			corner: Extract<MaskHandleId, { kind: "corner" }>["corner"];
		}[] = [
			{
				localX: -halfWidth,
				localY: -halfHeight,
				corner: { x: "left", y: "top" },
			},
			{
				localX: halfWidth,
				localY: -halfHeight,
				corner: { x: "right", y: "top" },
			},
			{
				localX: halfWidth,
				localY: halfHeight,
				corner: { x: "right", y: "bottom" },
			},
			{
				localX: -halfWidth,
				localY: halfHeight,
				corner: { x: "left", y: "bottom" },
			},
		];
		for (const { localX, localY, corner } of corners) {
			const point = rotatePoint({ localX, localY, cx, cy, angleRad });
			handles.push({
				id: { kind: "corner", corner },
				x: point.x,
				y: point.y,
				cursor: CURSOR.resizeDiagonal,
				kind: "corner",
			});
		}
		const right = rotatePoint({
			localX: halfWidth,
			localY: 0,
			cx,
			cy,
			angleRad,
		});
		const left = rotatePoint({
			localX: -halfWidth,
			localY: 0,
			cx,
			cy,
			angleRad,
		});
		const bottom = rotatePoint({
			localX: 0,
			localY: halfHeight,
			cx,
			cy,
			angleRad,
		});
		handles.push({
			id: { kind: "edge", side: "left" },
			x: left.x,
			y: left.y,
			cursor: CURSOR.resizeHorizontal,
			kind: "edge",
			edgeAxis: "horizontal",
			rotation,
		});
		handles.push({
			id: { kind: "edge", side: "right" },
			x: right.x,
			y: right.y,
			cursor: CURSOR.resizeHorizontal,
			kind: "edge",
			edgeAxis: "horizontal",
			rotation,
		});
		handles.push({
			id: { kind: "edge", side: "bottom" },
			x: bottom.x,
			y: bottom.y,
			cursor: CURSOR.resizeVertical,
			kind: "edge",
			edgeAxis: "vertical",
			rotation,
		});
	} else if (sizeMode === "height-only") {
		const top = rotatePoint({
			localX: 0,
			localY: -halfHeight,
			cx,
			cy,
			angleRad,
		});
		const bottom = rotatePoint({
			localX: 0,
			localY: halfHeight,
			cx,
			cy,
			angleRad,
		});
		handles.push({
			id: { kind: "edge", side: "top" },
			x: top.x,
			y: top.y,
			cursor: CURSOR.resizeVertical,
			kind: "edge",
			edgeAxis: "vertical",
			rotation,
		});
		handles.push({
			id: { kind: "edge", side: "bottom" },
			x: bottom.x,
			y: bottom.y,
			cursor: CURSOR.resizeVertical,
			kind: "edge",
			edgeAxis: "vertical",
			rotation,
		});
	} else if (sizeMode === "width-only") {
		const left = rotatePoint({
			localX: -halfWidth,
			localY: 0,
			cx,
			cy,
			angleRad,
		});
		const right = rotatePoint({
			localX: halfWidth,
			localY: 0,
			cx,
			cy,
			angleRad,
		});
		handles.push({
			id: { kind: "edge", side: "left" },
			x: left.x,
			y: left.y,
			cursor: CURSOR.resizeHorizontal,
			kind: "edge",
			edgeAxis: "horizontal",
			rotation,
		});
		handles.push({
			id: { kind: "edge", side: "right" },
			x: right.x,
			y: right.y,
			cursor: CURSOR.resizeHorizontal,
			kind: "edge",
			edgeAxis: "horizontal",
			rotation,
		});
	} else if (sizeMode === "uniform" && showScaleHandle) {
		const point = rotatePoint({
			localX: halfWidth,
			localY: halfHeight,
			cx,
			cy,
			angleRad,
		});
		handles.push({
			id: { kind: "scale" },
			x: point.x,
			y: point.y,
			cursor: CURSOR.resizeDiagonal,
			kind: "corner",
		});
	}

	return handles;
}
