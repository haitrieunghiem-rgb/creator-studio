import type {
  AnimationChannel,
  AnimationInterpolation,
  AnimationPath,
  ChannelData,
  DiscreteAnimationChannel,
  DiscreteAnimationKey,
  ElementAnimations,
  ScalarAnimationChannel,
  ScalarAnimationKey,
  ScalarSegmentType,
} from "@v3/animation/types";
import type {
  ChannelComponentDefinition,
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
  normalizeChannel,
  normalizeDiscreteChannel,
  normalizeScalarChannel,
} from "./interpolation";
import type { MediaTime } from "@v3/wasm";
import { generateUUID } from "@v3/utils/id";

export function isNearlySameTime({
	leftTime,
	rightTime,
}: {
	leftTime: number;
	rightTime: number;
}): boolean {
	return leftTime === rightTime;
}

export function hasChannelKeys({
	channel,
}: {
	channel: AnimationChannel | undefined;
}): boolean {
	return Boolean(channel && channel.keys.length > 0);
}

export function hasChannelData({ data }: { data: ChannelData | undefined }): boolean {
	return getChannelsFromData({ data }).some((channel) =>
		hasChannelKeys({ channel }),
	);
}

export function toAnimation({
	animations,
}: {
	animations: ElementAnimations;
}): ElementAnimations | undefined {
	const nextAnimations = Object.fromEntries(
		Object.entries(animations).filter(
			([key, data]) => isAnimationStorageKey({ key }) && hasChannelData({ data }),
		),
	);
	if (Object.keys(nextAnimations).length === 0) {
		return undefined;
	}

	return nextAnimations;
}

export function cloneAnimationsState({
	animations,
}: {
	animations: ElementAnimations | undefined;
}): ElementAnimations {
	return { ...(animations ?? {}) };
}

export function cloneChannelWithKeyIds({
	channel,
	keyIdMap,
}: {
	channel: AnimationChannel;
	keyIdMap: Map<string, string>;
}): AnimationChannel {
	return isScalarChannel(channel)
		? normalizeScalarChannel({
				channel: {
					...channel,
					keys: channel.keys.map((key) => ({
						...key,
						id: keyIdMap.get(key.id) ?? key.id,
					})),
				},
			})
		: normalizeDiscreteChannel({
				channel: {
					...channel,
					keys: channel.keys.map((key) => ({
						...key,
						id: keyIdMap.get(key.id) ?? key.id,
					})),
				},
			});
}

export function getChannelFromData({
	data,
	componentKey,
}: {
	data: ChannelData | undefined;
	componentKey: string;
}): AnimationChannel | undefined {
	if (isLeafChannelData(data)) {
		return componentKey === "value" ? data : undefined;
	}
	if (isCompositeChannelData(data)) {
		return data[componentKey];
	}
	return undefined;
}

export type LayoutComponent = ChannelComponentDefinition<string>;

export function getLayoutComponents({
	channelLayout,
}: {
	channelLayout: ParamChannelLayout;
}): LayoutComponent[] {
	return channelLayout.kind === "leaf"
		? [channelLayout.component]
		: channelLayout.components;
}

export function getPrimaryComponentKey({
	channelLayout,
}: {
	channelLayout: ParamChannelLayout;
}): string {
	return getLayoutComponents({ channelLayout })[0]?.key ?? "value";
}

export function getPrimaryChannelFromData({
	data,
	channelLayout,
}: {
	data: ChannelData | undefined;
	channelLayout: ParamChannelLayout;
}): AnimationChannel | undefined {
	return getChannelFromData({
		data,
		componentKey: getPrimaryComponentKey({ channelLayout }),
	});
}

export function setChannelInData({
	data,
	componentKey,
	channel,
}: {
	data: ChannelData | undefined;
	componentKey: string;
	channel: AnimationChannel | undefined;
}): ChannelData | undefined {
	if (componentKey === "value") {
		return channel;
	}
	const components = isCompositeChannelData(data) ? { ...data } : {};
	if (channel && hasChannelKeys({ channel })) {
		components[componentKey] = channel;
	} else {
		delete components[componentKey];
	}
	return Object.keys(components).length > 0 ? components : undefined;
}

export function getChannelDataEntries({
	data,
}: {
	data: ChannelData | undefined;
}): Array<[string, AnimationChannel | undefined]> {
	if (isLeafChannelData(data)) {
		return [["value", data]];
	}
	return isCompositeChannelData(data) ? Object.entries(data) : [];
}

export function getScalarSegmentType({
	interpolation,
}: {
	interpolation: AnimationInterpolation;
}): ScalarSegmentType {
	if (interpolation === "hold") {
		return "step";
	}
	return interpolation === "bezier" ? "bezier" : "linear";
}

export function getInterpolationForComponent({
	component,
	interpolation,
}: {
	component: LayoutComponent;
	interpolation: AnimationInterpolation | undefined;
}): AnimationInterpolation {
	if (component.valueKind === "discrete") {
		return "hold";
	}

	if (
		interpolation === "linear" ||
		interpolation === "hold" ||
		interpolation === "bezier"
	) {
		return interpolation;
	}

	return component.defaultInterpolation;
}

export function decomposeChannelLayoutValue({
	channelLayout,
	value,
}: {
	channelLayout: ParamChannelLayout;
	value: ParamValue;
}): Record<string, ParamValue> | null {
	if (channelLayout.kind === "leaf") {
		return { [channelLayout.component.key]: value };
	}
	if (typeof value !== "string") {
		return null;
	}

	const components = channelLayout.decompose(value);
	return components ? { ...components } : null;
}

