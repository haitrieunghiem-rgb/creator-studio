import { getCornerPosition, type ElementBounds } from "./element-bounds";

export interface GroupTransformItem {
	positionX: number;
	positionY: number;
	scaleX: number;
	scaleY: number;
	rotate: number;
}

export function getGroupBounds(bounds: readonly ElementBounds[]): ElementBounds | null {
	if (bounds.length === 0) return null;
	const points = bounds.flatMap((item) => [
		getCornerPosition({ bounds: item, corner: "top-left" }),
		getCornerPosition({ bounds: item, corner: "top-right" }),
		getCornerPosition({ bounds: item, corner: "bottom-left" }),
		getCornerPosition({ bounds: item, corner: "bottom-right" }),
	]);
	const xs = points.map(({ x }) => x);
	const ys = points.map(({ y }) => y);
	const minX = Math.min(...xs);
	const maxX = Math.max(...xs);
	const minY = Math.min(...ys);
	const maxY = Math.max(...ys);
	return {
		cx: (minX + maxX) / 2,
		cy: (minY + maxY) / 2,
		width: maxX - minX,
		height: maxY - minY,
		rotation: 0,
	};
}

export function scaleGroupItems<T extends GroupTransformItem>({
	items,
	center,
	scaleX,
	scaleY,
}: {
	items: readonly T[];
	center: { x: number; y: number };
	scaleX: number;
	scaleY: number;
}): T[] {
	return items.map((item) => ({
		...item,
		positionX: center.x + (item.positionX - center.x) * scaleX,
		positionY: center.y + (item.positionY - center.y) * scaleY,
		scaleX: item.scaleX * scaleX,
		scaleY: item.scaleY * scaleY,
	}));
}

export function rotateGroupItems<T extends GroupTransformItem>({
	items,
	center,
	deltaDegrees,
}: {
	items: readonly T[];
	center: { x: number; y: number };
	deltaDegrees: number;
}): T[] {
	const radians = deltaDegrees * Math.PI / 180;
	const cos = Math.cos(radians);
	const sin = Math.sin(radians);
	return items.map((item) => {
		const dx = item.positionX - center.x;
		const dy = item.positionY - center.y;
		return {
			...item,
			positionX: center.x + dx * cos - dy * sin,
			positionY: center.y + dx * sin + dy * cos,
			rotate: item.rotate + deltaDegrees,
		};
	});
}
