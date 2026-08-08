import {
	MIN_SCALE,
	pickClosestScaleCandidate,
	type ScaleEdge,
	type ScaleEdgePreference,
	type SnapLine,
} from "./preview-snap-shared";

export interface AxisSnapResult {
	snappedScale: number;
	/** Infinity when no snap candidate was within threshold */
	snapDistance: number;
	activeLines: SnapLine[];
}

export function snapScaleAxes({
	proposedScaleX,
	proposedScaleY,
	position,
	baseWidth,
	baseHeight,
	rotation = 0,
	canvasSize,
	snapThreshold,
	preferredEdges,
}: {
	proposedScaleX: number;
	proposedScaleY: number;
	position: { x: number; y: number };
	baseWidth: number;
	baseHeight: number;
	rotation?: number;
	canvasSize: { width: number; height: number };
	snapThreshold: { x: number; y: number };
	preferredEdges?: ScaleEdgePreference;
}): { x: AxisSnapResult; y: AxisSnapResult } {
	const canvasLeft = -canvasSize.width / 2;
	const canvasRight = canvasSize.width / 2;
	const canvasTop = -canvasSize.height / 2;
	const canvasBottom = canvasSize.height / 2;

	const rotRad = (rotation * Math.PI) / 180;
	const cosR = Math.abs(Math.cos(rotRad));
	const sinR = Math.abs(Math.sin(rotRad));
	const EPSILON = 1e-6;

	// Current AABB edges at proposed scales
	const currentAabbHalfW = (baseWidth * proposedScaleX * cosR + baseHeight * proposedScaleY * sinR) / 2;
	const currentAabbHalfH = (baseWidth * proposedScaleX * sinR + baseHeight * proposedScaleY * cosR) / 2;
	const currentLeftEdge = position.x - currentAabbHalfW;
	const currentRightEdge = position.x + currentAabbHalfW;
	const currentTopEdge = position.y - currentAabbHalfH;
	const currentBottomEdge = position.y + currentAabbHalfH;

	interface Candidate {
		scale: number;
		distance: number;
		line: SnapLine;
		edge: ScaleEdge;
	}

	function bestCandidate({
		candidates,
		proposedScale,
	}: {
		candidates: Candidate[];
		proposedScale: number;
	}): AxisSnapResult {
		const best = pickClosestScaleCandidate({
			candidates,
			preferredEdges,
		});
		if (!best) {
			return { snappedScale: proposedScale, snapDistance: Infinity, activeLines: [] };
		}
		return { snappedScale: best.scale, snapDistance: best.distance, activeLines: [best.line] };
	}

	// sX candidates: snap via vertical targets (left/right AABB edges) — only valid when cosR ≠ 0
	// snap via horizontal targets (top/bottom AABB edges) — only valid when sinR ≠ 0
	const xCandidates: Candidate[] = [];
	const yContribW = baseHeight * proposedScaleY * sinR;
	const yContribH = baseHeight * proposedScaleY * cosR;

	if (cosR > EPSILON) {
		for (const T of [canvasLeft, 0, canvasRight]) {
			const line: SnapLine = { type: "vertical", position: T };
			const distLeft = Math.abs(currentLeftEdge - T);
			if (distLeft <= snapThreshold.x) {
				const scale = (2 * (position.x - T) - yContribW) / (baseWidth * cosR);
				if (Math.abs(scale) > MIN_SCALE) xCandidates.push({ scale, distance: distLeft, line, edge: "left" });
			}
			const distRight = Math.abs(currentRightEdge - T);
			if (distRight <= snapThreshold.x) {
				const scale = (2 * (T - position.x) - yContribW) / (baseWidth * cosR);
				if (Math.abs(scale) > MIN_SCALE) xCandidates.push({ scale, distance: distRight, line, edge: "right" });
			}
		}
	}

	if (sinR > EPSILON) {
		for (const T of [canvasTop, 0, canvasBottom]) {
			const line: SnapLine = { type: "horizontal", position: T };
			const distTop = Math.abs(currentTopEdge - T);
			if (distTop <= snapThreshold.y) {
				const scale = (2 * (position.y - T) - yContribH) / (baseWidth * sinR);
				if (Math.abs(scale) > MIN_SCALE) xCandidates.push({ scale, distance: distTop, line, edge: "top" });
			}
			const distBottom = Math.abs(currentBottomEdge - T);
			if (distBottom <= snapThreshold.y) {
				const scale = (2 * (T - position.y) - yContribH) / (baseWidth * sinR);
				if (Math.abs(scale) > MIN_SCALE) xCandidates.push({ scale, distance: distBottom, line, edge: "bottom" });
			}
		}
	}

	// sY candidates: snap via vertical targets — only valid when sinR ≠ 0
	// snap via horizontal targets — only valid when cosR ≠ 0
	const yCandidates: Candidate[] = [];
	const xContribW = baseWidth * proposedScaleX * cosR;
	const xContribH = baseWidth * proposedScaleX * sinR;

	if (sinR > EPSILON) {
		for (const T of [canvasLeft, 0, canvasRight]) {
			const line: SnapLine = { type: "vertical", position: T };
			const distLeft = Math.abs(currentLeftEdge - T);
			if (distLeft <= snapThreshold.x) {
				const scale = (2 * (position.x - T) - xContribW) / (baseHeight * sinR);
				if (Math.abs(scale) > MIN_SCALE) yCandidates.push({ scale, distance: distLeft, line, edge: "left" });
			}
			const distRight = Math.abs(currentRightEdge - T);
			if (distRight <= snapThreshold.x) {
				const scale = (2 * (T - position.x) - xContribW) / (baseHeight * sinR);
				if (Math.abs(scale) > MIN_SCALE) yCandidates.push({ scale, distance: distRight, line, edge: "right" });
			}
		}
	}

	if (cosR > EPSILON) {
		for (const T of [canvasTop, 0, canvasBottom]) {
			const line: SnapLine = { type: "horizontal", position: T };
			const distTop = Math.abs(currentTopEdge - T);
			if (distTop <= snapThreshold.y) {
				const scale = (2 * (position.y - T) - xContribH) / (baseHeight * cosR);
				if (Math.abs(scale) > MIN_SCALE) yCandidates.push({ scale, distance: distTop, line, edge: "top" });
			}
			const distBottom = Math.abs(currentBottomEdge - T);
			if (distBottom <= snapThreshold.y) {
				const scale = (2 * (T - position.y) - xContribH) / (baseHeight * cosR);
				if (Math.abs(scale) > MIN_SCALE) yCandidates.push({ scale, distance: distBottom, line, edge: "bottom" });
			}
		}
	}

	return {
		x: bestCandidate({ candidates: xCandidates, proposedScale: proposedScaleX }),
		y: bestCandidate({ candidates: yCandidates, proposedScale: proposedScaleY }),
	};
}
