
import { useEditor } from "@v3/editor/use-editor";
import { useAssetsPanelStore } from "@v3/components/editor/panels/assets/assets-panel-store";
import { useElementPreview } from "@v3/timeline/hooks/use-element-preview";
import {
	useKeyframeDrag,
} from "@v3/timeline/hooks/element/use-keyframe-drag";
import { useKeyframeBoxSelect } from "@v3/timeline/hooks/element/use-keyframe-box-select";
import { getElementKeyframes } from "@v3/animation";
import {
	canElementHaveAudio,
	canElementBeHidden,
	timelineTimeToPixels,
	timelineTimeToSnappedPixels,
	getTimelinePixelsPerSecond,
	hasMediaId,
} from "@v3/timeline";
import { getTrackHeight } from "./track-layout";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuLabel,
	ContextMenuSeparator,
	ContextMenuTrigger,
} from "@v3/components/ui/context-menu";
import type {
	TimelineElement as TimelineElementType,
	TimelineTrack,
	ElementDragView,
} from "@v3/timeline";
import type { MediaAsset } from "@v3/media/types";
import { mediaSupportsAudio } from "@v3/media/media-utils";
import {
	canToggleSourceAudio,
	isSourceAudioSeparated,
} from "@v3/timeline/audio-separation";
import { isElementMuted } from "@v3/timeline/audio-state";
import { addMediaTime } from "@v3/wasm";
import {
	invokeAction,
} from "@v3/actions";
import { useElementSelection } from "@v3/timeline/hooks/element/use-element-selection";
import {
	ScissorIcon,
	Exchange01Icon,
	KeyframeIcon,
	Search01Icon,
	Copy01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@v3/compat/hugeicons";
import { useMemo } from "react";
import { useTimelineStore } from "@v3/timeline/timeline-store";
import {
	getExpandedRows,
	getExpansionHeight,
} from "./expanded-layout";
import { ElementVolumeContextMenuSection } from "./track-volume-context-menu";

// ─── Sub-folder imports ───────────────────────────────────────────────────────

import { PixelsPerSecondContext } from "./timelineElement/PixelsPerSecondContext";
import { ElementInner } from "./timelineElement/ElementInner";
import {
	SourceTrimLane,
	SOURCE_TRIM_LANE_HEIGHT,
	shouldShowSourceTrimLane,
} from "./timelineElement/SourceTrimLane";
import { KeyframeIndicators, ExpandedKeyframeLanes } from "./timelineElement/KeyframeIndicators";
import {
	ActionMenuItem,
	CopyMenuItem,
	MuteMenuItem,
	VisibilityMenuItem,
	DeleteMenuItem,
	getTimelineElementContextLabel,
} from "./timelineElement/ContextMenuItems";

// ─── Helpers (public API re-exported; also used internally) ──────────────────

import {
	buildKeyframeIndicator,
	getKeyframeIndicators,
	getDisplayShortcut,
} from "./timelineElement/helpers";

export { buildKeyframeIndicator, getKeyframeIndicators, getDisplayShortcut };

// ─── Props ────────────────────────────────────────────────────────────────────

interface TimelineElementProps {
	element: TimelineElementType;
	track: TimelineTrack;
	zoomLevel: number;
	isSelected: boolean;
	onResizeStart: (params: {
		event: React.MouseEvent;
		element: TimelineElementType;
		track: TimelineTrack;
		side: "left" | "right";
	}) => void;
	onElementMouseDown: (params: {
		event: React.MouseEvent;
		element: TimelineElementType;
	}) => void;
	onElementClick: (params: {
		event: React.MouseEvent;
		element: TimelineElementType;
	}) => void;
	dragView: ElementDragView;
	isDropTarget?: boolean;
}

// ─── TimelineElement (main export) ───────────────────────────────────────────

export function TimelineElement({
	element,
	track,
	zoomLevel,
	isSelected,
	onResizeStart,
	onElementMouseDown,
	onElementClick,
	dragView,
	isDropTarget = false,
}: TimelineElementProps) {
	const mediaAssets = useEditor((e) => e.media.getAssets());
	const { selectedElements } = useElementSelection();
	const requestRevealMedia = useAssetsPanelStore((s) => s.requestRevealMedia);
	const { renderElement } = useElementPreview({
		trackId: track.id,
		elementId: element.id,
		fallback: element,
	});

	let mediaAsset: MediaAsset | null = null;

	if (hasMediaId(element)) {
		mediaAsset =
			mediaAssets.find((asset) => asset.id === element.mediaId) ?? null;
	}

	const hasAudio = mediaSupportsAudio({ media: mediaAsset });
	const hasPlayableAudio =
		element.type === "audio" || (canElementHaveAudio(element) && hasAudio);

	const isCurrentElementSelected = selectedElements.some(
		(selected) =>
			selected.elementId === element.id && selected.trackId === track.id,
	);

	const isDragging = dragView.kind === "dragging";
	const dragTimeOffset = isDragging
		? dragView.memberTimeOffsets.get(element.id)
		: undefined;
	const isBeingDragged = dragTimeOffset !== undefined;
	const dragOffsetY =
		isDragging && isBeingDragged
			? dragView.currentMouseY - dragView.startMouseY
			: 0;
	const elementStartTime =
		isDragging && isBeingDragged
			? addMediaTime({ a: dragView.currentTime, b: dragTimeOffset })
			: renderElement.startTime;
	const displayedStartTime = elementStartTime;
	const displayedDuration = renderElement.duration;
	const elementWidth = timelineTimeToPixels({
		time: displayedDuration,
		zoomLevel,
	});
	const timelinePixelsPerSecond = getTimelinePixelsPerSecond({ zoomLevel });
	const elementLeft = timelineTimeToSnappedPixels({
		time: displayedStartTime,
		zoomLevel,
	});
	const keyframeIndicators = isSelected
		? getKeyframeIndicators({
				keyframes: getElementKeyframes({ animations: element.animations }),
				trackId: track.id,
				elementId: element.id,
				displayedStartTime,
				zoomLevel,
				elementLeft,
				elementWidth,
			})
		: [];

	const {
		keyframeDragState,
		handleKeyframeMouseDown,
		handleKeyframeClick,
		getVisualOffsetPx,
	} = useKeyframeDrag({ zoomLevel, element, displayedStartTime });

	const elementKeyframes = getElementKeyframes({
		animations: element.animations,
	});

	const isExpanded = useTimelineStore((s) =>
		s.expandedElementIds.has(element.id),
	);
	const toggleElementExpanded = useTimelineStore(
		(s) => s.toggleElementExpanded,
	);
	const expandedRows = useMemo(
		() =>
			isExpanded ? getExpandedRows({ animations: element.animations }) : [],
		[isExpanded, element.animations],
	);

	const {
		containerRef: expandedLanesRef,
		selectionBox: keyframeSelectionBox,
		isBoxSelecting: isKeyframeBoxSelecting,
		handleExpandedAreaMouseDown,
		handleExpandedAreaClick,
	} = useKeyframeBoxSelect({
		trackId: track.id,
		elementId: element.id,
		rows: expandedRows,
		keyframes: elementKeyframes,
		displayedStartTime,
		zoomLevel,
		elementLeft,
	});

	const handleRevealInMedia = ({ event }: { event: React.MouseEvent }) => {
		event.stopPropagation();
		if (hasMediaId(element)) {
			requestRevealMedia(element.mediaId);
		}
	};

	const isMuted = canElementHaveAudio(element) && isElementMuted({ element });
	const canToggleCurrentSourceAudio =
		selectedElements.length === 1 &&
		isCurrentElementSelected &&
		canToggleSourceAudio(element, mediaAsset);
	const isElementSourceAudioSeparated =
		element.type === "video" && isSourceAudioSeparated({ element });
	const contextLabel = getTimelineElementContextLabel({
		elementType: element.type,
		trackName: track.name,
		selectedCount: selectedElements.length,
	});
	const hasKeyframes = elementKeyframes.length > 0;
	const expansionHeight = getExpansionHeight({ rows: expandedRows });
	const baseTrackHeight = getTrackHeight({ type: track.type });
	const showSourceTrim =
		isCurrentElementSelected &&
		selectedElements.length === 1 &&
		shouldShowSourceTrimLane(
			element,
			mediaAsset?.type === "video" ? mediaAsset.duration : undefined,
		);
	const sourceTrimHeight = showSourceTrim ? SOURCE_TRIM_LANE_HEIGHT : 0;
	const stackHeight = baseTrackHeight + expansionHeight + sourceTrimHeight;

	const expandedContent =
		isExpanded && expandedRows.length > 0 ? (
			<ExpandedKeyframeLanes
				rows={expandedRows}
				keyframes={elementKeyframes}
				trackId={track.id}
				elementId={element.id}
				displayedStartTime={displayedStartTime}
				zoomLevel={zoomLevel}
				elementLeft={elementLeft}
				keyframeDragState={keyframeDragState}
				onKeyframeMouseDown={handleKeyframeMouseDown}
				onKeyframeClick={handleKeyframeClick}
				getVisualOffsetPx={getVisualOffsetPx}
				containerRef={expandedLanesRef}
				onLaneMouseDown={handleExpandedAreaMouseDown}
				onLaneClick={handleExpandedAreaClick}
				selectionBox={keyframeSelectionBox}
				isBoxSelecting={isKeyframeBoxSelecting}
			/>
		) : null;

	return (
		<PixelsPerSecondContext.Provider value={timelinePixelsPerSecond}>
			<ContextMenu>
				<ContextMenuTrigger asChild>
					<div
						className="absolute top-0 select-none overflow-visible"
						style={{
							left: `${elementLeft}px`,
							width: `${elementWidth}px`,
							zIndex: showSourceTrim ? 2 : undefined,
							height:
								expandedRows.length > 0 || showSourceTrim
									? `${stackHeight}px`
									: "100%",
							transform:
								isDragging && isBeingDragged
									? `translate3d(0, ${dragOffsetY}px, 0)`
									: undefined,
						}}
					>
						<ElementInner
							element={element}
							displayElement={renderElement}
							track={track}
							isSelected={isSelected}
							isExpanded={expandedRows.length > 0}
							baseTrackHeight={baseTrackHeight}
							expandedContent={expandedContent}
							onElementClick={onElementClick}
							onElementMouseDown={onElementMouseDown}
							onResizeStart={onResizeStart}
							isDropTarget={isDropTarget}
						/>
						{showSourceTrim && (
							<div
								className="absolute inset-x-0 overflow-visible"
								style={{ top: `${baseTrackHeight + expansionHeight}px` }}
							>
								<SourceTrimLane
									element={element}
									trackId={track.id}
									pixelsPerSecond={timelinePixelsPerSecond}
									mediaDurationSec={mediaAsset?.type === "video" ? mediaAsset.duration : undefined}
								/>
							</div>
						)}
						{isSelected && (
							<div
								className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden"
								style={{ height: `${baseTrackHeight}px` }}
							>
								<KeyframeIndicators
									indicators={keyframeIndicators}
									dragState={keyframeDragState}
									displayedStartTime={displayedStartTime}
									elementLeft={elementLeft}
									onKeyframeMouseDown={handleKeyframeMouseDown}
									onKeyframeClick={handleKeyframeClick}
									getVisualOffsetPx={getVisualOffsetPx}
								/>
							</div>
						)}
					</div>
				</ContextMenuTrigger>
				<ContextMenuContent className="w-56">
					<ContextMenuLabel className="min-w-0 gap-2">
						<span className="shrink-0">{contextLabel}</span>
						<span className="min-w-0 truncate text-kb-2xs font-normal text-muted-foreground">
							{mediaAsset?.name ?? element.name}
						</span>
					</ContextMenuLabel>
					<ContextMenuSeparator />
					<ActionMenuItem
						action="split"
						data-menu-tone="pink"
						icon={<HugeiconsIcon icon={ScissorIcon} />}
					>
						Cắt tại playhead
					</ActionMenuItem>
					<CopyMenuItem />
					{selectedElements.length === 1 && (
						<ActionMenuItem
							action="duplicate-selected"
							data-menu-tone="orange"
							icon={<HugeiconsIcon icon={Copy01Icon} />}
						>
							Nhân bản
						</ActionMenuItem>
					)}
					{hasPlayableAudio && (
						<MuteMenuItem
							isMultipleSelected={selectedElements.length > 1}
							isCurrentElementSelected={isCurrentElementSelected}
							isMuted={isMuted}
						/>
					)}
					{hasPlayableAudio && (
						<ElementVolumeContextMenuSection
							trackId={track.id}
							elementId={element.id}
							clipName={mediaAsset?.name ?? element.name}
						/>
					)}
					{canToggleCurrentSourceAudio && (
						<ContextMenuItem
							data-menu-tone="orange"
							icon={
								<HugeiconsIcon
									icon={
										isElementSourceAudioSeparated ? Exchange01Icon : ScissorIcon
									}
								/>
							}
							onClick={(event: React.MouseEvent) => {
								event.stopPropagation();
								invokeAction("toggle-source-audio");
							}}
						>
							{isElementSourceAudioSeparated
								? "Ghép lại âm thanh gốc"
								: "Tách âm thanh"}
						</ContextMenuItem>
					)}
					{canElementBeHidden(element) && (
						<VisibilityMenuItem
							element={element}
							isMultipleSelected={selectedElements.length > 1}
							isCurrentElementSelected={isCurrentElementSelected}
						/>
					)}
					{hasKeyframes && (
						<ContextMenuItem
							data-menu-tone="yellow"
							icon={<HugeiconsIcon icon={KeyframeIcon} />}
							onClick={(event: React.MouseEvent) => {
								event.stopPropagation();
								toggleElementExpanded(element.id);
							}}
						>
							{isExpanded ? "Thu gọn keyframe" : "Mở keyframe"}
						</ContextMenuItem>
					)}
					{selectedElements.length === 1 && hasMediaId(element) && (
						<>
							<ContextMenuItem
								data-menu-tone="cyan"
								icon={<HugeiconsIcon icon={Search01Icon} />}
								onClick={(event: React.MouseEvent) =>
									handleRevealInMedia({ event })
								}
							>
								Hiện trong Media
							</ContextMenuItem>
						</>
					)}
					<ContextMenuSeparator />
					<DeleteMenuItem
						isMultipleSelected={selectedElements.length > 1}
						isCurrentElementSelected={isCurrentElementSelected}
						contextLabel={contextLabel}
						selectedCount={selectedElements.length}
					/>
				</ContextMenuContent>
			</ContextMenu>
		</PixelsPerSecondContext.Provider>
	);
}
