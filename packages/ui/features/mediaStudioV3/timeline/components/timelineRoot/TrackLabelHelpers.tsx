
import type { ReactNode } from "react";
import type { TimelineTrack } from "@v3/timeline";
import type { ExpandedRow } from "../expanded-layout";
import { getPropertyLabel } from "../expanded-layout";
import { KEYFRAME_LANE_HEIGHT_PX } from "../layout";
import { cn } from "@v3/utils/ui";
import {
	MagicWand05Icon,
	MusicNote03Icon,
	TextIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@v3/compat/hugeicons";
import { OcShapesIcon, OcVideoIcon } from "@v3/components/icons";

// ─── TRACK_ICONS (JSX, must live in .tsx) ─────────────────────────────────────

export const TRACK_ICONS: Record<TimelineTrack["type"], ReactNode> = {
	video: <OcVideoIcon className="text-muted-foreground size-4 shrink-0" />,
	text: (
		<HugeiconsIcon
			icon={TextIcon}
			className="text-muted-foreground size-4 shrink-0"
		/>
	),
	audio: (
		<HugeiconsIcon
			icon={MusicNote03Icon}
			className="text-muted-foreground size-4 shrink-0"
		/>
	),
	graphic: <OcShapesIcon className="text-muted-foreground size-4 shrink-0" />,
	effect: (
		<HugeiconsIcon
			icon={MagicWand05Icon}
			className="text-muted-foreground size-4 shrink-0"
		/>
	),
};

// ─── TrackIcon ────────────────────────────────────────────────────────────────

export function TrackIcon({ track }: { track: TimelineTrack }) {
	return <>{TRACK_ICONS[track.type]}</>;
}

// ─── PropertyTree ─────────────────────────────────────────────────────────────

export function PropertyTree({ rows }: { rows: ExpandedRow[] }) {
	return (
		<div className="flex flex-col overflow-hidden">
			{rows.map((row) => (
				<div
					key={row.propertyPath}
					className={cn("flex shrink-0 items-center bg-secondary px-3")}
					style={{ height: `${KEYFRAME_LANE_HEIGHT_PX}px` }}
				>
					<span className="text-muted-foreground truncate text-kb-xs leading-[1.4]">
						{getPropertyLabel(row.propertyPath)}
					</span>
				</div>
			))}
		</div>
	);
}
