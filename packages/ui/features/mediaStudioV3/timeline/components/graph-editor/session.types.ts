import type {
	NormalizedCubicBezier,
	ScalarCurveKeyframePatch,
	ScalarGraphKeyframeContext,
	SelectedKeyframeRef,
} from "@v3/animation/types";
import type { TimelineElement } from "@v3/timeline";

export type GraphEditorUnavailableReason =
	| "no-keyframe-selected"
	| "multiple-keyframes-selected"
	| "selected-keyframes-span-multiple-elements"
	| "selected-keyframes-are-not-adjacent"
	| "selected-properties-have-no-shared-component"
	| "selected-element-missing"
	| "selected-element-has-no-animations"
	| "selected-keyframe-has-no-scalar-channel"
	| "selected-keyframe-missing-on-channel"
	| "selected-keyframe-has-no-next-segment"
	| "selected-segment-is-hold"
	| "selected-segment-is-flat";

export interface GraphEditorComponentOption {
	key: string;
	label: string;
}

export interface GraphEditorResolvedSegment {
	propertyPath: SelectedKeyframeRef["propertyPath"];
	keyframeId: string;
	context: ScalarGraphKeyframeContext;
	allContexts: ScalarGraphKeyframeContext[];
	cubicBezier: NormalizedCubicBezier;
	referenceSpanValue: number;
}

interface GraphEditorBaseSelectionState {
	componentOptions: GraphEditorComponentOption[];
	activeComponentKey: string | null;
	message: string;
}

export interface GraphEditorUnavailableState
	extends GraphEditorBaseSelectionState {
	status: "unavailable";
	reason: GraphEditorUnavailableReason;
}

export interface GraphEditorReadyState extends GraphEditorBaseSelectionState {
	status: "ready";
	trackId: string;
	elementId: string;
	element: TimelineElement;
	segments: GraphEditorResolvedSegment[];
	cubicBezier: NormalizedCubicBezier;
}

export type GraphEditorSelectionState =
	| GraphEditorUnavailableState
	| GraphEditorReadyState;

export interface GraphEditorCurvePatch {
	keyframeId: string;
	patch: ScalarCurveKeyframePatch;
}
