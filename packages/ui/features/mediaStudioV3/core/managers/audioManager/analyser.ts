/**
 * Playback change monitoring — volume/gain + timeline invalidation.
 */
import type { EditorCore } from "@v3/core";
import { TICKS_PER_SECOND } from "@v3/wasm";
import type { AudioManagerState } from "./state";
import { invalidateClipCaches } from "./graph-build";
import { scheduleUpcomingClips, startPlayback, stopPlayback } from "./playback";

export function updateGain(state: AudioManagerState): void {
	if (!state.masterGain) return;
	state.masterGain.gain.value = state.lastVolume;
}

export function handlePlaybackChange(
	state: AudioManagerState,
	editor: EditorCore,
): void {
	const isPlaying = editor.playback.getIsPlaying();
	const volume = editor.playback.getVolume();

	if (volume !== state.lastVolume) {
		state.lastVolume = volume;
		updateGain(state);
	}

	if (isPlaying !== state.lastIsPlaying) {
		state.lastIsPlaying = isPlaying;
		if (isPlaying) {
			void startPlayback(state, editor, {
				time: editor.playback.getCurrentTime() / TICKS_PER_SECOND,
			});
		} else {
			stopPlayback(state);
		}
	}
}

export function handleTimelineChange(
	state: AudioManagerState,
	editor: EditorCore,
): void {
	invalidateClipCaches(state);

	if (!editor.playback.getIsPlaying()) return;

	void startPlayback(state, editor, {
		time: editor.playback.getCurrentTime() / TICKS_PER_SECOND,
	});
}

export function restartSchedulerWithInterval(
	state: AudioManagerState,
	editor: EditorCore,
	isActive: boolean,
): void {
	state.scheduleIntervalMs = isActive ? 500 : 2000;
	if (state.scheduleTimer !== null) {
		if (typeof window !== "undefined") {
			window.clearInterval(state.scheduleTimer);
			state.scheduleTimer = window.setInterval(() => {
				scheduleUpcomingClips(state, editor);
			}, state.scheduleIntervalMs);
		}
	}
}
