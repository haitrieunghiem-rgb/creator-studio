import type { ElementType } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
	ArrowRightDoubleIcon,
	ClosedCaptionIcon,
	Folder03Icon,
	Happy01Icon,
	HeadphonesIcon,
	MagicWand05Icon,
	Layers01Icon,
	MusicNote03Icon,
	TextIcon,
	Settings01Icon,
	SlidersHorizontalIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@v3/compat/hugeicons";
import { getStudioRuntimeCapabilities } from "@v3/compat/studio-runtime";
export const TAB_KEYS = [
	"media",
	"sounds",
	"text",
	"stickers",
	"effects",
	"transitions",
	"quick",
	"captions",
	"mixer",
	"adjustment",
	"settings",
] as const;

/**
 * Subset hiển thị trong menu "Công cụ" (☰). Transitions enabled từ 24/05 với
 * 7 preset card (slideIn/Out, zoomIn/Out, fadeIn/Out, dipColor) wire qua
 * transitionAgentStore → AI Copilot panel handle config UI.
 */
export const VISIBLE_TAB_KEYS: ReadonlyArray<Tab> = [
	"media",
	"sounds",
	"text",
	"stickers",
	"effects",
	"transitions",
	"quick",
	"captions",
	"mixer",
	"adjustment",
	"settings",
];

export type Tab = (typeof TAB_KEYS)[number];

function supportedTab(tab: Tab): Tab {
	return tab === "sounds" && !getStudioRuntimeCapabilities().remoteSoundLibrary
		? "media"
		: tab;
}

const createHugeiconsIcon =
	({ icon }: { icon: IconSvgElement }) =>
	({ className }: { className?: string }) => (
		<HugeiconsIcon icon={icon} className={className} />
	);

export const tabs = {
	media: {
		icon: createHugeiconsIcon({ icon: Folder03Icon }),
		label: "Media",
	},
	sounds: {
		icon: createHugeiconsIcon({ icon: HeadphonesIcon }),
		label: "Sounds",
	},
	text: {
		icon: createHugeiconsIcon({ icon: TextIcon }),
		label: "Text",
	},
	stickers: {
		icon: createHugeiconsIcon({ icon: Happy01Icon }),
		label: "Stickers",
	},
	effects: {
		icon: createHugeiconsIcon({ icon: MagicWand05Icon }),
		label: "Effects",
	},
	transitions: {
		icon: createHugeiconsIcon({ icon: ArrowRightDoubleIcon }),
		label: "Transitions",
	},
	quick: {
		icon: createHugeiconsIcon({ icon: Layers01Icon }),
		label: "Quick",
	},
	captions: {
		icon: createHugeiconsIcon({ icon: ClosedCaptionIcon }),
		label: "Captions",
	},
	mixer: {
		icon: createHugeiconsIcon({ icon: MusicNote03Icon }),
		label: "Mixer",
	},
	adjustment: {
		icon: createHugeiconsIcon({ icon: SlidersHorizontalIcon }),
		label: "Adjustment",
	},
	settings: {
		icon: createHugeiconsIcon({ icon: Settings01Icon }),
		label: "Settings",
	},
} satisfies Record<
	Tab,
	{ icon: ElementType<{ className?: string }>; label: string }
>;

export type MediaViewMode = "grid" | "list";
export type MediaSortKey = "name" | "type" | "duration" | "size";
export type MediaSortOrder = "asc" | "desc";

interface AssetsPanelStore {
	activeTab: Tab;
	setActiveTab: (tab: Tab) => void;
	/** Mở panel công cụ trong sidebar phải (thay rail trái cũ). */
	toolsPanelOpen: boolean;
	openToolsPanel: (tab?: Tab) => void;
	closeToolsPanel: () => void;
	highlightMediaId: string | null;
	requestRevealMedia: (mediaId: string) => void;
	clearHighlight: () => void;

	/* Media */
	mediaViewMode: MediaViewMode;
	setMediaViewMode: (mode: MediaViewMode) => void;
	mediaSortBy: MediaSortKey;
	mediaSortOrder: MediaSortOrder;
	setMediaSort: (args: { key: MediaSortKey; order: MediaSortOrder }) => void;
}

export const useAssetsPanelStore = create<AssetsPanelStore>()(
	persist(
		(set) => ({
			activeTab: "media",
			setActiveTab: (tab) =>
				set({ activeTab: TAB_KEYS.includes(tab as Tab) ? supportedTab(tab) : "media" }),
			toolsPanelOpen: false,
			openToolsPanel: (tab) =>
				set({
					toolsPanelOpen: true,
					...(tab && TAB_KEYS.includes(tab) ? { activeTab: supportedTab(tab) } : {}),
				}),
			closeToolsPanel: () => set({ toolsPanelOpen: false }),
			highlightMediaId: null,
			requestRevealMedia: (mediaId) =>
				set({ activeTab: "media", highlightMediaId: mediaId }),
			clearHighlight: () => set({ highlightMediaId: null }),
			mediaViewMode: "grid",
			setMediaViewMode: (mode) => set({ mediaViewMode: mode }),
			mediaSortBy: "name",
			mediaSortOrder: "asc",
			setMediaSort: ({ key, order }) =>
				set({ mediaSortBy: key, mediaSortOrder: order }),
		}),
		{
			name: "assets-panel",
			partialize: (state) => ({
				mediaViewMode: state.mediaViewMode,
				mediaSortBy: state.mediaSortBy,
				mediaSortOrder: state.mediaSortOrder,
			}),
		},
	),
);
