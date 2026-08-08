import { Play, Scissors } from "@ui/icons/lucide";
import { useTranslation } from "react-i18next";
import { cn } from "@v3/utils/ui";
import { PreviewToolbarContent } from "@v3/preview/components/toolbar";
import { TimelineToolbarContent } from "@v3/timeline/components/timeline-toolbar";
import { useTimelineStore } from "@v3/timeline/timeline-store";

/**
 * Một hàng chrome duy nhất giữa preview và timeline.
 * Switch giữa transport và công cụ timeline (hiện rõ
 * cả 2 mục bằng segmented, cái đang bật sáng accent — thay 1 mũi tên khó hiểu).
 */
export function StudioChromeDock({
	onToggleFullscreen,
}: {
	onToggleFullscreen: () => void;
}) {
	const { t } = useTranslation();
	const showTransport = useTimelineStore((s) => s.showPreviewBar);
	const toggleChromeBar = useTimelineStore((s) => s.togglePreviewBar);
	const timelineChrome = useTimelineStore((s) => s.timelineChrome);

	const selectTransport = () => {
		if (!showTransport) toggleChromeBar();
	};
	const selectTools = () => {
		if (showTransport) toggleChromeBar();
	};

	return (
		<div className="studio-chrome-dock studio-chrome-toolbar flex h-9 w-full min-w-0 shrink-0 items-center gap-2 border-t border-border bg-card px-2">
			<div className="studio-chrome-dock-switch flex shrink-0 items-center gap-0.5 rounded-md border border-border bg-secondary p-0.5">
				<button
					type="button"
					className={cn(
						"grid size-6 place-items-center rounded transition-colors",
						showTransport
							? "bg-[var(--studio-accent-soft)] text-[var(--studio-accent)]"
							: "text-muted-foreground hover:text-foreground",
					)}
					onClick={selectTransport}
					title={t("studio.previewToolbar.transport")}
					aria-label={t("studio.previewToolbar.transport")}
					aria-pressed={showTransport}
				>
					<Play className="size-3" strokeWidth={2} />
				</button>
				<button
					type="button"
					className={cn(
						"grid size-6 place-items-center rounded transition-colors",
						!showTransport
							? "bg-[var(--studio-accent-soft)] text-[var(--studio-accent)]"
							: "text-muted-foreground hover:text-foreground",
					)}
					onClick={selectTools}
					title={t("studio.previewToolbar.timelineTools")}
					aria-label={t("studio.previewToolbar.timelineTools")}
					aria-pressed={!showTransport}
				>
					<Scissors className="size-3" strokeWidth={2} />
				</button>
			</div>
			<div className="flex min-h-0 min-w-0 flex-1 items-center overflow-hidden">
				{showTransport ? (
					<PreviewToolbarContent
						compact
						onToggleFullscreen={onToggleFullscreen}
					/>
				) : timelineChrome ? (
					<TimelineToolbarContent
						embedded
						zoomLevel={timelineChrome.zoomLevel}
						minZoom={timelineChrome.minZoom}
						setZoomLevel={timelineChrome.setZoomLevel}
					/>
				) : null}
			</div>
		</div>
	);
}
