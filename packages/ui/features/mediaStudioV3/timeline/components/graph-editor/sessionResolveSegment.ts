import { getNormalizedCubicBezierForScalarSegment } from "@v3/animation";
import type { NormalizedCubicBezier } from "@v3/animation/types";

import type {
	GraphEditorResolvedSegment,
	GraphEditorUnavailableReason,
} from "./session.types";
import { getReferenceSpanValue } from "./sessionResolveLookup";
import type { GraphEditorPropertySelection } from "./sessionResolveProperty";

export const GRAPH_LINEAR_CURVE: NormalizedCubicBezier = [0, 0, 1, 1];

export function resolveSegmentForOption({
	propertySelection,
	componentKey,
}: {
	propertySelection: GraphEditorPropertySelection;
	componentKey: string;
}):
	| {
			segment: GraphEditorResolvedSegment;
	  }
	| {
			reason: GraphEditorUnavailableReason;
			message: string;
	  } {
	const option = propertySelection.options.find(
		(propertyOption) => propertyOption.key === componentKey,
	);
	if (!option) {
		return {
			reason: "selected-properties-have-no-shared-component",
			message: "Selected properties do not share a graph-editable channel.",
		};
	}

	if (!option.context.nextKey) {
		return {
			reason: "selected-keyframe-has-no-next-segment",
			message: "Select a keyframe that has an outgoing segment.",
		};
	}

	if (
		propertySelection.secondaryKeyframeId !== null &&
		option.context.nextKey.id !== propertySelection.secondaryKeyframeId
	) {
		return {
			reason: "selected-keyframes-are-not-adjacent",
			message: "Selected keyframes must be adjacent on each property.",
		};
	}

	if (option.context.keyframe.segmentToNext === "step") {
		return {
			reason: "selected-segment-is-hold",
			message: "Hold segments have a fixed value - easing has no effect here.",
		};
	}

	const referenceSpanValue = getReferenceSpanValue({ context: option.context });
	const cubicBezier =
		option.context.keyframe.segmentToNext === "linear"
			? GRAPH_LINEAR_CURVE
			: getNormalizedCubicBezierForScalarSegment({
					leftKey: option.context.keyframe,
					rightKey: option.context.nextKey,
					referenceSpanValue,
				});
	if (!cubicBezier) {
		return {
			reason: "selected-segment-is-flat",
			message:
				"Cannot edit a segment where both keyframes are at the same time.",
		};
	}

	return {
		segment: {
			propertyPath: propertySelection.propertyPath,
			keyframeId: propertySelection.keyframeId,
			context: option.context,
			allContexts: option.allContexts,
			cubicBezier,
			referenceSpanValue,
		},
	};
}
