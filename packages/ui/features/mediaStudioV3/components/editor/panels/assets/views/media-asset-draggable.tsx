import { DraggableItem } from "@v3/components/editor/panels/assets/draggable-item";
import { useEditor } from "@v3/editor/use-editor";
import type { MediaAsset } from "@v3/media/types";
import { MASKABLE_ELEMENT_TYPES } from "@v3/timeline";
import { DEFAULT_NEW_ELEMENT_DURATION } from "@v3/timeline/creation";
import { buildElementFromMedia, buildLibraryAudioElement } from "@v3/timeline/element-utils";
import { mediaTimeFromSeconds, type MediaTime } from "@v3/wasm";

export function MediaAssetDraggable({
	item,
	preview,
	variant,
	isRounded,
	containerClassName,
}: {
	item: MediaAsset;
	preview: React.ReactNode;
	variant: "card" | "compact";
	isRounded?: boolean;
	containerClassName?: string;
}) {
	const editor = useEditor();

	const addElementAtTime = ({
		asset,
		startTime,
	}: {
		asset: MediaAsset;
		startTime: MediaTime;
	}) => {
		const element = buildTimelineElementFromMediaAsset({ asset, startTime });
		editor.timeline.insertElement({
			element,
			placement: { mode: "auto" },
		});
	};

	return (
		<DraggableItem
			name={item.name}
			preview={preview}
			dragData={{
				id: item.id,
				type: "media",
				mediaType: item.type,
				name: item.name,
				...(item.type !== "audio" && {
					targetElementTypes: [...MASKABLE_ELEMENT_TYPES],
				}),
			}}
			shouldShowPlusOnDrag={false}
			onAddToTimeline={({ currentTime }) =>
				addElementAtTime({ asset: item, startTime: currentTime })
			}
			variant={variant}
			isRounded={isRounded}
			containerClassName={containerClassName}
		/>
	);
}

export function buildTimelineElementFromMediaAsset({
	asset,
	startTime,
}: {
	asset: MediaAsset;
	startTime: MediaTime;
}) {
	const duration =
		asset.duration != null
			? mediaTimeFromSeconds({ seconds: asset.duration })
			: DEFAULT_NEW_ELEMENT_DURATION;

	return asset.type === "audio" && asset.ephemeral && asset.url
		? buildLibraryAudioElement({
				sourceUrl: asset.url,
				name: asset.name,
				duration,
				startTime,
			})
		: buildElementFromMedia({
				mediaId: asset.id,
				mediaType: asset.type,
				name: asset.name,
				duration,
				startTime,
			});
}
