/**
 * Playback scheduling — start/stop, clip iterators, prepared buffers.
 */
import type { EditorCore } from "@v3/core";
import { TICKS_PER_SECOND } from "@v3/wasm";
import { collectAudioClips } from "@v3/media/audio";
import type { AudioClipSource } from "@v3/media/audio";
import {
	getClipTimeAtSourceTime,
	getSourceTimeAtClipTime,
} from "@v3/retime";
import type { AudioManagerState } from "./state";
import {
	connectClipNodes,
	ensureAudioContext,
	getAudioSink,
	getPreparedClipBuffer,
	shouldUsePreparedClipBuffer,
} from "./graph-build";
import { scheduleClipGainAutomation } from "./helpers";

export function getPlaybackTime(state: AudioManagerState): number {
	if (!state.audioContext) return state.playbackStartTime;
	const elapsed =
		state.audioContext.currentTime - state.playbackStartContextTime;
	return state.playbackStartTime + elapsed;
}

export function stopPlayback(state: AudioManagerState): void {
	if (state.scheduleTimer && typeof window !== "undefined") {
		window.clearInterval(state.scheduleTimer);
	}
	state.scheduleTimer = null;

	for (const iterator of state.clipIterators.values()) {
		void iterator.return();
	}
	state.clipIterators.clear();
	state.activeClipIds.clear();

	for (const source of state.queuedSources) {
		try {
			source.stop();
		} catch (e) {
			// source.stop() throw nếu source đã stop trước đó (Web Audio spec) — vô hại, vẫn disconnect.
			console.debug('[AudioManager] source.stop() bỏ qua:', e);
		}
		source.disconnect();
	}
	state.queuedSources.clear();
}

export async function startPlayback(
	state: AudioManagerState,
	editor: EditorCore,
	{ time }: { time: number },
): Promise<void> {
	const audioContext = ensureAudioContext(state);
	if (!audioContext) return;

	stopPlayback(state);
	state.playbackSessionId++;
	state.playbackLatencyCompensationSeconds = 0;

	const tracks = editor.scenes.getActiveScene().tracks;
	const mediaAssets = editor.media.getAssets();
	const duration = editor.timeline.getTotalDuration();

	if (duration <= 0) return;

	if (audioContext.state === "suspended") {
		await audioContext.resume();
	}

	state.clips = await collectAudioClips({ tracks, mediaAssets });
	if (!editor.playback.getIsPlaying()) return;

	state.playbackStartTime = time;
	state.playbackStartContextTime = audioContext.currentTime;

	scheduleUpcomingClips(state, editor);

	if (typeof window !== "undefined") {
		state.scheduleTimer = window.setInterval(() => {
			scheduleUpcomingClips(state, editor);
		}, state.scheduleIntervalMs);
	}
}

export function scheduleUpcomingClips(
	state: AudioManagerState,
	editor: EditorCore,
): void {
	if (!editor.playback.getIsPlaying()) return;

	const currentTime = getPlaybackTime(state);
	const windowEnd = currentTime + state.lookaheadSeconds;

	for (const clip of state.clips) {
		if (clip.muted) continue;
		if (state.activeClipIds.has(clip.id)) continue;

		const clipEnd = clip.startTime + clip.duration;
		if (clipEnd <= currentTime) continue;
		if (clip.startTime > windowEnd) continue;

		state.activeClipIds.add(clip.id);
		if (shouldUsePreparedClipBuffer({ clip })) {
			void schedulePreparedClip({
				state,
				editor,
				clip,
				startTime: currentTime,
				sessionId: state.playbackSessionId,
			});
		} else {
			void runClipIterator({
				state,
				editor,
				clip,
				startTime: currentTime,
				sessionId: state.playbackSessionId,
			});
		}
	}
}

