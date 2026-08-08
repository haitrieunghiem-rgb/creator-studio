import type { ReactNode } from "react";
import type {
	EffectElement,
	GraphicElement,
	ImageElement,
	MaskableElement,
	RetimableElement,
	StickerElement,
	TextElement,
	VisualElement,
	VideoElement,
	AudioElement,
	TimelineElement,
} from "@v3/timeline";
import type { MediaAsset } from "@v3/media/types";
import { HugeiconsIcon } from "@v3/compat/hugeicons";
import {
	TextFontIcon,
	ArrowExpandIcon,
	RainDropIcon,
	MusicNote03Icon,
	MagicWand05Icon,
	DashboardSpeed02Icon,
	Chart03Icon,
} from "@hugeicons/core-free-icons";
import { KeyframesTab } from "./components/keyframes-tab";
import { ElementParamsTab } from "./components/element-params-tab";
import {
	ElementParamsGroupedTab,
	type ParamGroup,
} from "./components/element-params-grouped-tab";
import { AudioInfoCard } from "./components/audio-info-card";
import { ClipEffectsTab, StandaloneEffectTab } from "@v3/effects/components/effects-tab";
import { MasksTab } from "@v3/masks/components/masks-tab";
import { SpeedTab } from "@v3/speed/components/speed-tab";
import { GraphicTab } from "@v3/graphics/components/graphic-tab";
import { OcShapesIcon } from "@v3/components/icons";
import { Crop as CropIcon } from "@ui/icons/lucide";
import { ImageEditingTab } from "./components/image-editing-tab";
import { ImageColorTab } from "./components/image-color-tab";

const TRANSFORM_PARAM_KEYS = [
	"transform.positionX",
	"transform.positionY",
	"transform.scaleX",
	"transform.scaleY",
	"transform.rotate",
] as const;

const BLENDING_PARAM_KEYS = ["opacity", "blendMode"] as const;
const AUDIO_PARAM_KEYS = ["volume", "muted"] as const;
const TEXT_PARAM_KEYS = [
	"content",
	"fontFamily",
	"fontSize",
	"color",
	"textAlign",
	"fontWeight",
	"fontStyle",
	"textDecoration",
	"letterSpacing",
	"lineHeight",
	"stroke.width",
	"stroke.color",
	"revealProgress",
	"background.enabled",
	"background.color",
	"background.cornerRadius",
	"background.paddingX",
	"background.paddingY",
	"background.offsetX",
	"background.offsetY",
] as const;

export type TabContentProps = {
	trackId: string;
};

export type PropertiesTabDef = {
	id: string;
	label: string;
	icon: ReactNode;
	content: (props: TabContentProps) => ReactNode;
};

export type ElementPropertiesConfig = {
	defaultTab: string;
	tabs: PropertiesTabDef[];
};

function buildKeyframesTab({
	element,
}: {
	element: TimelineElement;
}): PropertiesTabDef {
	return {
		id: "keyframes",
		label: "Keyframe",
		icon: <HugeiconsIcon icon={Chart03Icon} size={16} />,
		content: ({ trackId }) => (
			<KeyframesTab element={element} trackId={trackId} />
		),
	};
}

function buildTransformTab({
	element,
}: {
	element: VisualElement;
}): PropertiesTabDef {
	return {
		id: "transform",
		label: "Biến đổi",
		icon: <HugeiconsIcon icon={ArrowExpandIcon} size={16} />,
		content: ({ trackId }) => (
			<ElementParamsTab
				element={element}
				trackId={trackId}
				paramKeys={TRANSFORM_PARAM_KEYS}
				sectionKey="transform"
			/>
		),
	};
}

function buildBlendingTab({
	element,
}: {
	element: VisualElement;
}): PropertiesTabDef {
	return {
		id: "blending",
		label: "Trộn lớp",
		icon: <HugeiconsIcon icon={RainDropIcon} size={16} />,
		content: ({ trackId }) => (
			<ElementParamsTab
				element={element}
				trackId={trackId}
				paramKeys={BLENDING_PARAM_KEYS}
				sectionKey="blending"
			/>
		),
	};
}

