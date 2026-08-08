
import { useCallback, useMemo } from "react";
import {
	ContextMenu,
	ContextMenuTrigger,
} from "@v3/components/ui/context-menu";
import { TrackContextMenuContent } from "../track-context-menu";
import { TimelineTrackContent } from "../timeline-track";
import { useEditor } from "@v3/editor/use-editor";
import { useTimelineStore } from "@v3/timeline/timeline-store";
import { useElementSelection } from "@v3/timeline/hooks/element/use-element-selection";
import type { TimelineTrack } from "@v3/timeline";
import {
	TIMELINE_CONTENT_TOP_PADDING_PX,
} from "../layout";
import {
	getTrackHeight,
	getCumulativeHeightBefore,
} from "../track-layout";
import { SELECTED_TRACK_ROW_CLASS } from "../theme";
import { computeTrackExpansionHeight } from "../expanded-layout";
import { cn } from "@v3/utils/ui";
import type { TimelineTrackRowsProps } from "./types";
import type { MediaTime } from "@v3/wasm";
import { getSourceTrimTrackHeight } from "../timelineElement/SourceTrimLane";

export function TimelineTrackRows({
	mainTrackId,
	zoomLevel,
	dragView,
	onResizeStart,
	onElementMouseDown,
	onElementClick,
	onTrackMouseDown,
	onTrackMouseUp,
	shouldIgnoreClick,
	isDragOver,
	dropTarget,
}: TimelineTrackRowsProps) {
	const scene = useEditor((e) => e.scenes.getActiveSceneOrNull());
	const mediaAssets = useEditor((e) => e.media.getAssets());
	const tracks = useMemo<TimelineTrack[]>(
		() =>
			scene
				? [...scene.tracks.overlay, scene.tracks.main, ...scene.tracks.audio]
				: [],
		[scene],
	);
	const { selectedElements } = useElementSelection();
	const tracksWithSelection = useMemo(
		() => new Set(selectedElements.map((el) => el.trackId)),
		[selectedElements],
	);

	const expandedElementIds = useTimelineStore((s) => s.expandedElementIds);

	const getTrackExpansionHeight = useCallback(
		(trackIndex: number) => {
			const track = tracks[trackIndex];
			if (!track) return 0;
			return computeTrackExpansionHeight({ track, expandedElementIds }) + getSourceTrimTrackHeight({
				track,
				selectedElements,
				mediaAssets,
			});
		},
		[tracks, expandedElementIds, mediaAssets, selectedElements],
	);

	const draggingElementIds = useMemo(
		() =>
			dragView.kind === "dragging"
			? dragView.memberTimeOffsets
			: (null as ReadonlyMap<string, MediaTime> | null),
		[dragView],
	);
	const sortedTracks = useMemo(() => {
		if (!draggingElementIds)
			return tracks.map((track, index) => ({ track, index }));
		return [...tracks]
			.map((track, index) => ({ track, index }))
			.sort((a, b) => {
				const aHasDragged = a.track.elements.some((element) =>
					draggingElementIds.has(element.id),
				);
				const bHasDragged = b.track.elements.some((element) =>
					draggingElementIds.has(element.id),
				);
				if (aHasDragged) return 1;
				if (bHasDragged) return -1;
				return 0;
			});
	}, [tracks, draggingElementIds]);

	return (
		<>
			{sortedTracks.map(({ track, index }) => (
				<ContextMenu key={track.id}>
					<ContextMenuTrigger asChild>
						<div
							className={cn(
								"absolute right-0 left-0 transition-colors",
								tracksWithSelection.has(track.id) && [SELECTED_TRACK_ROW_CLASS, "z-[1]"],
							)}
							style={{
								top: `${TIMELINE_CONTENT_TOP_PADDING_PX + getCumulativeHeightBefore({ tracks, trackIndex: index, getExtraHeight: getTrackExpansionHeight })}px`,
								height: `${getTrackHeight({ type: track.type }) + getTrackExpansionHeight(index)}px`,
							}}
						>
							<TimelineTrackContent
								track={track}
								zoomLevel={zoomLevel}
								dragView={dragView}
								onResizeStart={onResizeStart}
								onElementMouseDown={onElementMouseDown}
								onElementClick={onElementClick}
								onTrackMouseDown={onTrackMouseDown}
								onTrackMouseUp={onTrackMouseUp}
								shouldIgnoreClick={shouldIgnoreClick}
								targetElementId={
									isDragOver
										? (dropTarget?.targetElement?.elementId ?? null)
										: null
								}
							/>
						</div>
					</ContextMenuTrigger>
					<TrackContextMenuContent track={track} mainTrackId={mainTrackId} />
				</ContextMenu>
			))}
		</>
	);
}
