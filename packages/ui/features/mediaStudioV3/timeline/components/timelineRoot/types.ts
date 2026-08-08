
import type React from "react";
import type { SnapPoint } from "@v3/timeline/snapping";
import type { ElementDragView, DropTarget, TimelineTrack } from "@v3/timeline";
import type { TimelineElement as TimelineElementType } from "@v3/timeline";

// ─── Constants ────────────────────────────────────────────────────────────────

export const TRACKS_CONTAINER_MAX_HEIGHT = 800;
export const FALLBACK_CONTAINER_WIDTH = 1000;
export const TRACKS_CONTAINER_HEIGHT = {
	min: 0,
	max: TRACKS_CONTAINER_MAX_HEIGHT,
};

// ─── Shared prop types ────────────────────────────────────────────────────────

export type OnSnapPointChange = (snapPoint: SnapPoint | null) => void;

export type TimelineTrackRowsProps = {
	mainTrackId: string | null;
	zoomLevel: number;
	dragView: ElementDragView;
	onResizeStart: (params: {
		event: React.MouseEvent;
		element: TimelineElementType;
		track: TimelineTrack;
		side: "left" | "right";
	}) => void;
	onElementMouseDown: (params: {
		event: React.MouseEvent;
		element: TimelineElementType;
		track: TimelineTrack;
	}) => void;
	onElementClick: (params: {
		event: React.MouseEvent;
		element: TimelineElementType;
		track: TimelineTrack;
	}) => void;
	onTrackMouseDown: (event: React.MouseEvent) => void;
	onTrackMouseUp: (event: React.MouseEvent) => void;
	shouldIgnoreClick: () => boolean;
	isDragOver: boolean;
	dropTarget: DropTarget | null;
};

export type TrackLabelsPanelProps = {
	trackLabelsRef: React.RefObject<HTMLDivElement | null>;
	trackLabelsScrollRef: React.RefObject<HTMLDivElement | null>;
	timelineHeaderHeight: number;
	hasHorizontalScrollbar: boolean;
	getTrackExpansionHeight: (trackIndex: number) => number;
};

export type TimelineGutterProps = {
	onMouseDown: (event: React.MouseEvent) => void;
	onClick: (event: React.MouseEvent) => void;
};
