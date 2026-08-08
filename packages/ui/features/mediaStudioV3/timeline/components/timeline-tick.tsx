
import { memo } from "react";
import type { FrameRate } from "opencut-wasm";
import { timelineTimeToSnappedPixels } from "@v3/timeline";
import { formatRulerLabel } from "@v3/timeline/ruler-utils";

interface TimelineTickProps {
	time: number;
	timeInSeconds: number;
	zoomLevel: number;
	fps: FrameRate;
	showLabel: boolean;
}

// Props toàn nguyên thủy → React.memo bỏ qua re-render khi scroll mà tick không đổi.
function TimelineTickImpl({
	time,
	timeInSeconds,
	zoomLevel,
	fps,
	showLabel,
}: TimelineTickProps) {
	const leftPosition = timelineTimeToSnappedPixels({ time, zoomLevel });

	if (showLabel) {
		const label = formatRulerLabel({ timeInSeconds, fps });
		if (label) {
			return (
				<span
					className="text-muted-foreground/85 absolute top-1 select-none text-kb-xs leading-none"
					style={{ left: `${leftPosition}px` }}
				>
					{label}
				</span>
			);
		}
	}

	return (
		<div
			className="border-muted-foreground/25 absolute top-1.5 h-1.5 border-l"
			style={{ left: `${leftPosition}px` }}
		/>
	);
}

export const TimelineTick = memo(TimelineTickImpl);
