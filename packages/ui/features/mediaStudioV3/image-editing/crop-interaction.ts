import type { ImageCrop } from "./crop";

export type CropHandleEdge = "left" | "right" | "top" | "bottom";

const MIN_VISIBLE_FRACTION = 0.02;

function clampCropEdge({
	value,
	minimum,
	maximum,
}: {
	value: number;
	minimum: number;
	maximum: number;
}): number {
	return Math.max(minimum, Math.min(maximum, value));
}

function rotateVector({
	x,
	y,
	degrees,
}: {
	x: number;
	y: number;
	degrees: number;
}): { x: number; y: number } {
	const radians = degrees * Math.PI / 180;
	const cos = Math.cos(radians);
	const sin = Math.sin(radians);
	return { x: x * cos - y * sin, y: x * sin + y * cos };
}

export function applyCropHandleDrag({
	crop,
	edge,
	delta,
	bounds,
	position,
}: {
	crop: ImageCrop;
	edge: CropHandleEdge;
	delta: { x: number; y: number };
	bounds: { width: number; height: number; rotation: number };
	position: { x: number; y: number };
}): { crop: ImageCrop; position: { x: number; y: number } } {
	const localDelta = rotateVector({ ...delta, degrees: -bounds.rotation });
	const visibleWidth = Math.max(MIN_VISIBLE_FRACTION, crop.right - crop.left);
	const visibleHeight = Math.max(MIN_VISIBLE_FRACTION, crop.bottom - crop.top);
	const fullWidth = Math.max(1, Math.abs(bounds.width) / visibleWidth);
	const fullHeight = Math.max(1, Math.abs(bounds.height) / visibleHeight);
	const next: ImageCrop = { ...crop };
	let localShiftX = 0;
	let localShiftY = 0;

	if (edge === "left" || edge === "right") {
		const visualLeft = edge === "left";
		const flipped = bounds.width < 0;
		const sourceKey = bounds.width < 0
			? visualLeft ? "right" : "left"
			: visualLeft ? "left" : "right";
		const deltaFraction = localDelta.x / fullWidth * (flipped ? -1 : 1);
		const previous = next[sourceKey];
		next[sourceKey] = sourceKey === "left"
			? clampCropEdge({ value: previous + deltaFraction, minimum: 0, maximum: next.right - MIN_VISIBLE_FRACTION })
			: clampCropEdge({ value: previous + deltaFraction, minimum: next.left + MIN_VISIBLE_FRACTION, maximum: 1 });
		const visualEdgeShift = (next[sourceKey] - previous) * fullWidth * (flipped ? -1 : 1);
		localShiftX = visualEdgeShift / 2;
	} else {
		const visualTop = edge === "top";
		const flipped = bounds.height < 0;
		const sourceKey = bounds.height < 0
			? visualTop ? "bottom" : "top"
			: visualTop ? "top" : "bottom";
		const deltaFraction = localDelta.y / fullHeight * (flipped ? -1 : 1);
		const previous = next[sourceKey];
		next[sourceKey] = sourceKey === "top"
			? clampCropEdge({ value: previous + deltaFraction, minimum: 0, maximum: next.bottom - MIN_VISIBLE_FRACTION })
			: clampCropEdge({ value: previous + deltaFraction, minimum: next.top + MIN_VISIBLE_FRACTION, maximum: 1 });
		const visualEdgeShift = (next[sourceKey] - previous) * fullHeight * (flipped ? -1 : 1);
		localShiftY = visualEdgeShift / 2;
	}

	const canvasShift = rotateVector({
		x: localShiftX,
		y: localShiftY,
		degrees: bounds.rotation,
	});
	return {
		crop: next,
		position: {
			x: position.x + canvasShift.x,
			y: position.y + canvasShift.y,
		},
	};
}
