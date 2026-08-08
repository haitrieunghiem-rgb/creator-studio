/**
 * TransitionsView — tab "Chuyển cảnh" trong right sidebar tools panel.
 *
 * User flow:
 *   1. Chọn element trên timeline (clip video/text/image cần fade/slide/zoom)
 *   2. Mở tab Chuyển cảnh → grid 7 preset
 *   3. Click 1 preset → mở `/transition` agent chat ở phase `configuring`
 *      → cho phép user chỉnh axis/duration/color trước khi apply
 *   4. Apply → executeAiCommand qua transitionAgentStore → commandBus dispatch
 *
 * KHÔNG dispatch trực tiếp từ card vì mỗi preset có thêm config riêng (axis,
 * dipColor, durationSec). Để TransitionAgentChat (đã có sẵn) handle config UI.
 */
import { useTranslation } from "react-i18next";
import {
	ArrowLeft,
	ArrowRight,
	Eye,
	EyeOff,
	Maximize2,
	Minimize2,
	Palette,
} from "@ui/icons/lucide";
import { PanelView } from "@v3/components/editor/panels/assets/views/base-panel";
import { useTransitionAgentStore } from "@v3/agent/transitionAgentStore";
import { useAssetsPanelStore } from "@v3/components/editor/panels/assets/assets-panel-store";
import { useEditor } from "@v3/editor/use-editor";
import { toast } from "sonner";

const PRESETS = [
	{ id: "fadeIn", Icon: Eye, tone: "text-emerald-400" },
	{ id: "fadeOut", Icon: EyeOff, tone: "text-rose-400" },
	{ id: "slideIn", Icon: ArrowRight, tone: "text-cyan-400" },
	{ id: "slideOut", Icon: ArrowLeft, tone: "text-blue-400" },
	{ id: "zoomIn", Icon: Maximize2, tone: "text-violet-400" },
	{ id: "zoomOut", Icon: Minimize2, tone: "text-indigo-400" },
	{ id: "dipColor", Icon: Palette, tone: "text-amber-400" },
] as const;

type TransitionPreset = (typeof PRESETS)[number];

export function TransitionsView() {
	const { t } = useTranslation();
	const editor = useEditor();
	const pickPreset = useTransitionAgentStore((s) => s.pickPreset);
	const startListing = useTransitionAgentStore((s) => s.start);
	const closeToolsPanel = useAssetsPanelStore((s) => s.closeToolsPanel);

	const handlePick = (preset: TransitionPreset) => {
		const selected = editor.selection.getSelectedElements();
		if (selected.length === 0) {
			toast.error(t("studio.transitions.selectClip"));
			return;
		}
		// Set agent về listing để đảm bảo state sạch, sau đó pick → configuring.
		// AI Copilot panel sẽ tự render TransitionAgentChat khi phase ≠ 'idle'.
		startListing();
		pickPreset(
			preset.id,
			t(`studio.transitions.presets.${preset.id}.name`),
		);
		closeToolsPanel(); // Đóng tab tools → mở AI Copilot mặc định
	};

	return (
		<PanelView hideHeader>
			<div className="grid grid-cols-2 gap-1.5">
				{PRESETS.map((preset) => {
					const name = t(`studio.transitions.presets.${preset.id}.name`);
					const description = t(
						`studio.transitions.presets.${preset.id}.description`,
					);
					const Icon = preset.Icon;
					return (
						<button
							key={preset.id}
							type="button"
							onClick={() => handlePick(preset)}
							className="flex h-9 min-w-0 items-center gap-1.5 rounded-md border border-border bg-card px-2 text-left transition-colors hover:border-primary/60 hover:bg-secondary"
							title={description}
							aria-label={name}
						>
							<Icon className={`size-4 shrink-0 ${preset.tone}`} />
							<span className="truncate text-kb-xs font-medium text-foreground">
								{name}
							</span>
						</button>
					);
				})}
			</div>
		</PanelView>
	);
}
