import type {
	ScalarGraphKeyframeContext,
	SelectedKeyframeRef,
} from "@v3/animation/types";
import type { SceneTracks, TimelineElement } from "@v3/timeline";

import type {
	GraphEditorComponentOption,
	GraphEditorUnavailableReason,
	GraphEditorUnavailableState,
} from "./session.types";

const FLAT_VALUE_EPSILON = 1e-6;

export function createUnavailableState({
	reason,
	message,
	componentOptions = [],
	activeComponentKey = null,
}: {
	reason: GraphEditorUnavailableReason;
	message: string;
	componentOptions?: GraphEditorComponentOption[];
	activeComponentKey?: string | null;
}): GraphEditorUnavailableState {
	return {
		status: "unavailable",
		reason,
		message,
		componentOptions,
		activeComponentKey,
	};
}

export function findElement({
	tracks,
	keyframe,
}: {
	tracks: SceneTracks;
	keyframe: SelectedKeyframeRef;
}): { element: TimelineElement; trackId: string; elementId: string } | null {
	for (const track of [...tracks.overlay, tracks.main, ...tracks.audio]) {
		if (track.id !== keyframe.trackId) {
			continue;
		}

		const element = track.elements.find(
			(trackElement) => trackElement.id === keyframe.elementId,
		);
		if (!element) {
			return null;
		}

		return {
			element,
			trackId: track.id,
			elementId: element.id,
		};
	}

	return null;
}

export function groupSelected({
	selectedKeyframes,
}: {
	selectedKeyframes: SelectedKeyframeRef[];
}) {
	const groups = new Map<
		string,
		{
			trackId: string;
			elementId: string;
			propertyPath: SelectedKeyframeRef["propertyPath"];
			keyframes: SelectedKeyframeRef[];
		}
	>();

	for (const keyframe of selectedKeyframes) {
		const groupKey = `${keyframe.trackId}:${keyframe.elementId}:${keyframe.propertyPath}`;
		const existingGroup = groups.get(groupKey);
		if (existingGroup) {
			existingGroup.keyframes.push(keyframe);
			continue;
		}

		groups.set(groupKey, {
			trackId: keyframe.trackId,
			elementId: keyframe.elementId,
			propertyPath: keyframe.propertyPath,
			keyframes: [keyframe],
		});
	}

	return [...groups.values()];
}

export function getComponentLabel({ componentKey }: { componentKey: string }): string {
	switch (componentKey) {
		case "value":
			return "Value";
		default:
			return componentKey.toUpperCase();
	}
}

/**
 * Returns the absolute value span of the nearest non-flat adjacent segment,
 * used as the Y-axis scale when editing a flat segment in the graph editor.
 * Falls back to 1.0 if all surrounding segments are also flat.
 */
export function getReferenceSpanValue({
	context,
}: {
	context: ScalarGraphKeyframeContext;
}): number {
	const sorted = [...context.channel.keys].sort((a, b) => a.time - b.time);
	const leftIndex = sorted.findIndex((k) => k.id === context.keyframe.id);
	const rightIndex = context.nextKey
		? sorted.findIndex((k) => k.id === context.nextKey?.id)
		: -1;

	for (let i = leftIndex - 1; i >= 0; i--) {
		const span = Math.abs(sorted[i + 1].value - sorted[i].value);
		if (span > FLAT_VALUE_EPSILON) return span;
	}

	if (rightIndex !== -1) {
		for (let i = rightIndex; i < sorted.length - 1; i++) {
			const span = Math.abs(sorted[i + 1].value - sorted[i].value);
			if (span > FLAT_VALUE_EPSILON) return span;
		}
	}

	return 1.0;
}