function buildAudioTab({
	element,
}: {
	element: AudioElement | VideoElement;
}): PropertiesTabDef {
	return {
		id: "audio",
		label: "Âm thanh",
		icon: <HugeiconsIcon icon={MusicNote03Icon} size={16} />,
		content: ({ trackId }) => (
			<>
				<AudioInfoCard element={element} />
				<ElementParamsTab
					element={element}
					trackId={trackId}
					paramKeys={AUDIO_PARAM_KEYS}
					sectionKey="audio"
				/>
			</>
		),
	};
}

function buildSpeedTab({
	element,
}: {
	element: RetimableElement;
}): PropertiesTabDef {
	return {
		id: "speed",
		label: "Tốc độ",
		icon: <HugeiconsIcon icon={DashboardSpeed02Icon} size={16} />,
		content: ({ trackId }) => <SpeedTab element={element} trackId={trackId} />,
	};
}

function buildMasksTab({
	element,
}: {
	element: MaskableElement;
}): PropertiesTabDef {
	return {
		id: "masks",
		label: "Mặt nạ",
		icon: <OcShapesIcon size={16} />,
		content: ({ trackId }) => <MasksTab element={element} trackId={trackId} />,
	};
}

function buildClipEffectsTab({
	element,
}: {
	element: VisualElement;
}): PropertiesTabDef {
	return {
		id: "effects",
		label: "Hiệu ứng",
		icon: <HugeiconsIcon icon={MagicWand05Icon} size={16} />,
		content: ({ trackId }) => (
			<ClipEffectsTab element={element} trackId={trackId} />
		),
	};
}

const TEXT_GROUPS: readonly ParamGroup[] = [
	{
		id: "content",
		label: "Nội dung & Phông",
		paramKeys: ["content", "fontFamily", "fontSize", "fontWeight", "fontStyle", "textTransform"],
		defaultOpen: true,
	},
	{
		id: "color-stroke",
		label: "Màu & Viền",
		paramKeys: ["color", "stroke.width", "stroke.color"],
		defaultOpen: true,
	},
	{
		id: "spacing-align",
		label: "Căn lề & Khoảng cách",
		paramKeys: ["textAlign", "textDecoration", "letterSpacing", "lineHeight"],
		defaultOpen: false,
	},
	{
		id: "background",
		label: "Nền chữ",
		paramKeys: [
			"background.enabled",
			"background.color",
			"background.cornerRadius",
			"background.paddingX",
			"background.paddingY",
			"background.offsetX",
			"background.offsetY",
		],
		defaultOpen: false,
	},
	{
		id: "shadow",
		label: "Bóng đổ",
		paramKeys: ["shadow.blur", "shadow.color", "shadow.offsetX", "shadow.offsetY"],
		defaultOpen: false,
	},
	{
		id: "animation",
		label: "Hiệu ứng động",
		paramKeys: ["revealProgress"],
		defaultOpen: false,
	},
];

function buildTextTab({ element }: { element: TextElement }): PropertiesTabDef {
	return {
		id: "text",
		label: "Chữ",
		icon: <HugeiconsIcon icon={TextFontIcon} size={16} />,
		content: ({ trackId }) => (
			<ElementParamsGroupedTab
				element={element}
				trackId={trackId}
				groups={TEXT_GROUPS}
			/>
		),
	};
}

function buildGraphicTab({
	element,
}: {
	element: GraphicElement;
}): PropertiesTabDef {
	return {
		id: "graphic",
		label: "Đồ hoạ",
		icon: <OcShapesIcon size={16} />,
		content: ({ trackId }) => <GraphicTab element={element} trackId={trackId} />,
	};
}

