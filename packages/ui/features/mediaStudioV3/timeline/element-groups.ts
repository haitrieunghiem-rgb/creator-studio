import type { ElementRef, SceneTracks, TimelineElement } from "./types";

export const ELEMENT_GROUP_PARAM = "studio.groupId";

export function getElementGroupId(element: TimelineElement): string | null {
	const value = element.params[ELEMENT_GROUP_PARAM];
	return typeof value === "string" && value.length > 0 ? value : null;
}

export function expandElementGroupSelection({
	tracks,
	elements,
}: {
	tracks: SceneTracks;
	elements: ElementRef[];
}): ElementRef[] {
	if (elements.length !== 1) return elements;
	const selected = elements[0];
	const orderedTracks = [...tracks.overlay, tracks.main, ...tracks.audio];
	const selectedElement = orderedTracks
		.find((track) => track.id === selected.trackId)
		?.elements.find((element) => element.id === selected.elementId);
	if (!selectedElement) return elements;
	const groupId = getElementGroupId(selectedElement);
	if (!groupId) return elements;

	return orderedTracks.flatMap((track) => track.elements
		.filter((element) => getElementGroupId(element) === groupId)
		.map((element) => ({ trackId: track.id, elementId: element.id })));
}
