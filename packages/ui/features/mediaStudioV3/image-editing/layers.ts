import type { AudioElement, SceneTracks, TimelineElement } from "@v3/timeline";
import { updateElementInSceneTracks } from "@v3/timeline";
import { getElementGroupId } from "@v3/timeline/element-groups";
import { ELEMENT_LAYER_ORDER_PARAM, isElementLocked, sortTrackElementsForRender } from "./layer-metadata";

export type SceneLayer = {
	trackId: string;
	trackName: string;
	elementId: string;
	element: Exclude<TimelineElement, AudioElement>;
	hidden: boolean;
	trackHidden: boolean;
	locked: boolean;
	groupId: string | null;
	canReorder: boolean;
};

function isSceneLayer(element: TimelineElement): element is Exclude<TimelineElement, AudioElement> {
	return element.type !== "audio";
}

export function getSceneLayers({
	tracks,
	currentTime,
}: {
	tracks: SceneTracks;
	currentTime: number;
}): SceneLayer[] {
	const orderedTracks = [...tracks.overlay, tracks.main];
	return orderedTracks.flatMap((track) => sortTrackElementsForRender(track.elements)
		.filter(isSceneLayer)
		.filter((element) => currentTime >= element.startTime && currentTime < element.startTime + element.duration)
		.reverse()
		.map((element) => ({
			trackId: track.id,
			trackName: track.name,
			elementId: element.id,
			element,
			hidden: ("hidden" in track && !!track.hidden) || ("hidden" in element && !!element.hidden),
			trackHidden: "hidden" in track && !!track.hidden,
			locked: isElementLocked(element),
			groupId: getElementGroupId(element),
			canReorder: track.id !== tracks.main.id,
		})));
}

export function moveLayerTrack({
	tracks,
	trackId,
	direction,
}: {
	tracks: SceneTracks;
	trackId: string;
	direction: "up" | "down";
}): SceneTracks {
	const index = tracks.overlay.findIndex((track) => track.id === trackId);
	if (index < 0) return tracks;
	const target = direction === "up" ? index - 1 : index + 1;
	return moveLayerTrackToIndex({ tracks, trackId, targetIndex: target });
}

export function moveLayerTrackToIndex({
	tracks,
	trackId,
	targetIndex,
}: {
	tracks: SceneTracks;
	trackId: string;
	targetIndex: number;
}): SceneTracks {
	const index = tracks.overlay.findIndex((track) => track.id === trackId);
	if (index < 0 || targetIndex < 0 || targetIndex >= tracks.overlay.length || index === targetIndex) return tracks;
	const overlay = [...tracks.overlay];
	const [track] = overlay.splice(index, 1);
	if (!track) return tracks;
	overlay.splice(targetIndex, 0, track);
	return { ...tracks, overlay };
}

export function moveLayerElementBefore({
	tracks,
	trackId,
	elementId,
	targetElementId,
}: {
	tracks: SceneTracks;
	trackId: string;
	elementId: string;
	targetElementId: string;
}): SceneTracks {
	const track = tracks.overlay.find((item) => item.id === trackId);
	if (!track || elementId === targetElementId) return tracks;
	const topToBottom = sortTrackElementsForRender(track.elements).reverse();
	const sourceIndex = topToBottom.findIndex((element) => element.id === elementId);
	if (sourceIndex < 0 || !topToBottom.some((element) => element.id === targetElementId)) return tracks;
	const [source] = topToBottom.splice(sourceIndex, 1);
	if (!source) return tracks;
	const targetIndex = topToBottom.findIndex((element) => element.id === targetElementId);
	topToBottom.splice(targetIndex, 0, source);
	return topToBottom.reduce((nextTracks, element, index) => updateElementInSceneTracks({
		tracks: nextTracks,
		trackId,
		elementId: element.id,
		update: (current) => ({
			...current,
			params: { ...current.params, [ELEMENT_LAYER_ORDER_PARAM]: topToBottom.length - index },
		}),
	}), tracks);
}
