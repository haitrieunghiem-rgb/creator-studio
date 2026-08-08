export type PaintMode = "paint" | "erase";

export interface PaintPoint {
	x: number;
	y: number;
}

export interface PaintStroke {
	mode: PaintMode;
	color: string;
	size: number;
	points: PaintPoint[];
}

function isFinitePoint(value: unknown): value is PaintPoint {
	if (!value || typeof value !== "object") return false;
	const point = value as Partial<PaintPoint>;
	return typeof point.x === "number" && Number.isFinite(point.x)
		&& typeof point.y === "number" && Number.isFinite(point.y);
}

function isPaintStroke(value: unknown): value is PaintStroke {
	if (!value || typeof value !== "object") return false;
	const stroke = value as Partial<PaintStroke>;
	return (stroke.mode === "paint" || stroke.mode === "erase")
		&& typeof stroke.color === "string"
		&& typeof stroke.size === "number" && Number.isFinite(stroke.size)
		&& Array.isArray(stroke.points) && stroke.points.length > 0
		&& stroke.points.every(isFinitePoint);
}

export function parsePaintStrokes(value: unknown): PaintStroke[] {
	if (typeof value !== "string" || !value) return [];
	try {
		const parsed: unknown = JSON.parse(value);
		return Array.isArray(parsed) ? parsed.filter(isPaintStroke) : [];
	} catch {
		return [];
	}
}

export function serializePaintStrokes(strokes: readonly PaintStroke[]): string {
	return JSON.stringify(strokes);
}

export function buildPaintStroke({
	mode,
	color,
	size,
	points,
	canvasSize,
}: {
	mode: PaintMode;
	color: string;
	size: number;
	points: PaintPoint[];
	canvasSize: { width: number; height: number };
}): PaintStroke {
	const squareSize = Math.max(1, canvasSize.width, canvasSize.height);
	const offsetX = (squareSize - canvasSize.width) / 2;
	const offsetY = (squareSize - canvasSize.height) / 2;
	return {
		mode,
		color,
		size: Math.max(1, size) / squareSize,
		points: points.map((point) => ({
			x: (point.x + offsetX) / squareSize,
			y: (point.y + offsetY) / squareSize,
		})),
	};
}
