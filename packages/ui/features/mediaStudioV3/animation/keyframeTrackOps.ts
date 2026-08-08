import type {
	AnimationInterpolation,
	AnimationPath,
	ChannelData,
	ElementAnimations,
	ScalarCurveKeyframePatch,
} from "@v3/animation/types";
import type {
	ParamChannelLayout,
	ParamValue,
} from "@v3/params";
import {
	getChannelsFromData,
	isAnimationStorageKey,
	isCompositeChannelData,
	isLeafChannelData,
} from "./channel-data";
import {
	isScalarChannel,
} from "./interpolation";
import { type MediaTime } from "@v3/wasm";
import { generateUUID } from "@v3/utils/id";
import {
	cloneAnimationsState,
	cloneChannelWithKeyIds,
	decomposeChannelLayoutValue,
	getChannelData,
	getChannelFromData,
	getInterpolationForComponent,
	getLayoutComponents,
	getPrimaryChannelFromData,
	getTargetKeyMetadata,
	isDiscreteChannel,
	setChannelInData,
	toAnimation,
	upsertDiscreteChannelKey,
	upsertScalarChannelKey,
} from "./keyframeInternals";
import { removeKeyframe, retimeKeyframe } from "./keyframeChannelOps";
import { setBindingComponentChannel } from "./keyframeBindings";

export function upsertPathKeyframe({
	animations,
	propertyPath,
	time,
	value,
	interpolation,
	keyframeId,
	channelLayout,
	coerceValue,
}: {
	animations: ElementAnimations | undefined;
	propertyPath: AnimationPath;
	time: MediaTime;
	value: ParamValue;
	interpolation?: AnimationInterpolation;
	keyframeId?: string;
	channelLayout: ParamChannelLayout;
	coerceValue: ({ value }: { value: ParamValue }) => ParamValue | null;
}): ElementAnimations | undefined {
	const coercedValue = coerceValue({ value });
	if (coercedValue === null) {
		return animations;
	}

	const nextAnimations = cloneAnimationsState({ animations });
	const currentData = getChannelData({ animations, propertyPath });
	const primaryChannel = getPrimaryChannelFromData({
		data: currentData,
		channelLayout,
	});
	const targetKey = getTargetKeyMetadata({
		channel: primaryChannel,
		time,
		keyframeId,
	});
	const componentValues = decomposeChannelLayoutValue({
		channelLayout,
		value: coercedValue,
	});
	if (!componentValues) {
		return animations;
	}

	let nextData: ChannelData | undefined = currentData;
	for (const component of getLayoutComponents({ channelLayout })) {
		const componentKey = component.key;
		const nextValue = componentValues[componentKey];
		if (nextValue == null) {
			continue;
		}

		const currentChannel = getChannelFromData({
			data: currentData,
			componentKey,
		});
		if (component.valueKind === "discrete") {
			if (typeof nextValue !== "string" && typeof nextValue !== "boolean") {
				continue;
			}
			const nextChannel = upsertDiscreteChannelKey({
				channel: isDiscreteChannel(currentChannel) ? currentChannel : undefined,
				time: targetKey.time,
				value: nextValue,
				keyframeId: targetKey.id,
			});
			nextData = setChannelInData({
				data: nextData,
				componentKey,
				channel: nextChannel,
			});
			continue;
		}

		if (typeof nextValue !== "number") {
			continue;
		}
		const nextChannel = upsertScalarChannelKey({
			channel:
				currentChannel != null && isScalarChannel(currentChannel)
					? currentChannel
					: undefined,
			time: targetKey.time,
			value: nextValue,
			interpolation:
				interpolation != null
					? getInterpolationForComponent({ component, interpolation })
					: undefined,
			defaultInterpolation: component.defaultInterpolation,
			keyframeId: targetKey.id,
		});
		nextData = setChannelInData({
			data: nextData,
			componentKey,
			channel: nextChannel,
		});
	}
	nextAnimations[propertyPath] = nextData;

	return toAnimation({
		animations: nextAnimations,
	});
}

