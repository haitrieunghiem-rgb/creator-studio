import type { ReactNode } from "react";
import { type Tab, useAssetsPanelStore } from "@v3/components/editor/panels/assets/assets-panel-store";
import { Captions } from "@v3/subtitles/components/assets-view";
import { MediaView } from "./views/assets";
import { SettingsView } from "./views/settings";
import { SoundsView } from "@v3/sounds/components/assets-view";
import { StickersView } from "@v3/stickers/components/assets-view";
import { TextView } from "@v3/text/components/assets-view";
import { EffectsView } from "@v3/effects/components/assets-view";
import { PluginPlaceholder } from "./plugin-placeholder";
import { AdjustmentPropertiesView } from "./views/adjustment-properties-view";
import { TransitionsView } from "./views/transitions-view";
import { QuickActionsView } from "./views/quick-actions-view";
import { MixerView } from "./views/mixer-view";

export const ASSETS_TAB_LABELS_VI: Record<Tab, string> = {
	media: "Thư viện",
	sounds: "Âm thanh",
	text: "Văn bản",
	stickers: "Sticker",
	effects: "Hiệu ứng",
	transitions: "Chuyển cảnh",
	quick: "Mẫu nhanh",
	captions: "Phụ đề",
	mixer: "Mixer âm thanh",
	adjustment: "Chỉnh sửa",
	settings: "Cài đặt",
};

function buildAssetsViewMap(): Record<Tab, ReactNode> {
	return {
		media: <MediaView />,
		sounds: <SoundsView />,
		text: <TextView />,
		stickers: <StickersView />,
		effects: <EffectsView />,
		transitions: <TransitionsView />,
		quick: <QuickActionsView />,
		captions: <Captions />,
		mixer: <MixerView />,
		adjustment: <AdjustmentPropertiesView />,
		settings: <SettingsView />,
	};
}

/** Nội dung thư viện/công cụ (không có rail trái) — dùng trong sidebar phải. */
export function AssetsPanelBody() {
	const { activeTab } = useAssetsPanelStore();
	const viewMap = buildAssetsViewMap();

	return (
		<div className="studio-tools-drawer panel studio-docked-panel flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
			<div className="studio-plugin-content studio-sunken-body min-h-0 min-w-0 flex-1 overflow-hidden bg-secondary">
				{viewMap[activeTab]}
			</div>
		</div>
	);
}

/** @deprecated Cột trái đã bỏ — dùng AssetsPanelBody trong sidebar phải. */
export function AssetsPanel() {
	return <AssetsPanelBody />;
}
