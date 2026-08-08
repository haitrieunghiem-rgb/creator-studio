import { useEffect, useState } from "react";
import { useEditor } from "@v3/editor/use-editor";
import { usePropertiesStore } from "@v3/components/editor/panels/properties/stores/properties-store";
import { hasElementEffects } from "@v3/timeline";
import { timelineThumbnailCache } from "@v3/services/timeline-thumbnail-cache/service";
import { MagicWand05Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@v3/compat/hugeicons";
import type {
	VideoElement,
	ImageElement,
	TimelineTrack,
} from "@v3/timeline";
import { getTrackHeight } from "../track-layout";
import { MediaElementHeader } from "./MediaElementHeader";
import { THUMBNAIL_ASPECT_RATIO } from "./types";

// ─── EffectsButton ────────────────────────────────────────────────────────────

export function EffectsButton({
	element,
	track,
}: {
	element: VideoElement | ImageElement;
	track: TimelineTrack;
}) {
	const editor = useEditor();
	const setActiveTab = usePropertiesStore((s) => s.setActiveTab);

	const handleClick = (event: React.MouseEvent) => {
		event.stopPropagation();
		editor.selection.setSelectedElements({
			elements: [{ trackId: track.id, elementId: element.id }],
		});
		setActiveTab({ elementType: element.type, tabId: "effects" });
	};

	return (
		<button
			type="button"
			className="studio-pressable flex shrink-0 justify-center text-white cursor-pointer"
			onMouseDown={(event) => event.stopPropagation()}
			onClick={handleClick}
		>
			<HugeiconsIcon icon={MagicWand05Icon} size={12} />
		</button>
	);
}

// ─── TiledMediaContent ────────────────────────────────────────────────────────

export function TiledMediaContent({
	element,
	track,
}: {
	element: VideoElement | ImageElement;
	track: TimelineTrack;
}) {
	const mediaAssets = useEditor((e) => e.media.getAssets());

	const mediaAsset = mediaAssets.find((asset) => asset.id === element.mediaId);
	const [lazyThumbUrl, setLazyThumbUrl] = useState<string | null>(null);

	useEffect(() => {
		setLazyThumbUrl(null);
		if (element.type !== "video" || mediaAsset?.thumbnailUrl || !mediaAsset?.url) {
			return;
		}
		let cancelled = false;
		void timelineThumbnailCache.get({
			sourceKey: `${mediaAsset.id}:${mediaAsset.url}`,
			url: mediaAsset.url,
		})
			.then((dataUrl) => {
				if (!cancelled) setLazyThumbUrl(dataUrl);
			})
			.catch(() => {
				/* preview vẫn chạy; clip chỉ thiếu filmstrip */
			});
		return () => {
			cancelled = true;
		};
	}, [element.type, mediaAsset?.id, mediaAsset?.thumbnailUrl, mediaAsset?.url]);

	const imageUrl =
		element.type === "video"
			? (mediaAsset?.thumbnailUrl ?? lazyThumbUrl ?? undefined)
			: (mediaAsset?.thumbnailUrl ?? mediaAsset?.url);

	if (!imageUrl) {
		return (
			<span className="text-foreground/80 truncate text-kb-xs">
				{element.name}
			</span>
		);
	}

	const trackHeight = getTrackHeight({ type: track.type });
	const tileWidth = trackHeight * THUMBNAIL_ASPECT_RATIO;

	return (
		<>
			<div
				className="absolute inset-0"
				style={{
					backgroundColor: "var(--muted)",
					backgroundImage: `url(${imageUrl})`,
					backgroundRepeat: "repeat-x",
					backgroundSize: `${tileWidth}px ${trackHeight}px`,
					backgroundPosition: "left center",
					pointerEvents: "none",
				}}
			/>
			<MediaElementHeader
				name={mediaAsset?.name}
				leading={
					hasElementEffects({ element }) ? (
						<EffectsButton element={element} track={track} />
					) : null
				}
				hasFade={true}
			/>
		</>
	);
}
