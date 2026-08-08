import type { ElementBounds } from "@v3/preview/element-bounds";
import type { FreeformPathMask } from "@v3/masks/types";
import type { FreeformPathPoint } from "@v3/masks/freeform/pathPointOps";
import { generateUUID } from "@v3/utils/id";

export type SelectionMaskTool = "marquee-rectangle" | "marquee-ellipse" | "lasso-mask";
type Point = { x: number; y: number };
type CanvasPathPoint = { anchor: Point; inHandle: Point; outHandle: Point };

function canvasToElementLocal(point: Point, bounds: ElementBounds): Point {
	const dx = point.x - bounds.cx;
	const dy = point.y - bounds.cy;
	const radians = -bounds.rotation * Math.PI / 180;
	const rotatedX = dx * Math.cos(radians) - dy * Math.sin(radians);
	const rotatedY = dx * Math.sin(radians) + dy * Math.cos(radians);
	return {
		x: Math.abs(bounds.width) < 0.001 ? 0 : rotatedX / bounds.width,
		y: Math.abs(bounds.height) < 0.001 ? 0 : rotatedY / bounds.height,
	};
}

function toFreeformPoint(point: CanvasPathPoint, bounds: ElementBounds): FreeformPathPoint {
	const anchor = canvasToElementLocal(point.anchor, bounds);
	const inHandle = canvasToElementLocal(point.inHandle, bounds);
	const outHandle = canvasToElementLocal(point.outHandle, bounds);
	return {
		id: generateUUID(),
		x: anchor.x,
		y: anchor.y,
		inX: inHandle.x - anchor.x,
		inY: inHandle.y - anchor.y,
		outX: outHandle.x - anchor.x,
		outY: outHandle.y - anchor.y,
	};
}

function straightPoint(anchor: Point): CanvasPathPoint {
	return { anchor, inHandle: anchor, outHandle: anchor };
}

function buildRectanglePath(start: Point, end: Point): CanvasPathPoint[] {
	const left = Math.min(start.x, end.x);
	const right = Math.max(start.x, end.x);
	const top = Math.min(start.y, end.y);
	const bottom = Math.max(start.y, end.y);
	return [
		straightPoint({ x: left, y: top }),
		straightPoint({ x: right, y: top }),
		straightPoint({ x: right, y: bottom }),
		straightPoint({ x: left, y: bottom }),
	];
}

function buildEllipsePath(start: Point, end: Point): CanvasPathPoint[] {
	const cx = (start.x + end.x) / 2;
	const cy = (start.y + end.y) / 2;
	const rx = Math.abs(end.x - start.x) / 2;
	const ry = Math.abs(end.y - start.y) / 2;
	const kx = rx * 0.5522847498;
	const ky = ry * 0.5522847498;
	return [
		{ anchor: { x: cx, y: cy - ry }, inHandle: { x: cx - kx, y: cy - ry }, outHandle: { x: cx + kx, y: cy - ry } },
		{ anchor: { x: cx + rx, y: cy }, inHandle: { x: cx + rx, y: cy - ky }, outHandle: { x: cx + rx, y: cy + ky } },
		{ anchor: { x: cx, y: cy + ry }, inHandle: { x: cx + kx, y: cy + ry }, outHandle: { x: cx - kx, y: cy + ry } },
		{ anchor: { x: cx - rx, y: cy }, inHandle: { x: cx - rx, y: cy + ky }, outHandle: { x: cx - rx, y: cy - ky } },
	];
}

export function buildSelectionMask({
	tool,
	points,
	elementBounds,
}: {
	tool: SelectionMaskTool;
	points: Point[];
	elementBounds: ElementBounds;
}): FreeformPathMask | null {
	if (points.length < 2) return null;
	let canvasPath: CanvasPathPoint[];
	if (tool === "lasso-mask") {
		if (points.length < 3) return null;
		canvasPath = points.map(straightPoint);
	} else {
		const start = points[0];
		const end = points.at(-1);
		if (!start || !end || Math.hypot(end.x - start.x, end.y - start.y) < 4) return null;
		canvasPath = tool === "marquee-ellipse"
			? buildEllipsePath(start, end)
			: buildRectanglePath(start, end);
	}
	return {
		id: generateUUID(),
		type: "freeform",
		params: {
			feather: 0,
			inverted: false,
			strokeColor: "#ffffff",
			strokeWidth: 0,
			strokeAlign: "center",
			path: canvasPath.map((point) => toFreeformPoint(point, elementBounds)),
			closed: true,
			centerX: 0,
			centerY: 0,
			rotation: 0,
			scale: 1,
		},
	};
}
