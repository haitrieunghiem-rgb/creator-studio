import Image from "@v3/compat/next-image";
import {
	Image02Icon,
	MusicNote03Icon,
	Video01Icon,
} from "@hugeicons/core-free-icons";
import type { MediaAsset } from "@v3/media/types";
import {
	MediaDurationBadge,
	MediaTypePlaceholder,
} from "./media-badges";

export function MediaPreview({
	item,
	variant = "grid",
}: {
	item: MediaAsset;
	variant?: "grid" | "compact";
}) {
	const shouldShowDurationBadge = variant === "grid";

	if (item.type === "image") {
		if (!item.url?.trim()) {
			return (
				<MediaTypePlaceholder
					icon={Image02Icon}
					label="Image"
					duration={item.duration}
					variant="muted"
				/>
			);
		}
		return (
			<div className="relative flex size-full items-center justify-center bg-secondary">
				<Image
					src={item.url}
					alt={item.name}
					fill
					sizes="100vw"
					className="object-cover"
					loading="lazy"
					unoptimized
				/>
			</div>
		);
	}

	if (item.type === "video") {
		if (item.thumbnailUrl) {
			return (
				<div className="relative size-full">
					<Image
						src={item.thumbnailUrl}
						alt={item.name}
						fill
						sizes="100vw"
						className="rounded object-cover"
						loading="lazy"
						unoptimized
					/>
					{shouldShowDurationBadge ? (
						<MediaDurationBadge duration={item.duration} />
					) : null}
				</div>
			);
		}

		if (item.url?.trim()) {
			return (
				<div className="relative size-full bg-black">
					<video
						src={item.url}
						className="size-full rounded object-cover"
						muted
						preload="metadata"
						playsInline
					/>
					{shouldShowDurationBadge ? (
						<MediaDurationBadge duration={item.duration} />
					) : null}
				</div>
			);
		}

		return (
			<MediaTypePlaceholder
				icon={Video01Icon}
				label="Video"
				duration={item.duration}
				variant="muted"
			/>
		);
	}

	if (item.type === "audio") {
		return (
			<MediaTypePlaceholder
				icon={MusicNote03Icon}
				label="Audio"
				duration={item.duration}
				variant="bordered"
			/>
		);
	}

	return (
		<MediaTypePlaceholder icon={Image02Icon} label="Unknown" variant="muted" />
	);
}
