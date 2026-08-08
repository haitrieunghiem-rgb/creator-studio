/**
 * Track and element command helpers for TimelineManager.
 */
import type { EditorCore } from "@v3/core";
import type {
	SceneTracks,
	TimelineElement,
	TimelineTrack,
	TrackType,
	RetimeConfig,
} from "@v3/timeline";
import { calculateTotalDuration } from "@v3/timeline";
import type {
	PlannedElementMove,
	PlannedTrackCreation,
} from "@v3/timeline/group-move";
import {
	AddTrackCommand,
	RemoveTrackCommand,
	ToggleTrackMuteCommand,
	ToggleTrackVisibilityCommand,
	InsertElementCommand,
	DeleteElementsCommand,
	SplitElementsCommand,
	MoveElementCommand,
	UpdateElementsCommand,
	ToggleSourceAudioSeparationCommand,
} from "@v3/commands/timeline";
import type { InsertElementParams } from "@v3/commands/timeline/element/insert-element";
import { lastFrameMediaTime, type MediaTime, ZERO_MEDIA_TIME } from "@v3/wasm";
import { findTrackIdForElement } from "./shared";

export function execAddTrack(
	editor: EditorCore,
	{ type, index }: { type: TrackType; index?: number },
): string {
	const command = new AddTrackCommand({ type, index });
	editor.command.execute({ command });
	return command.getTrackId();
}

export function execRemoveTrack(
	editor: EditorCore,
	{ trackId }: { trackId: string },
): void {
	const command = new RemoveTrackCommand(trackId);
	editor.command.execute({ command });
}

export function execInsertElement(
	editor: EditorCore,
	params: InsertElementParams,
): void {
	const command = new InsertElementCommand(params);
	editor.command.execute({ command });
}

export function execUpdateElementTrim(
	editor: EditorCore,
	updateElements: (args: {
		updates: Array<{
			trackId: string;
			elementId: string;
			patch: Partial<TimelineElement>;
		}>;
		pushHistory?: boolean;
	}) => void,
	{
		elementId,
		trimStart,
		trimEnd,
		startTime,
		duration,
		pushHistory = true,
	}: {
		elementId: string;
		trimStart: MediaTime;
		trimEnd: MediaTime;
		startTime?: MediaTime;
		duration?: MediaTime;
		pushHistory?: boolean;
	},
): void {
	const trackId = findTrackIdForElement({ editor, elementId });
	if (!trackId) {
		return;
	}

	const nextUpdates: Partial<TimelineElement> = {
		trimStart,
		trimEnd,
	};
	if (startTime !== undefined) {
		nextUpdates.startTime = startTime;
	}
	if (duration !== undefined) {
		nextUpdates.duration = duration;
	}

	updateElements({
		updates: [
			{
				trackId,
				elementId,
				patch: nextUpdates,
			},
		],
		pushHistory,
	});
}

export function execUpdateElementRetime(
	updateElements: (args: {
		updates: Array<{
			trackId: string;
			elementId: string;
			patch: Partial<TimelineElement>;
		}>;
		pushHistory?: boolean;
	}) => void,
	{
		trackId,
		elementId,
		retime,
		pushHistory = true,
	}: {
		trackId: string;
		elementId: string;
		retime?: RetimeConfig;
		pushHistory?: boolean;
	},
): void {
	updateElements({
		updates: [
			{
				trackId,
				elementId,
				patch: {
					retime,
				},
			},
		],
		pushHistory,
	});
}

export function execMoveElements(
	editor: EditorCore,
	{
		moves,
		createTracks,
	}: {
		moves: PlannedElementMove[];
		createTracks?: PlannedTrackCreation[];
	},
): void {
	if (moves.length === 0) {
		return;
	}

	const command = new MoveElementCommand({
		moves,
		createTracks,
	});
	editor.command.execute({ command });
}

export function execToggleTrackMute(
	editor: EditorCore,
	{ trackId }: { trackId: string },
): void {
	const command = new ToggleTrackMuteCommand(trackId);
	editor.command.execute({ command });
}

export function execToggleTrackVisibility(
	editor: EditorCore,
	{ trackId }: { trackId: string },
): void {
	const command = new ToggleTrackVisibilityCommand(trackId);
	editor.command.execute({ command });
}

export function execSplitElements(
	editor: EditorCore,
	{
		elements,
		splitTime,
		retainSide = "both",
	}: {
		elements: { trackId: string; elementId: string }[];
		splitTime: MediaTime;
		retainSide?: "both" | "left" | "right";
	},
): { trackId: string; elementId: string }[] {
	const command = new SplitElementsCommand({
		elements,
		splitTime,
		retainSide,
	});
	editor.command.execute({ command });
	return command.getRightSideElements();
}

export function getTotalDuration(editor: EditorCore): MediaTime {
	const activeScene = editor.scenes.getActiveSceneOrNull();
	if (!activeScene) {
		return ZERO_MEDIA_TIME;
	}

	return calculateTotalDuration({ tracks: activeScene.tracks });
}

export function getLastFrameTime(editor: EditorCore): MediaTime {
	const duration = getTotalDuration(editor);
	const fps = editor.project.getActiveOrNull()?.settings.fps;
	if (!fps || duration <= 0) return duration;
	return lastFrameMediaTime({ duration, fps });
}

export function execDeleteElements(
	editor: EditorCore,
	{
		elements,
	}: {
		elements: { trackId: string; elementId: string }[];
	},
): void {
	const command = new DeleteElementsCommand({ elements });
	editor.command.execute({ command });
}

export function execToggleSourceAudioSeparation(
	editor: EditorCore,
	{
		trackId,
		elementId,
	}: {
		trackId: string;
		elementId: string;
	},
): void {
	const command = new ToggleSourceAudioSeparationCommand({
		trackId,
		elementId,
	});
	editor.command.execute({ command });
}

export function execUpdateElements(
	editor: EditorCore,
	{
		updates,
		pushHistory = true,
	}: {
		updates: Array<{
			trackId: string;
			elementId: string;
			patch: Partial<TimelineElement>;
		}>;
		pushHistory?: boolean;
	},
): void {
	if (updates.length === 0) {
		return;
	}

	const command = new UpdateElementsCommand({
		updates,
	});
	if (pushHistory) {
		editor.command.execute({ command });
	} else {
		command.execute();
	}
}

export function execUpdateTracks(
	editor: EditorCore,
	{
		newTracks,
		clearPreview,
		notify,
	}: {
		newTracks: SceneTracks;
		clearPreview: () => void;
		notify: () => void;
	},
): void {
	clearPreview();
	editor.scenes.updateSceneTracks({ tracks: newTracks });
	notify();
}

export function getElementsWithTracks({
	getTrackById,
	elements,
}: {
	getTrackById: (args: { trackId: string }) => TimelineTrack | null;
	elements: { trackId: string; elementId: string }[];
}): Array<{ track: TimelineTrack; element: TimelineElement }> {
	const result: Array<{ track: TimelineTrack; element: TimelineElement }> =
		[];

	for (const { trackId, elementId } of elements) {
		const track = getTrackById({ trackId });
		const element = track?.elements.find(
			(trackElement) => trackElement.id === elementId,
		);

		if (track && element) {
			result.push({ track, element });
		}
	}

	return result;
}