function buildStandaloneEffectTab({
	element,
}: {
	element: EffectElement;
}): PropertiesTabDef {
	return {
		id: "effects",
		label: "Hiệu ứng",
		icon: <HugeiconsIcon icon={MagicWand05Icon} size={16} />,
		content: ({ trackId }) => (
			<StandaloneEffectTab element={element} trackId={trackId} />
		),
	};
}

function getTextConfig({
	element,
}: {
	element: TextElement;
}): ElementPropertiesConfig {
	return {
		defaultTab: "text",
		tabs: [
			buildTextTab({ element }),
			buildTransformTab({ element }),
			buildBlendingTab({ element }),
			buildKeyframesTab({ element }),
		],
	};
}

function getVideoConfig({
	element,
	mediaAsset,
}: {
	element: VideoElement;
	mediaAsset: MediaAsset | undefined;
}): ElementPropertiesConfig {
	const showAudioTab = mediaAsset?.hasAudio !== false;
	return {
		defaultTab: "transform",
		tabs: [
			buildTransformTab({ element }),
			...(showAudioTab ? [buildAudioTab({ element })] : []),
			buildSpeedTab({ element }),
			buildBlendingTab({ element }),
			buildMasksTab({ element }),
			buildClipEffectsTab({ element }),
			buildKeyframesTab({ element }),
		],
	};
}

function getImageConfig({
	element,
}: {
	element: ImageElement;
}): ElementPropertiesConfig {
	return {
		defaultTab: "image",
		tabs: [
			{
				id: "image",
				label: "Ảnh",
				icon: <CropIcon size={16} />,
				content: ({ trackId }) => <ImageEditingTab element={element} trackId={trackId} />,
			},
			{
				id: "color",
				label: "Màu",
				icon: <HugeiconsIcon icon={Chart03Icon} size={16} />,
				content: ({ trackId }) => <ImageColorTab element={element} trackId={trackId} />,
			},
			buildTransformTab({ element }),
			buildBlendingTab({ element }),
			buildMasksTab({ element }),
			buildClipEffectsTab({ element }),
			buildKeyframesTab({ element }),
		],
	};
}

function getStickerConfig({
	element,
}: {
	element: StickerElement;
}): ElementPropertiesConfig {
	return {
		defaultTab: "transform",
		tabs: [
			buildTransformTab({ element }),
			buildBlendingTab({ element }),
			buildClipEffectsTab({ element }),
			buildKeyframesTab({ element }),
		],
	};
}

function getGraphicConfig({
	element,
}: {
	element: GraphicElement;
}): ElementPropertiesConfig {
	return {
		defaultTab: "graphic",
		tabs: [
			buildGraphicTab({ element }),
			buildTransformTab({ element }),
			buildBlendingTab({ element }),
			buildMasksTab({ element }),
			buildClipEffectsTab({ element }),
			buildKeyframesTab({ element }),
		],
	};
}

function getAudioConfig({
	element,
}: {
	element: AudioElement;
}): ElementPropertiesConfig {
	return {
		defaultTab: "audio",
		tabs: [
			buildAudioTab({ element }),
			buildSpeedTab({ element }),
			buildKeyframesTab({ element }),
		],
	};
}

function getEffectConfig({
	element,
}: {
	element: EffectElement;
}): ElementPropertiesConfig {
	return {
		defaultTab: "effects",
		tabs: [
			buildStandaloneEffectTab({ element }),
			buildKeyframesTab({ element }),
		],
	};
}

export function getPropertiesConfig({
	element,
	mediaAssets,
}: {
	element: TimelineElement;
	mediaAssets: MediaAsset[];
}): ElementPropertiesConfig {
	switch (element.type) {
		case "text":
			return getTextConfig({ element });
		case "video": {
			const mediaAsset = mediaAssets.find((a) => a.id === element.mediaId);
			return getVideoConfig({ element, mediaAsset });
		}
		case "image":
			return getImageConfig({ element });
		case "sticker":
			return getStickerConfig({ element });
		case "graphic":
			return getGraphicConfig({ element });
		case "audio":
			return getAudioConfig({ element });
		case "effect":
			return getEffectConfig({ element });
	}
}
