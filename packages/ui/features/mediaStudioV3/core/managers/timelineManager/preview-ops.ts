/**
 * Preview overlay state transitions for TimelineManager.
 */
import type { EditorCore } from "@v3/core";
import type { SceneTracks, TimelineElement } from "@v3/timeline";
import { TracksSnapshotCommand } from "@v3/commands/timeline";
import { applyPreviewOverlay } from "./preview-helpers";

export interface PreviewOverlayState {
	previewOverlay: Map<string, Partial<TimelineElement>>;
	previewTracks: SceneTracks | null;
}

export function isPreviewActive(state: PreviewOverlayState): boolean {
	return state.previewOverlay.size > 0;
}

export function execPreviewElements(
	editor: EditorCore,
	state: PreviewOverlayState,
	notify: () => void,
	{
		updates,
	}: {
		updates: readonly {
			trackId: string;
			elementId: string;
			updates: Partial<TimelineElement>;
		}[];
	},
): void {
	let changedOverlayCount = 0;
	for (const { elementId, updates: elementUpdates } of updates) {
		const existingOverlay = state.previewOverlay.get(elementId);
		const changed = Object.entries(elementUpdates).some(([key, value]) => {
			return !Object.is(
				existingOverlay?.[key as keyof TimelineElement],
				value,
			);
		});
		if (changed) {
			changedOverlayCount += 1;
			const mergedOverlay = {
				...existingOverlay,
				...elementUpdates,
			} as Partial<TimelineElement>;
			state.previewOverlay.set(elementId, mergedOverlay);
		}
	}
	const committedTracks = editor.scenes.getActiveSceneOrNull()?.tracks;
	if (!committedTracks) {
		return;
	}
	if (changedOverlayCount === 0) {
		return;
	}
	state.previewTracks = applyPreviewOverlay(
		state.previewOverlay,
		committedTracks,
	);
	notify();
}

export function execCommitPreview(
	editor: EditorCore,
	state: PreviewOverlayState,
	updateTracks: (tracks: SceneTracks) => void,
): void {
	if (state.previewOverlay.size === 0) return;
	const committedTracks = editor.scenes.getActiveSceneOrNull()?.tracks;
	if (!committedTracks) {
		return;
	}
	const afterTracks =
		state.previewTracks ??
		applyPreviewOverlay(state.previewOverlay, committedTracks);
	const command = new TracksSnapshotCommand({
		before: committedTracks,
		after: afterTracks,
	});
	editor.command.push({ command });
	state.previewOverlay.clear();
	state.previewTracks = null;
	updateTracks(afterTracks);
}

export function execDiscardPreview(
	state: PreviewOverlayState,
	notify: () => void,
): void {
	if (state.previewOverlay.size === 0) return;
	state.previewOverlay.clear();
	state.previewTracks = null;
	notify();
}

export function getPreviewTracks(
	editor: EditorCore,
	state: PreviewOverlayState,
): SceneTracks | null {
	return (
		state.previewTracks ??
		editor.scenes.getActiveSceneOrNull()?.tracks ??
		null
	);
}

export function clearPreviewState(state: PreviewOverlayState): void {
	state.previewOverlay.clear();
	state.previewTracks = null;
}
