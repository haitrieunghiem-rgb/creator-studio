export interface SnapLine {
	type: "horizontal" | "vertical";
	position: number;
}

export const MIN_SCALE = 0.01;
export const SNAP_THRESHOLD_SCREEN_PIXELS = 8;

export const ROTATION_SNAP_STEP_DEGREES = 90;
export const ROTATION_SNAP_THRESHOLD_DEGREES = 5;

type ScaleEdge = "left" | "right" | "top" | "bottom";

export interface ScaleEdgePreference {
	left?: boolean;
	right?: boolean;
	top?: boolean;
	bottom?: boolean;
}

export function hasPreferredEdge({
	preferredEdges,
	edge,
}: {
	preferredEdges?: ScaleEdgePreference;
	edge: ScaleEdge;
}): boolean {
	return preferredEdges?.[edge] === true;
}

export function pickClosestScaleCandidate<T extends { distance: number; edge: ScaleEdge }>({
	candidates,
	preferredEdges,
}: {
	candidates: T[];
	preferredEdges?: ScaleEdgePreference;
}): T | null {
	if (candidates.length === 0) {
		return null;
	}

	return candidates.reduce((bestCandidate, candidate) => {
		if (candidate.distance < bestCandidate.distance) {
			return candidate;
		}
		if (candidate.distance > bestCandidate.distance) {
			return bestCandidate;
		}

		const shouldPreferCandidate = hasPreferredEdge({
			preferredEdges,
			edge: candidate.edge,
		});
		const shouldPreferBestCandidate = hasPreferredEdge({
			preferredEdges,
			edge: bestCandidate.edge,
		});

		return shouldPreferCandidate && !shouldPreferBestCandidate
			? candidate
			: bestCandidate;
	});
}

export type { ScaleEdge };
