import type {
	AnimationChannel,
	AnimationPath,
	ElementAnimations,
} from "@v3/animation/types";
import { getChannelsFromData, isLeafChannelData } from "./channel-data";
import {
	normalizeChannel,
} from "./interpolation";
import {
	cloneAnimationsState,
	getChannelData,
	hasChannelKeys,
	setChannelInData,
	toAnimation,
} from "./keyframeInternals";

export function getChannel({
	animations,
	propertyPath,
}: {
	animations: ElementAnimations | undefined;
	propertyPath: AnimationPath;
}): AnimationChannel | undefined {
	const data = getChannelData({ animations, propertyPath });
	if (isLeafChannelData(data)) {
		return data;
	}
	return getChannelsFromData({ data })[0];
}

export function setChannel({
	animations,
	propertyPath,
	channel,
}: {
	animations: ElementAnimations | undefined;
	propertyPath: AnimationPath;
	channel: AnimationChannel | undefined;
}): ElementAnimations | undefined {
	return setBindingComponentChannel({
		animations,
		propertyPath,
		componentKey: "value",
		channel,
	});
}

export function setBindingComponentChannel({
	animations,
	propertyPath,
	componentKey,
	channel,
}: {
	animations: ElementAnimations | undefined;
	propertyPath: AnimationPath;
	componentKey: string;
	channel: AnimationChannel | undefined;
}): ElementAnimations | undefined {
	const nextAnimations = cloneAnimationsState({ animations });
	nextAnimations[propertyPath] = setChannelInData({
		data: nextAnimations[propertyPath],
		componentKey,
		channel:
			channel && hasChannelKeys({ channel })
				? normalizeChannel({ channel })
				: undefined,
	});
	return toAnimation({
		animations: nextAnimations,
	});
}
