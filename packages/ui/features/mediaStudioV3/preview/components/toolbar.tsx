
import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useEditor } from "@v3/editor/use-editor";
import { formatTimecode } from "opencut-wasm";
import { invokeAction } from "@v3/actions";
import { EditableTimecode } from "@v3/components/editable-timecode";
import { Button } from "@v3/components/ui/button";
import {
	FullScreenIcon,
	PauseIcon,
	PlayIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@v3/compat/hugeicons";
import { Separator } from "@v3/components/ui/separator";
import {
	Select,
	SelectTrigger,
	SelectContent,
	SelectItem,
	SelectSeparator,
} from "@v3/components/ui/select";
import { PREVIEW_ZOOM_PRESETS } from "@v3/preview/zoom";
import { usePreviewViewport } from "./preview-viewport";
import type { MediaTime } from "@v3/wasm";
import { LayoutGrid, Magnet, SkipBack, SkipForward } from "@ui/icons/lucide";
import { DEFAULT_FPS } from "@v3/fps/defaults";
import { cn } from "@v3/utils/ui";
import { GridPopover } from "./guide-popover";
import { useImageEditorUiStore } from "@v3/image-editing/image-editor-ui-store";

/** Chip transport — SSOT kích thước/chữ (studio-chrome-refresh.css). */
const CHROME_CHIP_NARROW = "studio-chrome-chip studio-chrome-chip--narrow";
const CHROME_CHIP_TIMECODE = "studio-chrome-chip studio-chrome-chip--timecode";

/**
 * Transport bar dưới viewport. Port từ design ref V1:
 *   timecode | spacer | ⏮ ▶/⏸ ⏭ | spacer | fps chip · Fit · ⛶
 */
/** Transport gọn trên titlebar Creator (không zoom/fullscreen — vẫn ở timeline/preview menu). */
export function PreviewTransportCompact() {
	const { t } = useTranslation();
	return (
		<div className="studio-preview-transport-compact flex shrink-0 items-center gap-1">
			<Button
				variant="text"
				size="icon"
				className="size-7"
				onClick={() => invokeAction("seek-backward", { seconds: 1 }, "keypress")}
				title={t("studio.previewToolbar.backOneSecond")}
				aria-label={t("studio.previewToolbar.backOneSecond")}
			>
				<SkipBack className="size-3.5" />
			</Button>
			<PlayPauseButton compact />
			<Button
				variant="text"
				size="icon"
				className="size-7"
				onClick={() => invokeAction("seek-forward", { seconds: 1 }, "keypress")}
				title={t("studio.previewToolbar.forwardOneSecond")}
				aria-label={t("studio.previewToolbar.forwardOneSecond")}
			>
				<SkipForward className="size-3.5" />
			</Button>
			<TimecodeDisplay compact />
		</div>
	);
}

export function PreviewToolbar({
	onToggleFullscreen,
}: {
	onToggleFullscreen: () => void;
}) {
	return (
		<div className="studio-preview-toolbar flex w-full min-w-0 shrink-0 items-center gap-2 border-t border-border bg-card px-3 py-1.5">
			<PreviewToolbarContent onToggleFullscreen={onToggleFullscreen} />
		</div>
	);
}

/** Bố cục NLE chuẩn (12/06): transport TRÁI · timecode cạnh · đuôi PHẢI chỉ zoom + ⛶.
 *  Bỏ fps chip (thừa từ OpenCut — fps là cài đặt dự án, không phải điều khiển).
 *  Màn hẹp: container query (studio-chrome-refresh.css) ẩn dần "/tổng" + zoom —
 *  KHÔNG còn cắt cụt nút như bố cục 3 cụm cũ. */
export function PreviewToolbarContent({
	onToggleFullscreen,
	compact = false,
}: {
	onToggleFullscreen: () => void;
	compact?: boolean;
}) {
	const { t } = useTranslation();
	return (
		<div
			className={cn(
				"grid w-full min-w-0 grid-cols-[1fr_auto_1fr] items-center",
				compact ? "gap-1.5" : "gap-2",
			)}
		>
			{/* Trái: timecode */}
			<div className="studio-timecode-wrap flex min-w-0 items-center justify-start overflow-hidden">
				<TimecodeDisplay compact={compact} />
			</div>
			{/* Giữa: transport ⏮ ▶ ⏭ được canh giữa. */}
			<div className="flex shrink-0 items-center justify-center gap-1">
				<Button
					variant="text"
					size="icon"
					className={compact ? "size-7 shrink-0" : undefined}
					onClick={() => invokeAction("seek-backward", { seconds: 1 }, "keypress")}
					title={t("studio.previewToolbar.backOneSecond")}
					aria-label={t("studio.previewToolbar.backOneSecond")}
				>
					<SkipBack className="size-3.5" />
				</Button>
				<PlayPauseButton compact={compact} />
				<Button
					variant="text"
					size="icon"
					className={compact ? "size-7 shrink-0" : undefined}
					onClick={() => invokeAction("seek-forward", { seconds: 1 }, "keypress")}
					title={t("studio.previewToolbar.forwardOneSecond")}
					aria-label={t("studio.previewToolbar.forwardOneSecond")}
				>
					<SkipForward className="size-3.5" />
				</Button>
			</div>
			{/* Phải: zoom + toàn màn hình */}
			<div
				className={cn(
					"flex min-w-0 items-center justify-end",
					compact ? "gap-1.5" : "gap-2",
				)}
			>
				<PreviewGuidesControls />
				<ZoomSelect />
				<Separator
					orientation="vertical"
					className={compact ? "h-5" : "h-4"}
				/>
				<Button
					variant="text"
					size="icon"
					className={compact ? "size-7 shrink-0" : undefined}
					onClick={onToggleFullscreen}
					title={t("studio.previewToolbar.fullscreen")}
					aria-label={t("studio.previewToolbar.fullscreen")}
				>
					<HugeiconsIcon icon={FullScreenIcon} className="size-3.5" />
				</Button>
			</div>
		</div>
	);
}

function PreviewGuidesControls() {
	const { t } = useTranslation();
	const rulersVisible = useImageEditorUiStore((state) => state.rulersVisible);
	const setRulersVisible = useImageEditorUiStore((state) => state.setRulersVisible);
	return (
		<div className="flex shrink-0 items-center gap-1">
			<GridPopover>
				<Button
					variant="text"
					size="icon"
					className="size-7"
					title={t("studio.previewToolbar.guides")}
					aria-label={t("studio.previewToolbar.guides")}
				>
					<LayoutGrid className="size-3.5" />
				</Button>
			</GridPopover>
			<Button
				variant={rulersVisible ? "secondary" : "text"}
				size="icon"
				className="size-7"
				title={t("studio.previewToolbar.rulers")}
				aria-label={t("studio.previewToolbar.rulers")}
				aria-pressed={rulersVisible}
				onClick={() => setRulersVisible(!rulersVisible)}
			>
				<Magnet className="size-3.5" />
			</Button>
		</div>
	);
}

function TimecodeDisplay({ compact: _compact = false }: { compact?: boolean }) {
	const editor = useEditor();
	const totalDuration = useEditor((e) => e.timeline.getTotalDuration());
	const fps = useEditor(
		(e) => e.project.getActiveOrNull()?.settings.fps ?? DEFAULT_FPS,
	);
	const [currentTime, setCurrentTime] = useState<MediaTime>(() =>
		editor.playback.getCurrentTime(),
	);

	useEffect(() => {
		const unsubscribeUpdate = editor.playback.onUpdate(setCurrentTime);
		const unsubscribeSeek = editor.playback.onSeek(setCurrentTime);
		return () => {
			unsubscribeUpdate();
			unsubscribeSeek();
		};
	}, [editor.playback]);

	return (
		<div className={CHROME_CHIP_TIMECODE}>
			<EditableTimecode
				time={currentTime}
				duration={totalDuration}
				format="HH:MM:SS:FF"
				fps={fps}
				onTimeChange={({ time }) => editor.playback.seek({ time })}
				className="shrink-0 tabular-nums"
			/>
			{/* màn hẹp: container query ẩn phần "/ tổng" (studio-chrome-refresh.css) */}
			<span className="studio-dock-duration text-muted-foreground shrink-0 px-1">/</span>
			<span className="studio-dock-duration text-muted-foreground truncate tabular-nums">
				{formatTimecode({
					time: totalDuration,
					format: "HH:MM:SS:FF",
					rate: fps,
				})}
			</span>
		</div>
	);
}

function ZoomSelect() {
	const { t } = useTranslation();
	const { isAtFit, zoomPercent, fitToScreen, setViewportPercent } =
		usePreviewViewport();

	const displayLabel = isAtFit
		? t("studio.previewToolbar.fitShort")
		: `${zoomPercent}%`;

	const onValueChange = (value: string) => {
		if (value === "fit") {
			fitToScreen();
		} else {
			setViewportPercent({ percent: Number(value) });
		}
	};

	return (
		<Select
			value={isAtFit ? "fit" : String(zoomPercent)}
			onValueChange={onValueChange}
		>
			<SelectTrigger
				variant="outline"
				className={cn(CHROME_CHIP_NARROW, "shrink-0 tabular-nums")}
				aria-label={t("studio.previewToolbar.zoom")}
			>
				{displayLabel}
			</SelectTrigger>
			<SelectContent className="min-w-[5.5rem]">
				<SelectItem value="fit">
					{t("studio.previewToolbar.fitFrame")}
				</SelectItem>
				<SelectSeparator />
				{PREVIEW_ZOOM_PRESETS.map((preset) => (
					<SelectItem key={preset} value={String(preset)}>
						{preset}%
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

function PlayPauseButton({ compact = false }: { compact?: boolean }) {
	const { t } = useTranslation();
	const isPlaying = useEditor((e) => e.playback.getIsPlaying());

	return (
		<button
			type="button"
			className={
				compact
					? 'studio-playback-toggle studio-pressable grid size-7 shrink-0 place-items-center rounded-full bg-[var(--foreground)] text-[var(--background)] hover:bg-[var(--studio-accent)] hover:text-[var(--primary-foreground)]'
					: 'studio-playback-toggle studio-pressable grid size-9 shrink-0 place-items-center rounded-full bg-[var(--foreground)] text-[var(--background)] hover:bg-[var(--studio-accent)] hover:text-[var(--primary-foreground)]'
			}
			onClick={() => invokeAction("toggle-play")}
			title={t(
				isPlaying
					? "studio.previewToolbar.pause"
					: "studio.previewToolbar.play",
			)}
			aria-label={t(
				isPlaying
					? "studio.previewToolbar.pause"
					: "studio.previewToolbar.play",
			)}
		>
			<HugeiconsIcon
				icon={isPlaying ? PauseIcon : PlayIcon}
				className="size-3.5"
			/>
		</button>
	);
}
