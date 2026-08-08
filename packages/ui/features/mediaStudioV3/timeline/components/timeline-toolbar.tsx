import { useEditor } from "@v3/editor/use-editor";
import { useTranslation } from "react-i18next";
import { useElementSelection } from "@v3/timeline/hooks/element/use-element-selection";
import {
	TooltipProvider,
	Tooltip,
	TooltipTrigger,
	TooltipContent,
} from "@v3/components/ui/tooltip";
import { Button } from "@v3/components/ui/button";
import {
	SplitButton,
	SplitButtonLeft,
	SplitButtonRight,
	SplitButtonSeparator,
} from "@v3/components/ui/split-button";
import { Slider } from "@v3/components/ui/slider";
import { TIMELINE_ZOOM_BUTTON_FACTOR } from "./interaction";
import { TIMELINE_ZOOM_MAX } from "@v3/timeline/scale";
import { sliderToZoom, zoomToSlider } from "@v3/timeline/zoom-utils";
import { ScenesView } from "@v3/components/editor/scenes-view";
import { type TActionWithOptionalArgs, invokeAction } from "@v3/actions";
import {
	canToggleSourceAudio,
	isSourceAudioSeparated,
} from "@v3/timeline/audio-separation";
import { hasMediaId } from "@v3/timeline";
import { cn } from "@v3/utils/ui";
import { useTimelineStore } from "@v3/timeline/timeline-store";
import { GraphEditorPopover } from "./graph-editor/popover";
import { PopoverTrigger } from "@v3/components/ui/popover";
import { useGraphEditorController } from "./graph-editor/use-controller";
import {
	Activity,
	ArrowLeft,
	ArrowRight,
	BarChart3,
	Bookmark,
	Copy,
	Layers,
	Link,
	Magnet,
	Maximize2,
	Minus,
	Plus,
	Scissors,
	Trash2,
} from "@ui/icons/lucide";

const TL_ICON = "size-3.5 shrink-0";

export function TimelineToolbar({
	zoomLevel,
	minZoom,
	setZoomLevel,
}: {
	zoomLevel: number;
	minZoom: number;
	setZoomLevel: ({ zoom }: { zoom: number }) => void;
}) {
	return (
		<div className="studio-timeline-toolbar studio-chrome-toolbar flex h-9 min-w-0 items-center gap-2 border-b border-border bg-card px-2.5 py-1">
			<TimelineToolbarContent
				zoomLevel={zoomLevel}
				minZoom={minZoom}
				setZoomLevel={setZoomLevel}
			/>
		</div>
	);
}

export function TimelineToolbarContent({
	zoomLevel,
	minZoom,
	setZoomLevel,
	embedded = false,
}: {
	zoomLevel: number;
	minZoom: number;
	setZoomLevel: ({ zoom }: { zoom: number }) => void;
	embedded?: boolean;
}) {
	const handleZoom = ({ direction }: { direction: "in" | "out" }) => {
		const newZoomLevel =
			direction === "in"
				? Math.min(TIMELINE_ZOOM_MAX, zoomLevel * TIMELINE_ZOOM_BUTTON_FACTOR)
				: Math.max(minZoom, zoomLevel / TIMELINE_ZOOM_BUTTON_FACTOR);
		setZoomLevel({ zoom: newZoomLevel });
	};

	const zoomProps = {
		zoomLevel,
		minZoom,
		onZoomChange: (zoom: number) => setZoomLevel({ zoom }),
		onZoom: handleZoom,
	};

	if (embedded) {
		return (
			<div className="studio-timeline-dock-toolbar grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5">
				<div className="studio-timeline-tools-scroll flex min-w-0 items-center gap-1 overflow-x-auto">
					<ToolbarLeftSection />
				</div>
				<div className="flex shrink-0 items-center justify-center gap-1">
					<ToolbarSnapSection />
					<div className="bg-border mx-0.5 h-5 w-px" />
					<ToolbarZoomSection {...zoomProps} />
				</div>
				<div className="flex min-w-0 items-center justify-end">
					<SceneSelector />
				</div>
			</div>
		);
	}

	return (
		<>
			<div className="studio-timeline-tools-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
				<ToolbarLeftSection />
			</div>
			<SceneSelector />
			<ToolbarRightSection {...zoomProps} />
		</>
	);
}

