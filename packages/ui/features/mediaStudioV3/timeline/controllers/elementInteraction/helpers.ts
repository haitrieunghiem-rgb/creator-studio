import {
	resolveGroupMove,
	snapGroupEdges,
	type GroupMoveResult,
	type MoveGroup,
} from "@v3/timeline/group-move";
import { BASE_TIMELINE_PIXELS_PER_SECOND } from "@v3/timeline/scale";
import {
	maxMediaTime,
	type MediaTime,
	mediaTime,
	roundFrameTime,
	subMediaTime,
	TICKS_PER_SECOND,
	ZERO_MEDIA_TIME,
} from "@v3/wasm";
import { TIMELINE_DRAG_THRESHOLD_PX } from "@v3/timeline/components/interaction";
import type { FrameRate } from "opencut-wasm";
import { computeDropTarget } from "@v3/timeline/components/drop-target";
import { getMouseTimeFromClientX } from "@v3/timeline/drag-utils";
import type { SnapPoint } from "@v3/timeline/snapping";
import type {
	DropTarget,
	SceneTracks,
	TimelineTrack,
} from "@v3/timeline";
import type {
	DragProgress,
	MousedownSnapshot,
	Point,
	ViewportAdapter,
} from "./types";

// ---------------------------------------------------------------------------
// Pure geometry / math helpers (no `this`, no side-effects)
// ---------------------------------------------------------------------------

export function pixelToClickOffsetTime({
	clientX,
	elementRect,
	zoomLevel,
}: {
	clientX: number;
	elementRect: DOMRect;
	zoomLevel: number;
}): MediaTime {
	const clickOffsetX = clientX - elementRect.left;
	const seconds = clickOffsetX / (BASE_TIMELINE_PIXELS_PER_SECOND * zoomLevel);
	return mediaTime({ ticks: Math.round(seconds * TICKS_PER_SECOND) });
}

export function verticalDirection({
	startMouseY,
	currentMouseY,
}: {
	startMouseY: number;
	currentMouseY: number;
}): "up" | "down" | null {
	if (currentMouseY < startMouseY) return "up";
	if (currentMouseY > startMouseY) return "down";
	return null;
}

export function orderedTracks(sceneTracks: SceneTracks): TimelineTrack[] {
	return [...sceneTracks.overlay, sceneTracks.main, ...sceneTracks.audio];
}

export function movedPastDragThreshold({
	current,
	origin,
}: {
	current: Point;
	origin: Point;
}): boolean {
	return (
		Math.abs(current.x - origin.x) > TIMELINE_DRAG_THRESHOLD_PX ||
		Math.abs(current.y - origin.y) > TIMELINE_DRAG_THRESHOLD_PX
	);
}

export function frameSnappedMouseTime({
	clientX,
	scrollContainer,
	zoomLevel,
	clickOffsetTime,
	fps,
}: {
	clientX: number;
	scrollContainer: HTMLDivElement;
	zoomLevel: number;
	clickOffsetTime: MediaTime;
	fps: FrameRate;
}): MediaTime {
	const mouseTime = getMouseTimeFromClientX({
		clientX,
		containerRect: scrollContainer.getBoundingClientRect(),
		zoomLevel,
		scrollLeft: scrollContainer.scrollLeft,
	});
	const adjusted = maxMediaTime({
		a: ZERO_MEDIA_TIME,
		b: subMediaTime({ a: mouseTime, b: clickOffsetTime }),
	});
	return roundFrameTime({ time: adjusted, fps });
}

export function resolveDropTarget({
	clientX,
	clientY,
	elementId,
	trackId,
	tracks,
	viewport,
	zoomLevel,
	snappedTime,
	verticalDragDirection,
}: {
	clientX: number;
	clientY: number;
	elementId: string;
	trackId: string;
	tracks: SceneTracks;
	viewport: ViewportAdapter;
	zoomLevel: number;
	snappedTime: MediaTime;
	verticalDragDirection: "up" | "down" | null;
}): DropTarget | null {
	const containerRect = viewport
		.getTracksContainerEl()
		?.getBoundingClientRect();
	const scrollContainer = viewport.getTracksScrollEl();
	if (!containerRect || !scrollContainer) return null;

	const sourceTrack = orderedTracks(tracks).find(({ id }) => id === trackId);
	const movingElement = sourceTrack?.elements.find(
		({ id }) => id === elementId,
	);
	if (!movingElement) return null;

	const scrollRect = scrollContainer.getBoundingClientRect();
	const headerHeight =
		viewport.getHeaderEl()?.getBoundingClientRect().height ?? 0;

	return computeDropTarget({
		elementType: movingElement.type,
		mouseX: clientX - scrollRect.left + scrollContainer.scrollLeft,
		mouseY: clientY - scrollRect.top + scrollContainer.scrollTop - headerHeight,
		tracks,
		playheadTime: snappedTime,
		isExternalDrop: false,
		elementDuration: movingElement.duration,
		pixelsPerSecond: BASE_TIMELINE_PIXELS_PER_SECOND,
		zoomLevel,
		startTimeOverride: snappedTime,
		excludeElementId: movingElement.id,
		verticalDragDirection,
	});
}

