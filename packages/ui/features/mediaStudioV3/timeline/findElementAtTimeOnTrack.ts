import type { TimelineElement, TimelineTrack } from "@v3/timeline";
import type { MediaTime } from "@v3/wasm";

/** Clip trên track bao phủ thời điểm `time` (playhead). */
export function findElementAtTimeOnTrack({
	track,
	time,
}: {
	track: TimelineTrack;
	time: MediaTime;
}): TimelineElement | null {
	for (const element of track.elements) {
		if (element.startTime <= time && time < element.startTime + element.duration) {
			return element;
		}
	}
	return null;
}
