import {
	type Corner,
	type Edge,
	type ElementBounds,
	type ElementWithBounds,
} from "@v3/preview/element-bounds";
import {
	MIN_SCALE,
	type ScaleEdgePreference,
} from "@v3/preview/preview-snap";
import {
	hasKeyframesForPath,
	setChannel,
} from "@v3/animation";
import type { ElementAnimations } from "@v3/animation/types";
import type { ParamValues } from "@v3/params";
import type { Transform } from "@v3/rendering";
import type { ElementRef } from "@v3/timeline";

export type { ScaleEdgePreference };

// ---------------------------------------------------------------------------
// getPreferredEdge
// ---------------------------------------------------------------------------

export function getPreferredEdge({ edge }: { edge: Edge }): ScaleEdgePreference {
	return edge === "right"
		? { right: true }
		: edge === "left"
			? { left: true }
			: { bottom: true };
}

// ---------------------------------------------------------------------------
// clampScaleNonZero
// ---------------------------------------------------------------------------

export function clampScaleNonZero(scale: number): number {
	if (Math.abs(scale) < MIN_SCALE) {
		return scale < 0 ? -MIN_SCALE : MIN_SCALE;
	}
	return scale;
}

// ---------------------------------------------------------------------------
// getCornerDistance
// ---------------------------------------------------------------------------

export function getCornerDistance({
	bounds,
	corner,
}: {
	bounds: ElementBounds;
	corner: Corner;
}): number {
	const halfWidth = bounds.width / 2;
	const halfHeight = bounds.height / 2;
	const angleRad = (bounds.rotation * Math.PI) / 180;
	const cos = Math.cos(angleRad);
	const sin = Math.sin(angleRad);

	const localX =
		corner === "top-left" || corner === "bottom-left" ? -halfWidth : halfWidth;
	const localY =
		corner === "top-left" || corner === "top-right" ? -halfHeight : halfHeight;

	const rotatedX = localX * cos - localY * sin;
	const rotatedY = localX * sin + localY * cos;
	return Math.sqrt(rotatedX * rotatedX + rotatedY * rotatedY) || 1;
}

// ---------------------------------------------------------------------------
// buildSelectedWithBounds
// ---------------------------------------------------------------------------

export function buildSelectedWithBounds({
	selectedElements,
	elementsWithBounds,
}: {
	selectedElements: readonly ElementRef[];
	elementsWithBounds: readonly ElementWithBounds[];
}): ElementWithBounds | null {
	if (selectedElements.length !== 1) return null;

	return (
		elementsWithBounds.find(
			(entry) =>
				entry.trackId === selectedElements[0].trackId &&
				entry.elementId === selectedElements[0].elementId,
		) ?? null
	);
}

// ---------------------------------------------------------------------------
// buildCornerScaleAnimationReset
// ---------------------------------------------------------------------------

export function buildCornerScaleAnimationReset({
	animations,
}: {
	animations: ElementAnimations | undefined;
}): {
	shouldClearScaleAnimation: boolean;
	animationsWithoutScale: ElementAnimations | undefined;
} {
	const shouldClearScaleAnimation =
		hasKeyframesForPath({
			animations,
			propertyPath: "transform.scaleX",
		}) ||
		hasKeyframesForPath({
			animations,
			propertyPath: "transform.scaleY",
		});

	return {
		shouldClearScaleAnimation,
		animationsWithoutScale: shouldClearScaleAnimation
			? setChannel({
					animations: setChannel({
						animations,
						propertyPath: "transform.scaleX",
						channel: undefined,
					}),
					propertyPath: "transform.scaleY",
					channel: undefined,
				})
			: animations,
	};
}

// ---------------------------------------------------------------------------
// buildEdgeScaleAnimationReset
// ---------------------------------------------------------------------------

export function buildEdgeScaleAnimationReset({
	animations,
	edge,
}: {
	animations: ElementAnimations | undefined;
	edge: Edge;
}): {
	shouldClearScaleAnimation: boolean;
	animationsWithoutScale: ElementAnimations | undefined;
} {
	const propertyPath =
		edge === "right" || edge === "left"
			? "transform.scaleX"
			: "transform.scaleY";

	const shouldClearScaleAnimation = hasKeyframesForPath({
		animations,
		propertyPath,
	});

	return {
		shouldClearScaleAnimation,
		animationsWithoutScale: shouldClearScaleAnimation
			? setChannel({
					animations,
					propertyPath,
					channel: undefined,
				})
			: animations,
	};
}

// ---------------------------------------------------------------------------
// buildParamsWithTransform
// ---------------------------------------------------------------------------

export function buildParamsWithTransform({
	params,
	transform,
}: {
	params: ParamValues;
	transform: Transform;
}): ParamValues {
	return {
		...params,
		"transform.positionX": transform.position.x,
		"transform.positionY": transform.position.y,
		"transform.scaleX": transform.scaleX,
		"transform.scaleY": transform.scaleY,
		"transform.rotate": transform.rotate,
	};
}
