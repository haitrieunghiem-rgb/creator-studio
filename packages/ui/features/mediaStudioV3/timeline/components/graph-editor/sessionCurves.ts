import {
	getCurveHandlesForNormalizedCubicBezier,
	updateScalarKeyframeCurve,
} from "@v3/animation";
import type {
	ElementAnimations,
	NormalizedCubicBezier,
	ScalarGraphKeyframeContext,
} from "@v3/animation/types";

import { GRAPH_LINEAR_CURVE } from "./sessionResolveSegment";
import type { GraphEditorCurvePatch } from "./session.types";

const LINEAR_CURVE_EPSILON = 1e-6;

function isLinearCurve({
	cubicBezier,
}: {
	cubicBezier: NormalizedCubicBezier;
}): boolean {
	return (
		Math.abs(cubicBezier[0]) <= LINEAR_CURVE_EPSILON &&
		Math.abs(cubicBezier[1]) <= LINEAR_CURVE_EPSILON &&
		Math.abs(cubicBezier[2] - 1) <= LINEAR_CURVE_EPSILON &&
		Math.abs(cubicBezier[3] - 1) <= LINEAR_CURVE_EPSILON
	);
}

export function buildGraphEditorCurvePatches({
	context,
	cubicBezier,
	referenceSpanValue,
}: {
	context: ScalarGraphKeyframeContext;
	cubicBezier: NormalizedCubicBezier;
	referenceSpanValue: number;
}): GraphEditorCurvePatch[] | null {
	if (!context.nextKey) {
		return null;
	}

	if (isLinearCurve({ cubicBezier })) {
		return [
			{
				keyframeId: context.keyframe.id,
				patch: {
					segmentToNext: "linear",
					rightHandle: null,
				},
			},
			{
				keyframeId: context.nextKey.id,
				patch: {
					leftHandle: null,
				},
			},
		];
	}

	const handles = getCurveHandlesForNormalizedCubicBezier({
		leftKey: context.keyframe,
		rightKey: context.nextKey,
		cubicBezier,
		referenceSpanValue,
	});
	if (!handles) {
		return null;
	}

	return [
		{
			keyframeId: context.keyframe.id,
			patch: {
				segmentToNext: "bezier",
				rightHandle: handles.rightHandle,
			},
		},
		{
			keyframeId: context.nextKey.id,
			patch: {
				leftHandle: handles.leftHandle,
			},
		},
	];
}

export function applyGraphEditorCurvePreview({
	animations,
	context,
	cubicBezier,
	referenceSpanValue,
}: {
	animations: ElementAnimations | undefined;
	context: ScalarGraphKeyframeContext;
	cubicBezier: NormalizedCubicBezier;
	referenceSpanValue: number;
}): ElementAnimations | undefined {
	const patches = buildGraphEditorCurvePatches({
		context,
		cubicBezier,
		referenceSpanValue,
	});
	if (!patches) {
		return animations;
	}

	return patches.reduce<ElementAnimations | undefined>(
		(nextAnimations, { keyframeId, patch }) =>
			updateScalarKeyframeCurve({
				animations: nextAnimations,
				propertyPath: context.propertyPath,
				componentKey: context.componentKey,
				keyframeId,
				patch,
			}),
		animations,
	);
}
