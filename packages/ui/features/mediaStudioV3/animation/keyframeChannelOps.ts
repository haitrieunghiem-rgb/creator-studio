import type {
	AnimationChannel,
	AnimationInterpolation,
} from "@v3/animation/types";
import type { ParamValue } from "@v3/params";
import type { MediaTime } from "@v3/wasm";
import {
	isScalarChannel,
	normalizeDiscreteChannel,
	normalizeScalarChannel,
} from "./interpolation";
import {
	isDiscreteChannel,
	upsertDiscreteChannelKey,
	upsertScalarChannelKey,
} from "./keyframeInternals";

export function upsertKeyframe({
	channel,
	time,
	value,
	interpolation,
	keyframeId,
}: {
	channel: AnimationChannel | undefined;
	time: MediaTime;
	value: ParamValue;
	interpolation?: AnimationInterpolation;
	keyframeId?: string;
}): AnimationChannel | undefined {
	if (!channel) {
		return undefined;
	}

	if (typeof value === "string" || typeof value === "boolean") {
		return upsertDiscreteChannelKey({
			channel: isDiscreteChannel(channel) ? channel : undefined,
			time,
			value,
			keyframeId,
		});
	}

	if (typeof value !== "number") {
		return channel;
	}

	return upsertScalarChannelKey({
		channel: isScalarChannel(channel) ? channel : undefined,
		time,
		value,
		interpolation,
		keyframeId,
	});
}

export function removeKeyframe({
	channel,
	keyframeId,
}: {
	channel: AnimationChannel | undefined;
	keyframeId: string;
}): AnimationChannel | undefined {
	if (!channel) {
		return undefined;
	}

	if (isScalarChannel(channel)) {
		const nextKeys = channel.keys.filter((keyframe) => keyframe.id !== keyframeId);
		if (nextKeys.length === 0) {
			return undefined;
		}

		return normalizeScalarChannel({
			channel: {
				...channel,
				keys: nextKeys,
			},
		});
	}

	const nextKeys = channel.keys.filter((keyframe) => keyframe.id !== keyframeId);
	if (nextKeys.length === 0) {
		return undefined;
	}

	return normalizeDiscreteChannel({
		channel: {
			...channel,
			keys: nextKeys,
		},
	});
}

export function retimeKeyframe({
	channel,
	keyframeId,
	time,
}: {
	channel: AnimationChannel | undefined;
	keyframeId: string;
	time: MediaTime;
}): AnimationChannel | undefined {
	if (!channel) {
		return undefined;
	}

	if (isScalarChannel(channel)) {
		const keyframeByIdIndex = channel.keys.findIndex(
			(keyframe) => keyframe.id === keyframeId,
		);
		if (keyframeByIdIndex < 0) {
			return channel;
		}

		const nextKeys = [...channel.keys];
		nextKeys[keyframeByIdIndex] = {
			...nextKeys[keyframeByIdIndex],
			time,
		};

		return normalizeScalarChannel({
			channel: {
				...channel,
				keys: nextKeys,
			},
		});
	}

	const keyframeByIdIndex = channel.keys.findIndex(
		(keyframe) => keyframe.id === keyframeId,
	);
	if (keyframeByIdIndex < 0) {
		return channel;
	}

	const nextKeys = [...channel.keys];
	nextKeys[keyframeByIdIndex] = {
		...nextKeys[keyframeByIdIndex],
		time,
	};

	return normalizeDiscreteChannel({
		channel: {
			...channel,
			keys: nextKeys,
		},
	});
}
