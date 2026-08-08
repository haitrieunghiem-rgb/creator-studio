/**
 * Audio graph build — context, sinks, buffer decode/prepare.
 */
import { createAudioContext } from "@v3/media/audio";
import { createAudioMasteringChain } from "@v3/media/audio-mastering";
import { hasAnimatedVolume } from "@v3/timeline/audio-state";
import { clampRetimeRate, shouldMaintainPitch } from "@v3/retime/rate";
import { renderRetimedBuffer } from "@v3/retime";
import type { AudioClipSource } from "@v3/media/audio";
import {
	ALL_FORMATS,
	AudioBufferSink,
	BlobSource,
	Input,
} from "mediabunny";
import type { AudioManagerState } from "./state";
import {
	buildPreparedClipCacheKey,
	decodeClipAudioBuffer,
	hasCurveRetime,
} from "./helpers";

export function ensureAudioContext(
	state: AudioManagerState,
): AudioContext | null {
	if (state.audioContext) return state.audioContext;
	if (typeof window === "undefined") return null;

	state.audioContext = createAudioContext();
	const { input } = createAudioMasteringChain({
		audioContext: state.audioContext,
		destination: state.audioContext.destination,
	});
	state.masterGain = input;
	state.masterGain.gain.value = state.lastVolume;
	return state.audioContext;
}

export function disposeSinks(state: AudioManagerState): void {
	for (const iterator of state.clipIterators.values()) {
		void iterator.return();
	}
	state.clipIterators.clear();
	state.activeClipIds.clear();

	for (const input of state.inputs.values()) {
		input.dispose();
	}
	state.inputs.clear();
	state.sinks.clear();
}

export function shouldUsePreparedClipBuffer({
	clip,
}: {
	clip: AudioClipSource;
}): boolean {
	return (
		hasCurveRetime({ clip }) ||
		hasAnimatedVolume({ element: clip.timelineElement }) ||
		shouldMaintainPitch({
			rate: clip.retime?.rate ?? 1,
			maintainPitch: clip.retime?.maintainPitch,
		})
	);
}

export async function getPreparedClipBuffer(
	state: AudioManagerState,
	{ clip }: { clip: AudioClipSource },
): Promise<AudioBuffer | null> {
	const cacheKey = buildPreparedClipCacheKey({ clip });
	const existing = state.preparedClipBuffers.get(cacheKey);
	if (existing) {
		return existing;
	}

	const promise = (async () => {
		const audioContext = ensureAudioContext(state);
		if (!audioContext) {
			return null;
		}

		const decodedBuffer = await getDecodedBuffer(state, { clip });
		if (!decodedBuffer) {
			return null;
		}

		return await renderRetimedBuffer({
			audioContext,
			sourceBuffer: decodedBuffer,
			trimStart: clip.trimStart,
			clipDuration: clip.duration,
			retime: clip.retime,
			maintainPitch: clip.retime?.maintainPitch === true,
		});
	})();

	state.preparedClipBuffers.set(cacheKey, promise);
	return promise;
}

export async function getDecodedBuffer(
	state: AudioManagerState,
	{ clip }: { clip: AudioClipSource },
): Promise<AudioBuffer | null> {
	const existing = state.decodedBuffers.get(clip.sourceKey);
	if (existing) {
		return existing;
	}

	const promise = decodeClipBuffer(state, { clip });
	state.decodedBuffers.set(clip.sourceKey, promise);
	return promise;
}

export async function decodeClipBuffer(
	state: AudioManagerState,
	{ clip }: { clip: AudioClipSource },
): Promise<AudioBuffer | null> {
	const audioContext = ensureAudioContext(state);
	if (!audioContext) return null;
	return decodeClipAudioBuffer({ audioContext, clip });
}

export async function getAudioSink(
	state: AudioManagerState,
	{ clip }: { clip: AudioClipSource },
): Promise<AudioBufferSink | null> {
	const existingSink = state.sinks.get(clip.sourceKey);
	if (existingSink) return existingSink;

	if (!clip.file || clip.file.size === 0) return null;

	try {
		const input = new Input({
			source: new BlobSource(clip.file),
			formats: ALL_FORMATS,
		});
		const audioTrack = await input.getPrimaryAudioTrack();
		if (!audioTrack) {
			input.dispose();
			return null;
		}

		const sink = new AudioBufferSink(audioTrack);
		state.inputs.set(clip.sourceKey, input);
		state.sinks.set(clip.sourceKey, sink);
		return sink;
	} catch (error) {
		console.warn("Failed to initialize audio sink:", error);
		return null;
	}
}

export function connectClipNodes({
	audioContext,
	clip,
	buffer,
	masterGain,
}: {
	audioContext: AudioContext;
	clip: AudioClipSource;
	buffer: AudioBuffer;
	masterGain: GainNode | null;
}): { node: AudioBufferSourceNode; clipGain: GainNode } {
	const node = audioContext.createBufferSource();
	node.buffer = buffer;
	if (clip.retime) {
		node.playbackRate.value = clampRetimeRate({ rate: clip.retime.rate });
	}
	const clipGain = audioContext.createGain();
	clipGain.gain.value = clip.volume;
	node.connect(clipGain);
	clipGain.connect(masterGain ?? audioContext.destination);
	return { node, clipGain };
}

export function invalidateClipCaches(state: AudioManagerState): void {
	disposeSinks(state);
	state.preparedClipBuffers.clear();
	state.decodedBuffers.clear();
}
