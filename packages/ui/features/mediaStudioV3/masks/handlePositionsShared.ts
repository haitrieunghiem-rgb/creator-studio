export const LINE_HANDLE_OFFSET_SCREEN_PX = 20;
export const BOX_HANDLE_OFFSET_SCREEN_PX = 20;
export const LINE_EXTENT_MULTIPLIER = 50;

export const CURSOR = {
	rotate: "crosshair",
	resizeDiagonal: "nwse-resize",
	resizeHorizontal: "ew-resize",
	resizeVertical: "ns-resize",
} as const;

export function rotatePoint({
	localX,
	localY,
	cx,
	cy,
	angleRad,
}: {
	localX: number;
	localY: number;
	cx: number;
	cy: number;
	angleRad: number;
}): { x: number; y: number } {
	const cos = Math.cos(angleRad);
	const sin = Math.sin(angleRad);
	return {
		x: cx + localX * cos - localY * sin,
		y: cy + localX * sin + localY * cos,
	};
}
