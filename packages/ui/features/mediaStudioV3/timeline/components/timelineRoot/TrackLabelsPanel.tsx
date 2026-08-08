
import { useMemo } from "react";
import {
	Delete02Icon,
	ViewIcon,
	ViewOffSlashIcon,
	VolumeHighIcon,
	VolumeOffIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@v3/compat/hugeicons";
import {
	ContextMenu,
	ContextMenuTrigger,
} from "@v3/components/ui/context-menu";
import { TimelineTrackToggleButton } from "../timeline-track-toggle";
import { TrackContextMenuContent } from "../track-context-menu";
import { useEditor } from "@v3/editor/use-editor";
import { useTimelineStore } from "@v3/timeline/timeline-store";
import { useElementSelection } from "@v3/timeline/hooks/element/use-element-selection";
import type { TimelineTrack } from "@v3/timeline";
import { canTrackHaveAudio, canTrackBeHidden } from "@v3/timeline";
import {
	TIMELINE_SCROLLBAR_SIZE_PX,
	TIMELINE_TRACK_GAP_PX,
	TIMELINE_TRACK_LABELS_COLUMN_WIDTH_PX,
} from "../layout";
import { getTrackHeight } from "../track-layout";
import { SELECTED_TRACK_ROW_CLASS } from "../theme";
import { getTrackExpandedRows } from "../expanded-layout";
import { cn } from "@v3/utils/ui";
import { findElementAtTimeOnTrack } from "@v3/timeline/findElementAtTimeOnTrack";
import type { TrackLabelsPanelProps } from "./types";
import { TrackIcon, PropertyTree } from "./TrackLabelHelpers";

export function TrackLabelsPanel({
	trackLabelsRef,
	trackLabelsScrollRef,
	timelineHeaderHeight,
	hasHorizontalScrollbar,
	getTrackExpansionHeight,
}: TrackLabelsPanelProps) {
	const editor = useEditor();
	const scene = useEditor((e) => e.scenes.getActiveSceneOrNull());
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
	const currentTime = useEditor((e) => e.playback.getCurrentTime());

	const selectTrackElementAtPlayhead = (track: TimelineTrack) => {
		const element = findElementAtTimeOnTrack({ track, time: currentTime });
		if (!element) return;
		editor.selection.setSelectedElements({
			elements: [{ trackId: track.id, elementId: element.id }],
		});
	};
	const trackExpandedRowsMap = useMemo(
		() =>
			tracks.map((track) =>
				getTrackExpandedRows({ track, expandedElementIds }),
			),
		[tracks, expandedElementIds],
	);

	return (
		<div
			className="flex shrink-0 flex-col border-r border-border bg-card"
			style={{ width: `${TIMELINE_TRACK_LABELS_COLUMN_WIDTH_PX}px` }}
		>
			<div
				className="shrink-0"
				style={{ height: timelineHeaderHeight || 48 }}
			/>
			<div ref={trackLabelsRef} className="flex-1 overflow-hidden">
				<div ref={trackLabelsScrollRef} className="size-full overflow-hidden">
					{tracks.length > 0 && (
						<div
							className="flex flex-col"
							style={{ gap: `${TIMELINE_TRACK_GAP_PX}px` }}
						>
							{tracks.map((track, index) => {
								const expandedRows = trackExpandedRowsMap[index];
								const baseHeight = getTrackHeight({ type: track.type });

								return (
									<div
										key={track.id}
										className={cn(
											"group flex flex-col",
											tracksWithSelection.has(track.id) &&
												SELECTED_TRACK_ROW_CLASS,
										)}
										style={{
											height: `${baseHeight + getTrackExpansionHeight(index)}px`,
										}}
									>
										<ContextMenu>
											<ContextMenuTrigger asChild>
												<div
													role="button"
													tabIndex={0}
													title={`${track.name || track.type} — bấm chọn clip tại playhead`}
													className="flex shrink-0 cursor-pointer items-center justify-end gap-2 px-3"
													style={{ height: `${baseHeight}px` }}
													onClick={() => selectTrackElementAtPlayhead(track)}
													onKeyDown={(event) => {
														if (event.key !== "Enter" && event.key !== " ") return;
														event.preventDefault();
														selectTrackElementAtPlayhead(track);
													}}
												>
													{canTrackHaveAudio(track) && (
														<TimelineTrackToggleButton
															kind="mute"
															isOff={track.muted}
															icons={{
																on: VolumeHighIcon,
																off: VolumeOffIcon,
															}}
															titleOn="Tắt tiếng track"
															titleOff="Bật tiếng track"
															onClick={() => {
																editor.timeline.toggleTrackMute({
																	trackId: track.id,
																});
															}}
														/>
													)}
													{canTrackBeHidden(track) && (
														<TimelineTrackToggleButton
															kind="visibility"
															isOff={track.hidden}
															icons={{
																on: ViewIcon,
																off: ViewOffSlashIcon,
															}}
															titleOn="Ẩn track"
															titleOff="Hiện track"
															onClick={() => {
																editor.timeline.toggleTrackVisibility(
																	{
																		trackId: track.id,
																	},
																);
															}}
														/>
													)}
													<TrackIcon track={track} />
												</div>
											</ContextMenuTrigger>
											<TrackContextMenuContent track={track} />
										</ContextMenu>
										{expandedRows.length > 0 && (
											<PropertyTree rows={expandedRows} />
										)}
									</div>
								);
							})}
						</div>
					)}
				</div>
			</div>
			<div
				className="bg-background shrink-0"
				style={{
					height: hasHorizontalScrollbar ? TIMELINE_SCROLLBAR_SIZE_PX : 0,
				}}
			/>
		</div>
	);
}
