import type { SelectedKeyframeRef } from "@v3/animation/types";
import type { SceneTracks } from "@v3/timeline";

import type { GraphEditorSelectionState } from "./session.types";
import {
	createUnavailableState,
	findElement,
	groupSelected,
} from "./sessionResolveLookup";
import {
	resolvePropertySelection,
	type GraphEditorPropertySelection,
} from "./sessionResolveProperty";
import { resolveSegmentForOption } from "./sessionResolveSegment";

export function resolveGraphEditorSelectionState({
	tracks,
	selectedKeyframes,
	preferredComponentKey,
}: {
	tracks: SceneTracks;
	selectedKeyframes: SelectedKeyframeRef[];
	preferredComponentKey?: string | null;
}): GraphEditorSelectionState {
	if (selectedKeyframes.length === 0) {
		return createUnavailableState({
			reason: "no-keyframe-selected",
			message: "Select a keyframe to edit its curve.",
		});
	}

	const propertyKeyframes = groupSelected({
		selectedKeyframes,
	});
	const primaryKeyframe = propertyKeyframes[0]?.keyframes[0];
	if (!primaryKeyframe) {
		return createUnavailableState({
			reason: "no-keyframe-selected",
			message: "Select a keyframe to edit its curve.",
		});
	}

	const selectedElement = findElement({
		tracks,
		keyframe: primaryKeyframe,
	});
	if (!selectedElement) {
		return createUnavailableState({
			reason: "selected-element-missing",
			message: "The selected keyframe could not be resolved.",
		});
	}

	const spansMultipleElements = propertyKeyframes.some(
		(propertySelection) =>
			propertySelection.trackId !== selectedElement.trackId ||
			propertySelection.elementId !== selectedElement.elementId,
	);
	if (spansMultipleElements) {
		return createUnavailableState({
			reason: "selected-keyframes-span-multiple-elements",
			message: "Selected keyframes must be on the same element.",
		});
	}

	const propertySelections = propertyKeyframes.map((propertySelection) =>
		resolvePropertySelection({
			element: selectedElement.element,
			propertyKeyframes: propertySelection,
		}),
	);
	const unavailablePropertySelection = propertySelections.find(
		(propertySelection) => "reason" in propertySelection,
	);
	if (
		unavailablePropertySelection &&
		"reason" in unavailablePropertySelection
	) {
		return createUnavailableState({
			reason: unavailablePropertySelection.reason,
			message: unavailablePropertySelection.message,
		});
	}

	const resolvedPropertySelections = propertySelections.filter(
		(propertySelection): propertySelection is GraphEditorPropertySelection =>
			!("reason" in propertySelection),
	);
	const sharedComponentOptions =
		resolvedPropertySelections[0]?.options.filter((componentOption) =>
			resolvedPropertySelections.every((propertySelection) =>
				propertySelection.options.some(
					(option) => option.key === componentOption.key,
				),
			),
		) ?? [];
	const componentOptions = sharedComponentOptions.map(({ key, label }) => ({
		key,
		label,
	}));
	if (componentOptions.length === 0) {
		return createUnavailableState({
			reason: "selected-properties-have-no-shared-component",
			message: "Selected properties do not share a graph-editable channel.",
		});
	}

	const candidateKeys = [
		...(preferredComponentKey &&
		componentOptions.some((option) => option.key === preferredComponentKey)
			? [preferredComponentKey]
			: []),
		...componentOptions
			.filter((option) => option.key !== preferredComponentKey)
			.map((option) => option.key),
	];

	let activeComponentKey = componentOptions[0].key;
	let segmentResults: ReturnType<typeof resolveSegmentForOption>[] = [];

	for (const candidateKey of candidateKeys) {
		const results = resolvedPropertySelections.map((propertySelection) =>
			resolveSegmentForOption({
				propertySelection,
				componentKey: candidateKey,
			}),
		);
		activeComponentKey = candidateKey;
		segmentResults = results;
		if (results.every((result) => "segment" in result)) {
			break;
		}
	}

	const unavailableSegment = segmentResults.find(
		(result) => !("segment" in result),
	);
	if (unavailableSegment && !("segment" in unavailableSegment)) {
		return createUnavailableState({
			reason: unavailableSegment.reason,
			message: unavailableSegment.message,
			componentOptions,
			activeComponentKey,
		});
	}

	const segments = segmentResults.flatMap((result) =>
		"segment" in result ? [result.segment] : [],
	);
	const primarySegment = segments[0];
	if (!primarySegment) {
		return createUnavailableState({
			reason: "selected-keyframe-missing-on-channel",
			message: "The selected keyframe is not editable as a graph segment.",
			componentOptions,
			activeComponentKey,
		});
	}

	return {
		status: "ready",
		message:
			segments.length === 1
				? "Edit graph"
				: `Edit graph for ${segments.length} properties`,
		componentOptions,
		activeComponentKey,
		trackId: selectedElement.trackId,
		elementId: selectedElement.elementId,
		element: selectedElement.element,
		segments,
		cubicBezier: primarySegment.cubicBezier,
	};
}
