import type { IconSvgElement } from "@hugeicons/react";
import { HugeiconsIcon } from "@v3/compat/hugeicons";
import { cn } from "@v3/utils/ui";

export type TimelineTrackToggleKind = "mute" | "visibility";

const KIND_CLASS: Record<TimelineTrackToggleKind, { on: string; off: string }> = {
	mute: {
		on: "studio-track-toggle--mute-on",
		off: "studio-track-toggle--mute-off",
	},
	visibility: {
		on: "studio-track-toggle--view-on",
		off: "studio-track-toggle--view-off",
	},
};

export function TimelineTrackToggleButton({
	kind,
	isOff,
	icons,
	onClick,
	titleOn,
	titleOff,
}: {
	kind: TimelineTrackToggleKind;
	isOff: boolean;
	icons: { on: IconSvgElement; off: IconSvgElement };
	onClick: () => void;
	titleOn?: string;
	titleOff?: string;
}) {
	const title = isOff ? titleOff : titleOn;
	return (
		<button
			type="button"
			className={cn(
				"studio-pressable studio-track-toggle",
				isOff ? KIND_CLASS[kind].off : KIND_CLASS[kind].on,
			)}
			onClick={(e) => {
				e.stopPropagation();
				onClick();
			}}
			title={title}
			aria-label={title}
			aria-pressed={isOff}
		>
			<HugeiconsIcon
				icon={isOff ? icons.off : icons.on}
				className="studio-track-toggle__icon size-3.5"
			/>
		</button>
	);
}
