/**
 * Element selection helpers (visibility / mute toggles).
 */
import type { EditorCore } from "@v3/core";
import {
	canElementBeHidden,
	canElementHaveAudio,
} from "@v3/timeline/element-utils";
import { isElementMuted } from "@v3/timeline/audio-state";
import { getElementByRef } from "./shared";

export function execToggleElementsVisibility(
	updateElements: (args: {
		updates: Array<{
			trackId: string;
			elementId: string;
			patch: Partial<import("@v3/timeline").TimelineElement>;
		}>;
	}) => void,
	editor: EditorCore,
	{
		elements,
	}: {
		elements: { trackId: string; elementId: string }[];
	},
): void {
	const shouldHide = elements.some(({ trackId, elementId }) => {
		const element = getElementByRef({ editor, trackId, elementId });
		return element && canElementBeHidden(element) && !element.hidden;
	});

	const nextUpdates = elements.flatMap(({ trackId, elementId }) => {
		const element = getElementByRef({ editor, trackId, elementId });
		if (!element || !canElementBeHidden(element)) {
			return [];
		}

		return [
			{
				trackId,
				elementId,
				patch: { hidden: shouldHide },
			},
		];
	});

	updateElements({ updates: nextUpdates });
}

export function execToggleElementsMuted(
	updateElements: (args: {
		updates: Array<{
			trackId: string;
			elementId: string;
			patch: Partial<import("@v3/timeline").TimelineElement>;
		}>;
	}) => void,
	editor: EditorCore,
	{
		elements,
	}: {
		elements: { trackId: string; elementId: string }[];
	},
): void {
	const shouldMute = elements.some(({ trackId, elementId }) => {
		const element = getElementByRef({ editor, trackId, elementId });
		return element && canElementHaveAudio(element) && !isElementMuted({ element });
	});

	const nextUpdates = elements.flatMap(({ trackId, elementId }) => {
		const element = getElementByRef({ editor, trackId, elementId });
		if (!element || !canElementHaveAudio(element)) {
			return [];
		}

		return [
			{
				trackId,
				elementId,
				patch: { params: { muted: shouldMute } },
			},
		];
	});

	updateElements({ updates: nextUpdates });
}
