import type { EditorCore } from "@v3/core";
import { isStudioActive, subscribeFocus } from "../../lifecycle/focusBridge";
import { disposeSinks } from "./audioManager/graph-build";
import {
	handlePlaybackChange,
	handleTimelineChange,
	restartSchedulerWithInterval,
} from "./audioManager/analyser";
import { handleSeek, stopPlayback } from "./audioManager/playback";
import { createInitialAudioState, type AudioManagerState } from "./audioManager/state";

export class AudioManager {
	private state: AudioManagerState;
	private focusUnsubscribe: (() => void) | null = null;
	private unsubscribers: Array<() => void> = [];

	constructor(private editor: EditorCore) {
		this.state = createInitialAudioState({
			volume: this.editor.playback.getVolume(),
			scheduleIntervalMs: isStudioActive() ? 500 : 2000,
		});

		this.unsubscribers.push(
			this.editor.playback.subscribe(this.handlePlaybackChange),
			this.editor.timeline.subscribe(this.handleTimelineChange),
			this.editor.media.subscribe(this.handleTimelineChange),
			this.editor.playback.onSeek(this.handleSeek),
		);

		this.focusUnsubscribe = subscribeFocus((isActive) => {
			restartSchedulerWithInterval(this.state, this.editor, isActive);
		});
	}

	dispose(): void {
		stopPlayback(this.state);
		this.focusUnsubscribe?.();
		this.focusUnsubscribe = null;
		for (const unsub of this.unsubscribers) {
			unsub();
		}
		this.unsubscribers = [];
		disposeSinks(this.state);
		this.state.preparedClipBuffers.clear();
		this.state.decodedBuffers.clear();
		if (this.state.audioContext) {
			void this.state.audioContext.close();
			this.state.audioContext = null;
			this.state.masterGain = null;
		}
	}

	private handlePlaybackChange = (): void => {
		handlePlaybackChange(this.state, this.editor);
	};

	private handleSeek = (time: number): void => {
		handleSeek(this.state, this.editor, time);
	};

	private handleTimelineChange = (): void => {
		handleTimelineChange(this.state, this.editor);
	};
}
