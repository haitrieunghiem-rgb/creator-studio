import { Image02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@v3/compat/hugeicons";
import { cn } from "@v3/utils/ui";

export function formatDuration({ duration }: { duration: number }) {
	const min = Math.floor(duration / 60);
	const sec = Math.floor(duration % 60);
	return `${min}:${sec.toString().padStart(2, "0")}`;
}

export function MediaDurationBadge({ duration }: { duration?: number }) {
	if (!duration) return null;

	return (
		<div className="absolute right-1 bottom-1 rounded-sm border border-border bg-secondary px-1 text-kb-xs font-medium text-secondary-foreground">
			{formatDuration({ duration })}
		</div>
	);
}

export function MediaDurationLabel({ duration }: { duration?: number }) {
	if (!duration) return null;

	return (
		<span className="text-kb-xs text-muted-foreground">
			{formatDuration({ duration })}
		</span>
	);
}

export function MediaTypePlaceholder({
	icon,
	label,
	duration,
	variant,
}: {
	icon: IconSvgElement;
	label: string;
	duration?: number;
	variant: "muted" | "bordered";
}) {
	const iconClassName = cn("size-6", variant === "bordered" && "mb-1");

	return (
		<div
			className={cn(
				"text-muted-foreground flex size-full flex-col items-center justify-center rounded",
				variant === "muted" ? "studio-media-thumb" : "studio-media-thumb",
			)}
		>
			<HugeiconsIcon icon={icon} className={iconClassName} />
			<span className="text-kb-xs">{label}</span>
			<MediaDurationLabel duration={duration} />
		</div>
	);
}

export { Image02Icon };
