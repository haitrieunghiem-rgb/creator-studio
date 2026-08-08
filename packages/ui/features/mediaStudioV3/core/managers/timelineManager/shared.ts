/**
 * Shared timeline lookup helpers — no class state.
 */
import type { EditorCore } from "@v3/core";
import type { TimelineElement, TimelineTrack } from "@v3/timeline";
import { findTrackInSceneTracks } from "@v3/timeline/track-element-update";

export function getTrackById({
	editor,
	trackId,
}: {
	editor: EditorCore;
	trackId: string;
}): TimelineTrack | null {
	const activeScene = editor.scenes.getActiveSceneOrNull();
	if (!activeScene) {
		return null;
	}

	return findTrackInSceneTracks({ tracks: activeScene.tracks, trackId });
}

export function getElementByRef({
	editor,
	trackId,
	elementId,
}: {
	editor: EditorCore;
	trackId: string;
	elementId: string;
}): TimelineElement | undefined {
	return getTrackById({ editor, trackId })?.elements.find(
		(element) => element.id === elementId,
	);
}

export function findTrackIdForElement({
	editor,
	elementId,
}: {
	editor: EditorCore;
	elementId: string;
}): string | null {
	const activeScene = editor.scenes.getActiveSceneOrNull();
	if (!activeScene) {
		return null;
	}

	if (
		activeScene.tracks.main.elements.some((element) => element.id === elementId)
	) {
		return activeScene.tracks.main.id;
	}

	for (const track of activeScene.tracks.overlay) {
		if (track.elements.some((element) => element.id === elementId)) {
			return track.id;
		}
	}

	for (const track of activeScene.tracks.audio) {
		if (track.elements.some((element) => element.id === elementId)) {
			return track.id;
		}
	}

	return null;
}
