import {
	TextIcon,
	MagicWand05Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@v3/compat/hugeicons";
import Image from "@v3/compat/next-image";
import { resolveStickerId } from "@v3/stickers";
import { buildGraphicPreviewUrl } from "@v3/graphics";
import type {
	TimelineElement as TimelineElementType,
	TimelineTrack,
} from "@v3/timeline";
import { AudioElementContent } from "./AudioElementContent";
import { TiledMediaContent } from "./TiledMediaContent";
export { MediaElementHeader } from "./MediaElementHeader";

// ─── Sub-type narrowed element content ───────────────────────────────────────

function TextElementContent({
	element,
}: {
	element: Extract<TimelineElementType, { type: "text" }>;
}) {
	return (
		<div className="studio-timeline-text-clip flex size-full items-center justify-start gap-1.5 pl-1.5">
			<HugeiconsIcon
				icon={TextIcon}
				className="size-3.5 shrink-0 text-white/90"
			/>
			<span className="truncate text-[0.65rem] leading-tight text-white/90">
				{typeof element.params.content === "string" ? element.params.content : ""}
			</span>
		</div>
	);
}

function EffectElementContent({
	element,
}: {
	element: Extract<TimelineElementType, { type: "effect" }>;
}) {
	return (
		<div className="flex size-full items-center justify-start gap-1 pl-2">
			<HugeiconsIcon
				icon={MagicWand05Icon}
				className="size-4 shrink-0 text-white"
			/>
			<span className="truncate text-kb-xs text-white">{element.name}</span>
		</div>
	);
}

function StickerElementContent({
	element,
}: {
	element: Extract<TimelineElementType, { type: "sticker" }>;
}) {
	return (
		<div className="flex size-full items-center gap-2 pl-2">
			<Image
				src={resolveStickerId({
					stickerId: element.stickerId,
					options: { width: 20, height: 20 },
				})}
				alt={element.name}
				className="size-4 shrink-0"
				width={20}
				height={20}
				unoptimized
			/>
			<span className="truncate text-kb-xs text-white">{element.name}</span>
		</div>
	);
}

function GraphicElementContent({
	element,
}: {
	element: Extract<TimelineElementType, { type: "graphic" }>;
}) {
	return (
		<div className="flex size-full items-center gap-2 pl-2">
			<Image
				src={buildGraphicPreviewUrl({
					definitionId: element.definitionId,
					params: element.params,
					size: 20,
				})}
				alt={element.name}
				className="size-4 shrink-0"
				width={20}
				height={20}
				unoptimized
			/>
			<span className="truncate text-kb-xs text-white">{element.name}</span>
		</div>
	);
}

// ─── ElementContent dispatcher ────────────────────────────────────────────────

interface ElementContentProps {
	element: TimelineElementType;
	track: TimelineTrack;
}

export function ElementContent({ element, track }: ElementContentProps) {
	switch (element.type) {
		case "text":
			return <TextElementContent element={element} />;
		case "effect":
			return <EffectElementContent element={element} />;
		case "sticker":
			return <StickerElementContent element={element} />;
		case "graphic":
			return <GraphicElementContent element={element} />;
		case "audio":
			return <AudioElementContent element={element} trackId={track.id} />;
		case "video":
		case "image":
			return <TiledMediaContent element={element} track={track} />;
	}
}
