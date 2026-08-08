/**
 * TextView — tab "Văn bản" với 10 preset template.
 *
 * Pattern: click card → insertElement tại currentTime với params preset cụ thể.
 * Drag-drop chưa wire vì cần extend dragData; click insert đủ cho 90% use case.
 *
 * 10 preset đa dạng cho creator:
 *   - Plain: bold uppercase text
 *   - Tiêu đề lớn (Title Card)
 *   - Phụ đề (Subtitle)
 *   - Lower Third (banner bottom-left)
 *   - News Ticker (ticker chạy ngang — studio.text.newsTicker)
 *   - Headline viền (đỏ + outline đen)
 *   - Trích dẫn (italic quote)
 *   - CTA vàng
 *   - Credits roll
 *   - Hashtag overlay
 */
import { useTranslation } from "react-i18next";
import { PanelView } from "@v3/components/editor/panels/assets/views/base-panel";
import { useEditor } from "@v3/editor/use-editor";
import { DEFAULTS } from "@v3/timeline/defaults";
import { buildTextElement } from "@v3/timeline/element-utils";
import type { TextElement } from "@v3/timeline";
import { executeAiCommand, getPlayheadMediaTime } from "@v3/ai";
import { mediaTimeToSeconds } from "@v3/wasm";
import { toast } from "sonner";

type TextParamsOverride = Partial<TextElement["params"]>;

interface TextPreset {
	id: string;
	/** Override params merge sau defaults. */
	params: TextParamsOverride;
	/** Style preview thumbnail (CSS) — visual match render. */
	previewStyle: React.CSSProperties;
}

const PRESETS: TextPreset[] = [
	{
		id: "plain",
		params: {},
		previewStyle: { fontWeight: 700, fontSize: 14, textTransform: "uppercase" },
	},
	{
		id: "title-card",
		params: { fontSize: 80, fontWeight: "bold", textAlign: "center" },
		previewStyle: { fontWeight: 700, fontSize: 18, textTransform: "uppercase" },
	},
	{
		id: "subtitle",
		params: {
			fontSize: 24,
			fontWeight: "normal",
			textTransform: "none",
			"transform.positionY": 380,
		},
		previewStyle: { fontWeight: 400, fontSize: 11, textTransform: "none" },
	},
	{
		id: "lower-third",
		params: {
			fontSize: 30,
			fontWeight: "bold",
			textAlign: "left",
			"background.enabled": true,
			"background.color": "#000000",
			"background.paddingX": 24,
			"background.paddingY": 12,
			"transform.positionY": 340,
			"transform.positionX": -300,
		},
		previewStyle: {
			fontWeight: 700,
			fontSize: 10,
			textTransform: "uppercase",
			background: "#000",
			color: "#fff",
			padding: "4px 8px",
		},
	},
	{
		id: "news-ticker",
		params: {
			fontSize: 32,
			fontWeight: "bold",
			color: "#ffffff",
			"background.enabled": true,
			"background.color": "#dc2626",
			"background.paddingX": 32,
			"background.paddingY": 14,
			"transform.positionY": 420,
		},
		previewStyle: {
			fontWeight: 700,
			fontSize: 10,
			textTransform: "uppercase",
			background: "#dc2626",
			color: "#fff",
			padding: "4px 8px",
		},
	},
	{
		id: "outlined-headline",
		params: {
			fontSize: 90,
			fontWeight: "bold",
			color: "#dc2626",
			"stroke.width": 4,
			"stroke.color": "#000000",
			textAlign: "center",
		},
		previewStyle: {
			fontWeight: 700,
			fontSize: 18,
			color: "#dc2626",
			WebkitTextStroke: "1px #000",
			textTransform: "uppercase",
		},
	},
	{
		id: "quote",
		params: {
			fontSize: 36,
			fontWeight: "normal",
			fontStyle: "italic",
			textTransform: "none",
			textAlign: "center",
		},
		previewStyle: { fontStyle: "italic", fontSize: 12, fontWeight: 400 },
	},
	{
		id: "cta",
		params: {
			fontSize: 48,
			fontWeight: "bold",
			color: "#fbbf24",
			"stroke.width": 2,
			"stroke.color": "#78350f",
		},
		previewStyle: {
			fontWeight: 700,
			fontSize: 12,
			color: "#fbbf24",
			textTransform: "uppercase",
			WebkitTextStroke: "0.5px #78350f",
		},
	},
	{
		id: "credits",
		params: {
			fontSize: 28,
			fontWeight: "normal",
			textTransform: "none",
			textAlign: "center",
			color: "#e5e7eb",
		},
		previewStyle: { fontSize: 11, color: "#9ca3af", fontWeight: 400 },
	},
	{
		id: "hashtag",
		params: {
			fontSize: 36,
			fontWeight: "bold",
			color: "#3b82f6",
			textTransform: "none",
		},
		previewStyle: { fontWeight: 700, fontSize: 12, color: "#3b82f6" },
	},
];

export function TextView() {
	const { t } = useTranslation();
	const editor = useEditor();

	const handleInsert = (preset: TextPreset) => {
		const content = t(`studio.textPresets.presets.${preset.id}.content`);
		if (preset.id === "news-ticker") {
			const totalDuration = editor.timeline.getTotalDuration();
			if (Number(totalDuration) <= 0) {
				toast.error(t("studio.textPresets.noScene"));
				return;
			}
			const startSec = mediaTimeToSeconds({ time: getPlayheadMediaTime() as never });
			const totalSec = mediaTimeToSeconds({ time: totalDuration });
			const durationSec = Math.max(4, totalSec - startSec);
			const r = executeAiCommand({
				name: "studio.text.newsTicker",
				args: {
					text: content,
					startSec,
					durationSec,
					scrollSec: 8,
					bgColor: "#dc2626",
					color: "#ffffff",
				},
			});
			if (r.ok) toast.success(t("studio.textPresets.tickerSuccess"));
			else toast.error(r.error || t("studio.textPresets.tickerFailed"));
			return;
		}

		const currentTime = editor.playback.getCurrentTime();
		const element = buildTextElement({
			raw: {
				...DEFAULTS.text.element,
				name: t(`studio.textPresets.presets.${preset.id}.name`),
				params: {
					...DEFAULTS.text.element.params,
					...preset.params,
					content,
				} as TextElement["params"],
			},
			startTime: currentTime,
		});
		editor.timeline.insertElement({
			element,
			placement: { mode: "auto" },
		});
	};

	return (
		<PanelView hideHeader>
			<div className="grid grid-cols-2 gap-1.5">
				{PRESETS.map((preset) => {
					const name = t(`studio.textPresets.presets.${preset.id}.name`);
					const description = t(
						`studio.textPresets.presets.${preset.id}.description`,
					);
					return (
						<button
							key={preset.id}
							type="button"
							onClick={() => handleInsert(preset)}
							className="group flex min-w-0 flex-col gap-1 rounded-md border border-border bg-card p-1.5 text-left transition-colors hover:border-primary/60 hover:bg-secondary"
							title={description}
							aria-label={name}
						>
							<div className="flex h-10 items-center justify-center overflow-hidden rounded-sm bg-secondary px-1.5">
								<span
									className="select-none truncate"
									style={{ color: "#fff", ...preset.previewStyle }}
								>
									{t(`studio.textPresets.presets.${preset.id}.preview`)}
								</span>
							</div>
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