function ToolbarLeftSection() {
	const { t } = useTranslation();
	const editor = useEditor();
	const mediaAssets = useEditor((currentEditor) =>
		currentEditor.media.getAssets(),
	);
	const { selectedElements } = useElementSelection();
	const graphEditor = useGraphEditorController();
	const isCurrentlyBookmarked = useEditor((e) =>
		e.scenes.isBookmarked({ time: e.playback.getCurrentTime() }),
	);
	const selectedElement =
		selectedElements.length === 1
			? (editor.timeline.getElementsWithTracks({
					elements: selectedElements,
				})[0] ?? null)
			: null;
	const selectedMediaAsset = (() => {
		if (!selectedElement) {
			return null;
		}

		const { element } = selectedElement;
		if (!hasMediaId(element)) {
			return null;
		}

		return mediaAssets.find((asset) => asset.id === element.mediaId) ?? null;
	})();
	const canToggleSelectedSourceAudio =
		!!selectedElement &&
		canToggleSourceAudio(selectedElement.element, selectedMediaAsset);
	const isSelectedSourceAudioSeparated =
		selectedElement?.element.type === "video" &&
		isSourceAudioSeparated({
			element: selectedElement.element,
		});
	const sourceAudioLabel = t(
		isSelectedSourceAudioSeparated
			? "studio.timelineToolbar.recoverAudio"
			: "studio.timelineToolbar.extractAudio",
	);

	const handleAction = ({
		action,
		event,
	}: {
		action: TActionWithOptionalArgs;
		event: React.MouseEvent;
	}) => {
		event.stopPropagation();
		invokeAction(action);
	};

	return (
		<div className="flex items-center gap-1">
			<TooltipProvider delayDuration={500}>
				<ToolbarButton
					icon={<Scissors className={TL_ICON} />}
					tooltip={t("studio.timelineToolbar.split")}
					onClick={({ event }) => handleAction({ action: "split", event })}
				/>

				<ToolbarButton
					icon={<ArrowLeft className={TL_ICON} />}
					tooltip={t("studio.timelineToolbar.splitLeft")}
					onClick={({ event }) => handleAction({ action: "split-left", event })}
				/>

				<ToolbarButton
					icon={<ArrowRight className={TL_ICON} />}
					tooltip={t("studio.timelineToolbar.splitRight")}
					onClick={({ event }) =>
						handleAction({ action: "split-right", event })
					}
				/>

				<ToolbarButton
					icon={
						<Link
							className={cn(
								TL_ICON,
								isSelectedSourceAudioSeparated && "opacity-45",
							)}
						/>
					}
					tooltip={sourceAudioLabel}
					disabled={!canToggleSelectedSourceAudio}
					onClick={({ event }) =>
						handleAction({ action: "toggle-source-audio", event })
					}
				/>

				<ToolbarButton
					icon={<Copy className={TL_ICON} />}
					tooltip={t("studio.timelineToolbar.duplicate")}
					onClick={({ event }) =>
						handleAction({ action: "duplicate-selected", event })
					}
				/>

				<ToolbarButton
					icon={<Trash2 className={TL_ICON} />}
					tooltip={t("studio.timelineToolbar.delete")}
					onClick={({ event }) =>
						handleAction({ action: "delete-selected", event })
					}
				/>

				<div className="bg-border mx-1 h-6 w-px" />

				<Tooltip>
					<ToolbarButton
						icon={<Bookmark className={TL_ICON} />}
						isActive={isCurrentlyBookmarked}
						tooltip={t(
							isCurrentlyBookmarked
								? "studio.timelineToolbar.removeBookmark"
								: "studio.timelineToolbar.addBookmark",
						)}
						onClick={({ event }) =>
							handleAction({ action: "toggle-bookmark", event })
						}
					/>
				</Tooltip>

				<GraphEditorPopover
					open={graphEditor.open}
					onOpenChange={graphEditor.onOpenChange}
					value={
						graphEditor.state.status === "ready"
							? graphEditor.state.cubicBezier
							: null
					}
					message={graphEditor.message}
					componentOptions={graphEditor.state.componentOptions}
					activeComponentKey={graphEditor.state.activeComponentKey}
					onActiveComponentKeyChange={graphEditor.onActiveComponentKeyChange}
					onPreviewValue={graphEditor.onPreviewValue}
					onCommitValue={graphEditor.onCommitValue}
					onCancelPreview={graphEditor.onCancelPreview}
				>
					<ToolbarButton
						icon={<BarChart3 className={TL_ICON} />}
						tooltip={graphEditor.tooltip}
						disabled={!graphEditor.canOpen}
						buttonWrapper={(button) =>
							graphEditor.canOpen ? (
								<PopoverTrigger asChild>{button}</PopoverTrigger>
							) : (
								button
							)
						}
					/>
				</GraphEditorPopover>
			</TooltipProvider>
		</div>
	);
}

function SceneSelector() {
	const { t } = useTranslation();
	const editor = useEditor();
	const currentScene = editor.scenes.getActiveSceneOrNull();

	return (
		<div className="shrink-0">
			<SplitButton className="studio-scene-split border-border border">
				<SplitButtonLeft className="max-w-[12rem] truncate">
					{currentScene?.name || t("studio.timelineToolbar.noScene")}
				</SplitButtonLeft>
				<SplitButtonSeparator />
				<ScenesView>
					<SplitButtonRight onClick={() => {}}>
						<Layers className={TL_ICON} />
					</SplitButtonRight>
				</ScenesView>
			</SplitButton>
		</div>
	);
}