async function runClipIterator({
	state,
	editor,
	clip,
	startTime,
	sessionId,
}: {
	state: AudioManagerState;
	editor: EditorCore;
	clip: AudioClipSource;
	startTime: number;
	sessionId: number;
}): Promise<void> {
	const audioContext = ensureAudioContext(state);
	if (!audioContext) return;

	const sink = await getAudioSink(state, { clip });
	if (!sink || !editor.playback.getIsPlaying()) return;
	if (sessionId !== state.playbackSessionId) return;

	const clipStart = clip.startTime;
	const clipEnd = clip.startTime + clip.duration;
	const playbackTimeAfterSinkReady = getPlaybackTime(state);
	const iteratorStartTime = Math.max(
		startTime,
		clipStart,
		playbackTimeAfterSinkReady,
	);
	if (iteratorStartTime >= clipEnd) {
		return;
	}
	const sourceStartTime =
		clip.trimStart +
		getSourceTimeAtClipTime({
			clipTime: iteratorStartTime - clip.startTime,
			retime: clip.retime,
		});

	const iterator = sink.buffers(sourceStartTime);
	state.clipIterators.set(clip.id, iterator);
	let consecutiveDroppedBufferCount = 0;

	for await (const { buffer, timestamp } of iterator) {
		if (!editor.playback.getIsPlaying()) return;
		if (sessionId !== state.playbackSessionId) return;

		const timelineTime =
			clip.startTime +
			getClipTimeAtSourceTime({
				sourceTime: timestamp - clip.trimStart,
				retime: clip.retime,
			});
		if (timelineTime >= clipEnd) break;

		const { node, clipGain } = connectClipNodes({
			audioContext,
			clip,
			buffer,
			masterGain: state.masterGain,
		});

		const startTimestamp =
			state.playbackStartContextTime +
			state.playbackLatencyCompensationSeconds +
			(timelineTime - state.playbackStartTime);

		if (startTimestamp >= audioContext.currentTime) {
			node.start(startTimestamp);
			consecutiveDroppedBufferCount = 0;
		} else {
			const offset = audioContext.currentTime - startTimestamp;
			if (offset < buffer.duration) {
				node.start(audioContext.currentTime, offset);
				consecutiveDroppedBufferCount = 0;
			} else {
				consecutiveDroppedBufferCount += 1;
				if (consecutiveDroppedBufferCount >= 5) {
					const nextCompensationSeconds = Math.max(
						state.playbackLatencyCompensationSeconds,
						Math.min(0.25, offset + 0.01),
					);
					if (
						nextCompensationSeconds >
						state.playbackLatencyCompensationSeconds + 0.001
					) {
						state.playbackLatencyCompensationSeconds = nextCompensationSeconds;
					}
					const resyncStartTime = getPlaybackTime(state);
					state.clipIterators.delete(clip.id);
					void runClipIterator({
						state,
						editor,
						clip,
						startTime: resyncStartTime,
						sessionId,
					});
					return;
				}
				continue;
			}
		}

		state.queuedSources.add(node);
		node.addEventListener("ended", () => {
			node.disconnect();
			clipGain.disconnect();
			state.queuedSources.delete(node);
		});

		const aheadTime = timelineTime - getPlaybackTime(state);
		if (aheadTime >= 1) {
			await waitUntilCaughtUp({ state, editor, timelineTime, targetAhead: 1 });
			if (sessionId !== state.playbackSessionId) return;
		}
	}

	state.clipIterators.delete(clip.id);
}

async function schedulePreparedClip({
	state,
	editor,
	clip,
	startTime,
	sessionId,
}: {
	state: AudioManagerState;
	editor: EditorCore;
	clip: AudioClipSource;
	startTime: number;
	sessionId: number;
}): Promise<void> {
	const audioContext = ensureAudioContext(state);
	if (!audioContext) return;

	const buffer = await getPreparedClipBuffer(state, { clip });
	if (!buffer || !editor.playback.getIsPlaying()) return;
	if (sessionId !== state.playbackSessionId) return;

	const clipStart = clip.startTime;
	const clipEnd = clip.startTime + clip.duration;
	const playbackTimeAfterReady = getPlaybackTime(state);
	const effectiveStartTime = Math.max(
		startTime,
		clipStart,
		playbackTimeAfterReady,
	);
	if (effectiveStartTime >= clipEnd) {
		return;
	}

	const { node, clipGain } = connectClipNodes({
		audioContext,
		clip,
		buffer,
		masterGain: state.masterGain,
	});

	const startTimestamp =
		state.playbackStartContextTime +
		state.playbackLatencyCompensationSeconds +
		(effectiveStartTime - state.playbackStartTime);
	const clipOffset = effectiveStartTime - clipStart;
	let actualStartTimestamp = startTimestamp;
	let actualClipOffset = clipOffset;

	if (startTimestamp >= audioContext.currentTime) {
		node.start(startTimestamp, clipOffset);
	} else {
		const lateOffset = audioContext.currentTime - startTimestamp;
		actualStartTimestamp = audioContext.currentTime;
		actualClipOffset = clipOffset + lateOffset;
		node.start(actualStartTimestamp, actualClipOffset);
	}

	scheduleClipGainAutomation({
		audioContext,
		clip,
		clipGain,
		startTimestamp: actualStartTimestamp,
		startLocalTime: actualClipOffset,
	});

	state.queuedSources.add(node);
	node.addEventListener("ended", () => {
		node.disconnect();
		clipGain.disconnect();
		state.queuedSources.delete(node);
	});
}

function waitUntilCaughtUp({
	state,
	editor,
	timelineTime,
	targetAhead,
}: {
	state: AudioManagerState;
	editor: EditorCore;
	timelineTime: number;
	targetAhead: number;
}): Promise<void> {
	return new Promise((resolve) => {
		const checkInterval = setInterval(() => {
			if (!editor.playback.getIsPlaying()) {
				clearInterval(checkInterval);
				resolve();
				return;
			}

			const playbackTime = getPlaybackTime(state);
			if (timelineTime - playbackTime < targetAhead) {
				clearInterval(checkInterval);
				resolve();
			}
		}, 100);
	});
}

export function handleSeek(
	state: AudioManagerState,
	editor: EditorCore,
	time: number,
): void {
	if (editor.playback.getIsScrubbing()) {
		stopPlayback(state);
		return;
	}

	if (editor.playback.getIsPlaying()) {
		void startPlayback(state, editor, { time: time / TICKS_PER_SECOND });
		return;
	}

	stopPlayback(state);
}
