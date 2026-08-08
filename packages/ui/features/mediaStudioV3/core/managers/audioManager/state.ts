/**
 * Mutable playback state shared across audio manager sub-modules.
 */
import type { AudioClipSource } from "@v3/media/audio";
import type { AudioBufferSink, Input } from "mediabunny";

export interface AudioManagerState {
	audioContext: AudioContext | null;
	masterGain: GainNode | null;
	playbackStartTime: number;
	playbackStartContextTime: number;
	scheduleTimer: number | null;
	lookaheadSeconds: number;
	scheduleIntervalMs: number;
	clips: AudioClipSource[];
	sinks: Map<string, AudioBufferSink>;
	inputs: Map<string, Input>;
	activeClipIds: Set<string>;
	clipIterators: Map<string, AsyncGenerator<import("mediabunny").WrappedAudioBuffer, void, unknown>>;
	queuedSources: Set<AudioBufferSourceNode>;
	preparedClipBuffers: Map<string, Promise<AudioBuffer | null>>;
	decodedBuffers: Map<string, Promise<AudioBuffer | null>>;
	playbackSessionId: number;
	lastIsPlaying: boolean;
	lastVolume: number;
	playbackLatencyCompensationSeconds: number;
}

export function createInitialAudioState({
	volume,
	scheduleIntervalMs,
}: {
	volume: number;
	scheduleIntervalMs: number;
}): AudioManagerState {
	return {
		audioContext: null,
		masterGain: null,
		playbackStartTime: 0,
		playbackStartContextTime: 0,
		scheduleTimer: null,
		lookaheadSeconds: 2,
		scheduleIntervalMs,
		clips: [],
		sinks: new Map(),
		inputs: new Map(),
		activeClipIds: new Set(),
		clipIterators: new Map(),
		queuedSources: new Set(),
		preparedClipBuffers: new Map(),
		decodedBuffers: new Map(),
		playbackSessionId: 0,
		lastIsPlaying: false,
		lastVolume: volume,
		playbackLatencyCompensationSeconds: 0,
	};
}
