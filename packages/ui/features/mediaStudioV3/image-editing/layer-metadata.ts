import type { TimelineElement } from "@v3/timeline";

export const ELEMENT_LOCKED_PARAM = "studio.locked";
export const ELEMENT_LAYER_ORDER_PARAM = "studio.layerOrder";

export function isElementLocked(element: TimelineElement): boolean {
	return element.params[ELEMENT_LOCKED_PARAM] === true;
}

export function getElementLayerOrder(element: TimelineElement): number | null {
	const value = element.params[ELEMENT_LAYER_ORDER_PARAM];
	return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function sortTrackElementsForRender(elements: readonly TimelineElement[]): TimelineElement[] {
	return [...elements].sort((left, right) => {
		const leftOrder = getElementLayerOrder(left);
		const rightOrder = getElementLayerOrder(right);
		if (leftOrder !== null || rightOrder !== null) {
			const orderDelta = (leftOrder ?? 0) - (rightOrder ?? 0);
			if (orderDelta !== 0) return orderDelta;
		}
		if (left.startTime !== right.startTime) return left.startTime - right.startTime;
		return left.id.localeCompare(right.id);
	});
}