export function createScalarKey({
	id,
	time,
	value,
	interpolation,
	previousKey,
}: {
	id: string;
	time: MediaTime;
	value: number;
	interpolation?: AnimationInterpolation;
	previousKey?: ScalarAnimationKey;
}): ScalarAnimationKey {
	return {
		id,
		time,
		value,
		leftHandle: previousKey?.leftHandle,
		rightHandle: previousKey?.rightHandle,
		segmentToNext:
			previousKey?.segmentToNext ??
			getScalarSegmentType({ interpolation: interpolation ?? "linear" }),
		tangentMode: previousKey?.tangentMode ?? "flat",
	};
}

export function createDiscreteKey({
	id,
	time,
	value,
}: {
	id: string;
	time: MediaTime;
	value: string | boolean;
}): DiscreteAnimationKey {
	return {
		id,
		time,
		value,
	};
}

export function isDiscreteChannel(
	channel: AnimationChannel | undefined,
): channel is DiscreteAnimationChannel {
	return channel != null && !isScalarChannel(channel);
}

export function getChannelData({
	animations,
	propertyPath,
}: {
	animations: ElementAnimations | undefined;
	propertyPath: AnimationPath;
}): ChannelData | undefined {
	return animations?.[propertyPath];
}

export function getTargetKeyMetadata({
	channel,
	time,
	keyframeId,
}: {
	channel: AnimationChannel | undefined;
	time: MediaTime;
	keyframeId?: string;
}) {
	const normalizedChannel =
		channel != null ? normalizeChannel({ channel }) : undefined;
	const keys = normalizedChannel?.keys ?? [];
	if (keyframeId) {
		const keyById = keys.find((key) => key.id === keyframeId);
		if (keyById) {
			return {
				id: keyById.id,
				time,
			};
		}
	}

	const keyAtTime = keys.find((key) =>
		isNearlySameTime({ leftTime: key.time, rightTime: time }),
	);
	if (keyAtTime) {
		return {
			id: keyAtTime.id,
			time: keyAtTime.time,
		};
	}

	return {
		id: keyframeId ?? generateUUID(),
		time,
	};
}

export function upsertDiscreteChannelKey({
	channel,
	time,
	value,
	keyframeId,
}: {
	channel: DiscreteAnimationChannel | undefined;
	time: MediaTime;
	value: string | boolean;
	keyframeId?: string;
}): DiscreteAnimationChannel {
	const normalizedChannel = normalizeDiscreteChannel({
		channel: channel ?? { keys: [] },
	});
	const keys = [...normalizedChannel.keys];
	if (keyframeId) {
		const existingIndex = keys.findIndex((key) => key.id === keyframeId);
		if (existingIndex >= 0) {
			keys[existingIndex] = createDiscreteKey({
				id: keys[existingIndex].id,
				time,
				value,
			});
			return normalizeDiscreteChannel({
				channel: { keys },
			});
		}
	}

	const existingAtTimeIndex = keys.findIndex((key) =>
		isNearlySameTime({ leftTime: key.time, rightTime: time }),
	);
	if (existingAtTimeIndex >= 0) {
		keys[existingAtTimeIndex] = createDiscreteKey({
			id: keys[existingAtTimeIndex].id,
			time: keys[existingAtTimeIndex].time,
			value,
		});
		return normalizeDiscreteChannel({
			channel: { keys },
		});
	}

	keys.push(
		createDiscreteKey({
			id: keyframeId ?? generateUUID(),
			time,
			value,
		}),
	);
	return normalizeDiscreteChannel({
		channel: { keys },
	});
}

export function upsertScalarChannelKey({
	channel,
	time,
	value,
	interpolation,
	defaultInterpolation,
	keyframeId,
}: {
	channel: ScalarAnimationChannel | undefined;
	time: MediaTime;
	value: number;
	interpolation?: AnimationInterpolation;
	defaultInterpolation?: AnimationInterpolation;
	keyframeId?: string;
}): ScalarAnimationChannel {
	const normalizedChannel = normalizeScalarChannel({
		channel: channel ?? { keys: [] },
	});
	const keys = [...normalizedChannel.keys];
	if (keyframeId) {
		const existingIndex = keys.findIndex((key) => key.id === keyframeId);
		if (existingIndex >= 0) {
			keys[existingIndex] = createScalarKey({
				id: keys[existingIndex].id,
				time,
				value,
				interpolation,
				previousKey:
					interpolation != null
						? {
								...keys[existingIndex],
								segmentToNext: getScalarSegmentType({ interpolation }),
							}
						: keys[existingIndex],
			});
			return normalizeScalarChannel({
				channel: {
					keys,
					extrapolation: normalizedChannel.extrapolation,
				},
			});
		}
	}

	const existingAtTimeIndex = keys.findIndex((key) =>
		isNearlySameTime({ leftTime: key.time, rightTime: time }),
	);
	if (existingAtTimeIndex >= 0) {
		keys[existingAtTimeIndex] = createScalarKey({
			id: keys[existingAtTimeIndex].id,
			time: keys[existingAtTimeIndex].time,
			value,
			interpolation,
			previousKey:
				interpolation != null
					? {
							...keys[existingAtTimeIndex],
							segmentToNext: getScalarSegmentType({ interpolation }),
						}
					: keys[existingAtTimeIndex],
		});
		return normalizeScalarChannel({
			channel: {
				keys,
				extrapolation: normalizedChannel.extrapolation,
			},
		});
	}

	keys.push(
		createScalarKey({
			id: keyframeId ?? generateUUID(),
			time,
			value,
			interpolation: interpolation ?? defaultInterpolation,
		}),
	);
	return normalizeScalarChannel({
		channel: {
			keys,
			extrapolation: normalizedChannel.extrapolation,
		},
	});
}
