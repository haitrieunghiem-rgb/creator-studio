/**
 * Freeform path — point CRUD + serialize (Phase 2 split từ path.ts).
 */
export interface FreeformPathPoint {
	id: string;
	x: number;
	y: number;
	inX: number;
	inY: number;
	outX: number;
	outY: number;
}

function isFreeformPathPoint(value: unknown): value is FreeformPathPoint {
	if (!value || typeof value !== "object") return false;
	return (
		"id" in value && typeof value.id === "string" &&
		"x" in value && typeof value.x === "number" &&
		"y" in value && typeof value.y === "number" &&
		"inX" in value && typeof value.inX === "number" &&
		"inY" in value && typeof value.inY === "number" &&
		"outX" in value && typeof value.outX === "number" &&
		"outY" in value && typeof value.outY === "number"
	);
}

export function parseFreeformPath({ path }: { path: string }): FreeformPathPoint[] {
	if (!path) return [];
	try {
		const parsed = JSON.parse(path);
		return Array.isArray(parsed) ? parsed.filter(isFreeformPathPoint) : [];
	} catch {
		return [];
	}
}

export function serializeFreeformPath({ points }: { points: FreeformPathPoint[] }): string {
	return JSON.stringify(points);
}

export function removeFreeformPathPoints({
	points,
	pointIds,
}: {
	points: FreeformPathPoint[];
	pointIds: string[];
}): FreeformPathPoint[] {
	if (pointIds.length === 0) return points;
	const pointIdsToRemove = new Set(pointIds);
	return points.filter((point) => !pointIdsToRemove.has(point.id));
}

export function getFreeformPathClosedStateAfterPointRemoval({
	wasClosed,
	remainingPointCount,
}: {
	wasClosed: boolean;
	remainingPointCount: number;
}): boolean {
	return wasClosed && remainingPointCount >= 3;
}
