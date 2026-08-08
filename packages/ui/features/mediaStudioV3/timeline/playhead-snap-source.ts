import type { SnapPoint } from "@v3/timeline/snapping";
import type { MediaTime } from "@v3/wasm";

export function getPlayheadSnapPoints({
	playheadTime,
}: {
	playheadTime: MediaTime;
}): SnapPoint[] {
	return [{ time: playheadTime, type: "playhead" }];
}
