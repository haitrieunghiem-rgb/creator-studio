import Image from "@v3/compat/next-image";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { DraggableItem } from "@v3/components/editor/panels/assets/draggable-item";
import { Spinner } from "@v3/components/ui/spinner";
import { useEditor } from "@v3/editor/use-editor";
import {
	resolveStickerIntrinsicSize,
	type StickerItem as StickerData,
} from "@v3/stickers";
import { parseShapeStickerId } from "@v3/stickers/providers/shapes";
import { useStickersStore } from "@v3/stickers/stickers-store";
import {
	buildGraphicElement,
	buildStickerElement,
} from "@v3/timeline/element-utils";
import type { TimelineDragData } from "@v3/timeline/drag";
import { cn } from "@v3/utils/ui";

interface StickerItemProps {
	item: StickerData;
	shouldCapSize?: boolean;
	containerClassName?: string;
}

export function StickerItem({
	item,
	shouldCapSize = false,
	containerClassName,
}: StickerItemProps) {
	const { t } = useTranslation();
	const editor = useEditor();
	const { addToRecentStickers } = useStickersStore();
	const [isAdding, setIsAdding] = useState(false);
	const [hasImageError, setHasImageError] = useState(false);
	const logoFallbackUrl =
		item.provider === "logos" &&
		typeof item.metadata?.fallbackPreviewUrl === "string"
			? item.metadata.fallbackPreviewUrl
			: undefined;
	const [previewSrc, setPreviewSrc] = useState(item.previewUrl);

	useEffect(() => {
		if (!item.id) return;

		setHasImageError(false);
		setPreviewSrc(item.previewUrl);
	}, [item.id, item.previewUrl]);

	const displayName = item.name;
	const shapePreset =
		item.provider === "shapes"
			? parseShapeStickerId({ stickerId: item.id })
			: null;

	const handleAdd = async () => {
		setIsAdding(true);
		try {
			const currentTime = editor.playback.getCurrentTime();

			let element:
				| ReturnType<typeof buildGraphicElement>
				| ReturnType<typeof buildStickerElement>;
			if (shapePreset) {
				element = buildGraphicElement({
					definitionId: shapePreset.definitionId,
					name: shapePreset.name,
					startTime: currentTime,
					params: shapePreset.params,
				});
			} else {
				const { width: intrinsicWidth, height: intrinsicHeight } =
					await resolveStickerIntrinsicSize({ stickerId: item.id });
				element = buildStickerElement({
					stickerId: item.id,
					name: item.name,
					startTime: currentTime,
					intrinsicWidth,
					intrinsicHeight,
				});
			}

			editor.timeline.insertElement({
				placement: { mode: "auto" },
				element,
			});
			addToRecentStickers({ stickerId: item.id });
		} catch (error) {
			console.error("Failed to add sticker:", error);
			toast.error(t("studio.stickerBrowser.addFailed"));
		} finally {
			setIsAdding(false);
		}
	};

	const preview = (
		<div className="relative flex size-full items-center justify-center p-2">
			{shapePreset && (
				<span className="pointer-events-none absolute right-1 top-1 rounded-sm bg-primary-muted px-1 text-kb-2xs font-medium text-primary">
					{t("studio.stickerBrowser.shape")}
				</span>
			)}
			{hasImageError ? (
				<span className="break-all text-center text-kb-xs text-muted-foreground">
					{displayName}
				</span>
			) : (
				<Image
					src={previewSrc}
					alt={displayName}
					width={64}
					height={64}
					className="size-full object-contain"
					style={
						shouldCapSize
							? {
									maxWidth: "var(--sticker-max, 96px)",
									maxHeight: "var(--sticker-max, 96px)",
								}
							: undefined
					}
					onError={() => {
						if (logoFallbackUrl && previewSrc !== logoFallbackUrl) {
							setPreviewSrc(logoFallbackUrl);
							return;
						}
						setHasImageError(true);
					}}
					loading="lazy"
					unoptimized
				/>
			)}
		</div>
	);

	const dragData: TimelineDragData = shapePreset
		? {
				id: item.id,
				type: "graphic",
				name: displayName,
				definitionId: shapePreset.definitionId,
				params: shapePreset.params ?? {},
			}
		: {
				id: item.id,
				type: "sticker",
				name: displayName,
				stickerId: item.id,
			};

	return (
		<div className={cn("relative", isAdding && "pointer-events-none opacity-50")}>
			<DraggableItem
				name={displayName}
				preview={preview}
				dragData={dragData}
				onAddToTimeline={handleAdd}
				aspectRatio={1}
				shouldShowLabel={false}
				isRounded
				variant="card"
				containerClassName={containerClassName ?? "w-full"}
			/>
			{isAdding && (
				<div className="absolute inset-0 z-10 flex items-center justify-center rounded-sm bg-secondary">
					<Spinner className="size-4 text-foreground" />
				</div>
			)}
		</div>
	);
}