function ToolbarSnapSection() {
	const { t } = useTranslation();
	const snappingEnabled = useTimelineStore((s) => s.snappingEnabled);
	const rippleEditingEnabled = useTimelineStore((s) => s.rippleEditingEnabled);
	const toggleSnapping = useTimelineStore((s) => s.toggleSnapping);
	const toggleRippleEditing = useTimelineStore((s) => s.toggleRippleEditing);

	return (
		<TooltipProvider delayDuration={500}>
			<ToolbarButton
				icon={<Magnet className={TL_ICON} />}
				isActive={snappingEnabled}
				tooltip={t("studio.timelineToolbar.snapping")}
				onClick={() => toggleSnapping()}
			/>
			<ToolbarButton
				icon={<Activity className={TL_ICON} />}
				isActive={rippleEditingEnabled}
				tooltip={t("studio.timelineToolbar.ripple")}
				onClick={() => toggleRippleEditing()}
			/>
		</TooltipProvider>
	);
}

function ToolbarZoomSection({
	zoomLevel,
	minZoom,
	onZoomChange,
	onZoom,
}: {
	zoomLevel: number;
	minZoom: number;
	onZoomChange: (zoom: number) => void;
	onZoom: (options: { direction: "in" | "out" }) => void;
}) {
	const { t } = useTranslation();
	return (
		<div className="studio-timeline-zoom-group flex items-center gap-1">
			<Tooltip>
				<TooltipTrigger asChild>
					<Button
						variant="text"
						size="icon"
						className="studio-timeline-icon-btn"
						onClick={() => onZoomChange(minZoom)}
					>
						<Maximize2 className={TL_ICON} />
					</Button>
				</TooltipTrigger>
				<TooltipContent>
					{t("studio.timelineToolbar.fitTimeline")}
				</TooltipContent>
			</Tooltip>
			<Button
				variant="text"
				size="icon"
				className="studio-timeline-icon-btn"
				onClick={() => onZoom({ direction: "out" })}
				title={t("studio.timelineToolbar.zoomOut")}
				aria-label={t("studio.timelineToolbar.zoomOut")}
			>
				<Minus className={TL_ICON} />
			</Button>
			<Slider
				className="studio-timeline-zoom-slider w-28"
				value={[zoomToSlider({ zoomLevel, minZoom })]}
				onValueChange={(values) =>
					onZoomChange(sliderToZoom({ sliderPosition: values[0], minZoom }))
				}
				min={0}
				max={1}
				step={0.005}
				aria-label={t("studio.timelineToolbar.zoom")}
			/>
			<Button
				variant="text"
				size="icon"
				className="studio-timeline-icon-btn"
				onClick={() => onZoom({ direction: "in" })}
				title={t("studio.timelineToolbar.zoomIn")}
				aria-label={t("studio.timelineToolbar.zoomIn")}
			>
				<Plus className={TL_ICON} />
			</Button>
		</div>
	);
}

function ToolbarRightSection({
	zoomLevel,
	minZoom,
	onZoomChange,
	onZoom,
}: {
	zoomLevel: number;
	minZoom: number;
	onZoomChange: (zoom: number) => void;
	onZoom: (options: { direction: "in" | "out" }) => void;
}) {
	return (
		<div className="flex shrink-0 items-center gap-1">
			<ToolbarSnapSection />
			<div className="bg-border mx-1 h-6 w-px" />
			<ToolbarZoomSection
				zoomLevel={zoomLevel}
				minZoom={minZoom}
				onZoomChange={onZoomChange}
				onZoom={onZoom}
			/>
		</div>
	);
}

function ToolbarButton({
	icon,
	tooltip,
	onClick,
	disabled,
	isActive,
	buttonWrapper,
}: {
	icon: React.ReactNode;
	tooltip: string;
	onClick?: ({ event }: { event: React.MouseEvent }) => void;
	disabled?: boolean;
	isActive?: boolean;
	buttonWrapper?: (button: React.ReactElement) => React.ReactElement;
}) {
	const button = (
		<Button
			variant={isActive ? "secondary" : "text"}
			size="icon"
			disabled={disabled}
			onClick={onClick ? (event) => onClick({ event }) : undefined}
			aria-label={tooltip}
			className={cn(
				"studio-timeline-icon-btn rounded-md text-muted-foreground hover:text-foreground",
				isActive && "bg-secondary text-foreground",
				disabled ? "cursor-not-allowed opacity-50" : "",
			)}
		>
			{icon}
		</Button>
	);
	const trigger = disabled ? (
		<span className="inline-flex">{button}</span>
	) : buttonWrapper ? (
		buttonWrapper(button)
	) : (
		button
	);

	return (
		<Tooltip delayDuration={200}>
			<TooltipTrigger asChild>{trigger}</TooltipTrigger>
			<TooltipContent>{tooltip}</TooltipContent>
		</Tooltip>
	);
}
