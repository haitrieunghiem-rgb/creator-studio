/**
 * Pure helpers for preview overlay logic.
 * Extracted from TimelineManager to keep the class file smaller.
 * No `this` usage — all state is passed as explicit arguments.
 */
import type { SceneTracks, TimelineTrack, TimelineElement } from "@v3/timeline";

/**
 * Applies an in-memory preview overlay on top of committed tracks,
 * returning new SceneTracks where overlaid elements carry the merged data.
 * Pure function — does not mutate its arguments.
 */
export function applyPreviewOverlay(
	overlay: Map<string, Partial<TimelineElement>>,
	tracks: SceneTracks,
): SceneTracks {
	if (overlay.size === 0) return tracks;

	const applyTrackOverlay = <TTrack extends TimelineTrack>(
		track: TTrack,
	): TTrack => {
		const hasOverlay = track.elements.some((element) =>
			overlay.has(element.id),
		);
		if (!hasOverlay) {
			return track;
		}

		const nextElements = track.elements.map((element) => {
			const elementOverlay = overlay.get(element.id);
			if (!elementOverlay) return element;

			const merged = { ...element, ...elementOverlay } as TimelineElement;
			if (
				elementOverlay.params &&
				"params" in element &&
				element.params &&
				typeof element.params === "object"
			) {
				merged.params = {
					...element.params,
					...elementOverlay.params,
				} as TimelineElement["params"];
			}
			return merged;
		});

		return { ...track, elements: nextElements } as TTrack;
	};

	return {
		overlay: tracks.overlay.map((track) => applyTrackOverlay(track)),
		main: applyTrackOverlay(tracks.main),
		audio: tracks.audio.map((track) => applyTrackOverlay(track)),
	};
}