export function updateScalarKeyframeCurve({
	animations,
	propertyPath,
	componentKey,
	keyframeId,
	patch,
}: {
	animations: ElementAnimations | undefined;
	propertyPath: AnimationPath;
	componentKey: string;
	keyframeId: string;
	patch: ScalarCurveKeyframePatch;
}): ElementAnimations | undefined {
	const channel = getChannelFromData({
		data: getChannelData({ animations, propertyPath }),
		componentKey,
	});
	if (!channel || !isScalarChannel(channel)) {
		return animations;
	}

	const keyframeIndex = channel.keys.findIndex((keyframe) => keyframe.id === keyframeId);
	if (keyframeIndex < 0) {
		return animations;
	}

	const nextKeys = [...channel.keys];
	const currentKey = nextKeys[keyframeIndex];
	nextKeys[keyframeIndex] = {
		...currentKey,
		leftHandle:
			patch.leftHandle === undefined
				? currentKey.leftHandle
				: patch.leftHandle ?? undefined,
		rightHandle:
			patch.rightHandle === undefined
				? currentKey.rightHandle
				: patch.rightHandle ?? undefined,
		segmentToNext: patch.segmentToNext ?? currentKey.segmentToNext,
		tangentMode: patch.tangentMode ?? currentKey.tangentMode,
	};

	return setBindingComponentChannel({
		animations,
		propertyPath,
		componentKey,
		channel: {
			keys: nextKeys,
			extrapolation: channel.extrapolation,
		},
	});
}

export function cloneAnimations({
	animations,
	shouldRegenerateKeyframeIds = false,
}: {
	animations: ElementAnimations | undefined;
	shouldRegenerateKeyframeIds?: boolean;
}): ElementAnimations | undefined {
	if (!animations) {
		return undefined;
	}

	const nextAnimations = cloneAnimationsState({ animations });
	for (const [propertyPath, data] of Object.entries(animations).filter(([key]) =>
		isAnimationStorageKey({ key }),
	)) {
		const channels = getChannelsFromData({ data });
		const primaryChannel = channels[0];
		const keyIdMap = new Map<string, string>();
		if (primaryChannel) {
			for (const key of primaryChannel.keys) {
				keyIdMap.set(
					key.id,
					shouldRegenerateKeyframeIds ? generateUUID() : key.id,
				);
			}
		}

		if (isLeafChannelData(data)) {
			nextAnimations[propertyPath] = cloneChannelWithKeyIds({
				channel: data,
				keyIdMap,
			});
			continue;
		}
		if (isCompositeChannelData(data)) {
			nextAnimations[propertyPath] = Object.fromEntries(
				Object.entries(data).map(([componentKey, channel]) => [
					componentKey,
					channel
						? cloneChannelWithKeyIds({ channel, keyIdMap })
						: undefined,
				]),
			);
		}
	}

	return toAnimation({
		animations: nextAnimations,
	});
}

export function removeElementKeyframe({
	animations,
	propertyPath,
	keyframeId,
}: {
	animations: ElementAnimations | undefined;
	propertyPath: AnimationPath;
	keyframeId: string;
}): ElementAnimations | undefined {
	const data = getChannelData({ animations, propertyPath });
	if (!data) {
		return animations;
	}

	const nextAnimations = cloneAnimationsState({ animations });
	if (isLeafChannelData(data)) {
		nextAnimations[propertyPath] = removeKeyframe({ channel: data, keyframeId });
	} else if (isCompositeChannelData(data)) {
		let nextData: ChannelData | undefined = data;
		for (const [componentKey, channel] of Object.entries(data)) {
			nextData = setChannelInData({
				data: nextData,
				componentKey,
				channel: removeKeyframe({ channel, keyframeId }),
			});
		}
		nextAnimations[propertyPath] = nextData;
	}
	return toAnimation({
		animations: nextAnimations,
	});
}

export function retimeElementKeyframe({
	animations,
	propertyPath,
	keyframeId,
	time,
}: {
	animations: ElementAnimations | undefined;
	propertyPath: AnimationPath;
	keyframeId: string;
	time: MediaTime;
}): ElementAnimations | undefined {
	const data = getChannelData({ animations, propertyPath });
	if (!data) {
		return animations;
	}

	const nextAnimations = cloneAnimationsState({ animations });
	if (isLeafChannelData(data)) {
		nextAnimations[propertyPath] = retimeKeyframe({
			channel: data,
			keyframeId,
			time,
		});
	} else if (isCompositeChannelData(data)) {
		let nextData: ChannelData | undefined = data;
		for (const [componentKey, channel] of Object.entries(data)) {
			nextData = setChannelInData({
				data: nextData,
				componentKey,
				channel: retimeKeyframe({ channel, keyframeId, time }),
			});
		}
		nextAnimations[propertyPath] = nextData;
	}
	return toAnimation({
		animations: nextAnimations,
	});
}
