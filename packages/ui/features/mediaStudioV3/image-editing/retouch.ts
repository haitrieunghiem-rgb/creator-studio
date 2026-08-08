import type { ElementBounds } from "@v3/preview/element-bounds";
import type { ImageCrop } from "./crop";

export type RetouchMode = "clone" | "heal";
type Point = { x: number; y: number };

export function mapCanvasPointToSource({
	point,
	bounds,
	crop,
	sourceSize,
}: {
	point: Point;
	bounds: ElementBounds;
	crop: ImageCrop;
	sourceSize: { width: number; height: number };
}): Point {
	const dx = point.x - bounds.cx;
	const dy = point.y - bounds.cy;
	const radians = -bounds.rotation * Math.PI / 180;
	const localX = dx * Math.cos(radians) - dy * Math.sin(radians);
	const localY = dx * Math.sin(radians) + dy * Math.cos(radians);
	const u = Math.min(1, Math.max(0, localX / bounds.width + 0.5));
	const v = Math.min(1, Math.max(0, localY / bounds.height + 0.5));
	return {
		x: (crop.left + u * (crop.right - crop.left)) * sourceSize.width,
		y: (crop.top + v * (crop.bottom - crop.top)) * sourceSize.height,
	};
}

function pixelOffset(x: number, y: number, width: number): number {
	return (y * width + x) * 4;
}

function luminance(data: Uint8ClampedArray, offset: number): number {
	return data[offset] * 0.2126 + data[offset + 1] * 0.7152 + data[offset + 2] * 0.0722;
}

export function applyRetouchStroke({
	data,
	width,
	height,
	mode,
	sourceStart,
	targetPoints,
	radius,
}: {
	data: Uint8ClampedArray;
	width: number;
	height: number;
	mode: RetouchMode;
	sourceStart: Point;
	targetPoints: Point[];
	radius: number;
}): void {
	const firstTarget = targetPoints[0];
	if (!firstTarget || radius <= 0) return;
	const sourceData = new Uint8ClampedArray(data);
	const safeRadius = Math.max(0.5, radius);
	for (const target of targetPoints) {
		const targetX = Math.round(target.x);
		const targetY = Math.round(target.y);
		const sourceCenterX = Math.round(sourceStart.x + target.x - firstTarget.x);
		const sourceCenterY = Math.round(sourceStart.y + target.y - firstTarget.y);
		const sourceCenterOffset = pixelOffset(
			Math.min(width - 1, Math.max(0, sourceCenterX)),
			Math.min(height - 1, Math.max(0, sourceCenterY)),
			width,
		);
		const targetCenterOffset = pixelOffset(
			Math.min(width - 1, Math.max(0, targetX)),
			Math.min(height - 1, Math.max(0, targetY)),
			width,
		);
		const toneOffset = luminance(sourceData, targetCenterOffset) - luminance(sourceData, sourceCenterOffset);
		const range = Math.ceil(safeRadius);
		for (let dy = -range; dy <= range; dy++) {
			for (let dx = -range; dx <= range; dx++) {
				const distance = Math.hypot(dx, dy);
				if (distance > safeRadius) continue;
				const sx = sourceCenterX + dx;
				const sy = sourceCenterY + dy;
				const tx = targetX + dx;
				const ty = targetY + dy;
				if (sx < 0 || sy < 0 || sx >= width || sy >= height || tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
				const sourceOffset = pixelOffset(sx, sy, width);
				const targetOffset = pixelOffset(tx, ty, width);
				const feather = Math.min(1, Math.max(0, (safeRadius - distance) / Math.max(1, safeRadius * 0.35)));
				const opacity = mode === "heal" ? feather * 0.65 : feather;
				for (let channel = 0; channel < 4; channel++) {
					const sourceValue = mode === "heal" && channel < 3
						? Math.min(255, Math.max(0, sourceData[sourceOffset + channel] + toneOffset))
						: sourceData[sourceOffset + channel];
					data[targetOffset + channel] = Math.round(data[targetOffset + channel] * (1 - opacity) + sourceValue * opacity);
				}
			}
		}
	}
}
