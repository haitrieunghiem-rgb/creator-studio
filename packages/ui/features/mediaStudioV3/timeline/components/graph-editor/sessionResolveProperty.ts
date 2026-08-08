import { getEditableScalarChannels, getScalarKeyframeContext } from "@v3/animation";
import { getChannelsFromData } from "@v3/animation/channel-data";
import { isScalarChannel } from "@v3/animation/interpolation";
import type {
	AnimationPath,
	ElementAnimations,
	ScalarGraphKeyframeContext,
	SelectedKeyframeRef,
} from "@v3/animation/types";
import type { TimelineElement } from "@v3/timeline";

import type { GraphEditorUnavailableReason } from "./session.types";
import { getComponentLabel, groupSelected } from "./sessionResolveLookup";

export interface GraphEditorPropertyOption {
	key: string;
	label: string;
	context: ScalarGraphKeyframeContext;
	allContexts: ScalarGraphKeyframeContext[];
}

export interface GraphEditorPropertySelection {
	propertyPath: SelectedKeyframeRef["propertyPath"];
	keyframeId: string;
	secondaryKeyframeId: string | null;
	options: GraphEditorPropertyOption[];
}

function findKeyframeTime({
	animations,
	propertyPath,
	keyframeId,
}: {
	animations: ElementAnimations;
	propertyPath: AnimationPath;
	keyframeId: string;
}): number | null {
	const data = animations[propertyPath];
	for (const channel of getChannelsFromData({ data })) {
		if (!channel || !isScalarChannel(channel)) continue;
		const key = channel.keys.find((k) => k.id === keyframeId);
		if (key !== undefined) return key.time;
	}

	return null;
}

export function resolvePropertySelection({
	element,
	propertyKeyframes,
}: {
	element: TimelineElement;
	propertyKeyframes: ReturnType<typeof groupSelected>[number];
}):
	| GraphEditorPropertySelection
	| {
			reason: GraphEditorUnavailableReason;
			message: string;
	  } {
	if (propertyKeyframes.keyframes.length > 2) {
		return {
			reason: "multiple-keyframes-selected",
			message: "Select at most two adjacent keyframes per property.",
		};
	}

	if (!element.animations) {
		return {
			reason: "selected-element-has-no-animations",
			message: "The selected keyframe has no editable graph.",
		};
	}

	const scalarResult = getEditableScalarChannels({
		animations: element.animations,
		propertyPath: propertyKeyframes.propertyPath,
	});
	if (!scalarResult || scalarResult.channels.length === 0) {
		return {
			reason: "selected-keyframe-has-no-scalar-channel",
			message: "The selected keyframe has no editable graph channel.",
		};
	}

	const primaryKeyframe = propertyKeyframes.keyframes[0];
	let resolvedKeyframeId = primaryKeyframe.keyframeId;
	let secondaryKeyframeId =
		propertyKeyframes.keyframes.length === 2
			? propertyKeyframes.keyframes[1].keyframeId
			: null;

	if (secondaryKeyframeId !== null) {
		const time1 = findKeyframeTime({
			animations: element.animations,
			propertyPath: propertyKeyframes.propertyPath,
			keyframeId: primaryKeyframe.keyframeId,
		});
		const time2 = findKeyframeTime({
			animations: element.animations,
			propertyPath: propertyKeyframes.propertyPath,
			keyframeId: secondaryKeyframeId,
		});
		if (time2 !== null && (time1 === null || time2 < time1)) {
			resolvedKeyframeId = secondaryKeyframeId;
			secondaryKeyframeId = primaryKeyframe.keyframeId;
		}
	}

	const { easingMode, channels: scalarChannels } = scalarResult;
	const contexts = scalarChannels.flatMap((channel) => {
		const context = getScalarKeyframeContext({
			animations: element.animations,
			propertyPath: propertyKeyframes.propertyPath,
			componentKey: channel.componentKey,
			keyframeId: resolvedKeyframeId,
		});
		if (!context) {
			return [];
		}

		return [
			{
				context,
				option: {
					key: channel.componentKey,
					label: getComponentLabel({ componentKey: channel.componentKey }),
				},
			},
		];
	});

	if (contexts.length === 0) {
		return {
			reason: "selected-keyframe-missing-on-channel",
			message: "The selected keyframe is not editable as a graph segment.",
		};
	}

	// For shared-easing bindings (e.g. color), all components always use the same
	// curve. Collapse them to a single "value" option so the key is compatible with
	// single-component scalar bindings (e.g. opacity), enabling mixed selections.
	const options =
		easingMode === "shared"
			? [
					{
						key: "value",
						label: "Curve",
						context: contexts[0].context,
						allContexts: contexts.map(({ context }) => context),
					},
				]
			: contexts.map(({ context, option }) => ({
					key: option.key,
					label: option.label,
					context,
					allContexts: [context],
				}));

	return {
		propertyPath: propertyKeyframes.propertyPath,
		keyframeId: resolvedKeyframeId,
		secondaryKeyframeId,
		options,
	};
}