export function resolveGroupMoveForDrop({
	group,
	tracks,
	anchorStartTime,
	dropTarget,
	reservedNewTrackIds,
}: {
	group: MoveGroup;
	tracks: SceneTracks;
	anchorStartTime: MediaTime;
	dropTarget: DropTarget;
	reservedNewTrackIds: readonly string[];
}): GroupMoveResult | null {
	const newTracksFallback = () =>
		resolveGroupMove({
			group,
			tracks,
			anchorStartTime,
			target: {
				kind: "newTracks",
				anchorInsertIndex: dropTarget.trackIndex,
				newTrackIds: [...reservedNewTrackIds],
			},
		});

	if (dropTarget.isNewTrack) return newTracksFallback();

	const targetTrack = orderedTracks(tracks)[dropTarget.trackIndex];
	if (!targetTrack) return null;

	return (
		resolveGroupMove({
			group,
			tracks,
			anchorStartTime,
			target: { kind: "existingTrack", anchorTargetTrackId: targetTrack.id },
		}) ?? newTracksFallback()
	);
}

// ---------------------------------------------------------------------------
// Snap helper (reads deps object, but still a pure function — no `this`)
// ---------------------------------------------------------------------------

export function computeSnapResult({
	frameSnappedTime,
	group,
	snap,
	input,
	scene,
	viewport,
	playback,
}: {
	frameSnappedTime: MediaTime;
	group: MoveGroup;
	snap: { isEnabled: () => boolean };
	input: { isShiftHeld: () => boolean };
	scene: { getTracks: () => SceneTracks };
	viewport: { getZoomLevel: () => number };
	playback: { getCurrentTime: () => MediaTime };
}): { snappedTime: MediaTime; snapPoint: SnapPoint | null } {
	if (!snap.isEnabled() || input.isShiftHeld()) {
		return { snappedTime: frameSnappedTime, snapPoint: null };
	}

	const result = snapGroupEdges({
		group,
		anchorStartTime: frameSnappedTime,
		tracks: scene.getTracks(),
		playheadTime: playback.getCurrentTime(),
		zoomLevel: viewport.getZoomLevel(),
	});

	return {
		snappedTime: result.snappedAnchorStartTime,
		snapPoint: result.snapPoint,
	};
}

// ---------------------------------------------------------------------------
// Drop-target mutation helper (mutates DragProgress in-place, like original)
// ---------------------------------------------------------------------------

export function applyDropTargetUpdate({
	clientX,
	clientY,
	mousedown,
	drag,
	snappedTime,
	scene,
	viewport,
}: {
	clientX: number;
	clientY: number;
	mousedown: MousedownSnapshot;
	drag: DragProgress;
	snappedTime: MediaTime;
	scene: { getTracks: () => SceneTracks };
	viewport: ViewportAdapter;
}): void {
	const tracks = scene.getTracks();
	const zoomLevel = viewport.getZoomLevel();

	const anchorDropTarget = resolveDropTarget({
		clientX,
		clientY,
		elementId: mousedown.elementId,
		trackId: mousedown.trackId,
		tracks,
		viewport,
		zoomLevel,
		snappedTime,
		verticalDragDirection: verticalDirection({
			startMouseY: mousedown.origin.y,
			currentMouseY: clientY,
		}),
	});

	const nextGroupMoveResult = anchorDropTarget
		? resolveGroupMoveForDrop({
				group: drag.moveGroup,
				tracks,
				anchorStartTime: snappedTime,
				dropTarget: anchorDropTarget,
				reservedNewTrackIds: drag.reservedNewTrackIds,
			})
		: null;

	drag.groupMoveResult = nextGroupMoveResult;
	drag.dropTarget =
		anchorDropTarget && (anchorDropTarget.isNewTrack || !nextGroupMoveResult)
			? { ...anchorDropTarget, isNewTrack: true }
			: null;
}
