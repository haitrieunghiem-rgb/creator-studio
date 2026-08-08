import type { MouseEvent as ReactMouseEvent } from "react";
import {
	getVisibleElementsWithBounds,
	type ElementWithBounds,
} from "@v3/preview/element-bounds";
import { hitTest } from "@v3/preview/hit-test";
import type { ElementRef } from "@v3/timeline";
import type {
	EditingTextState,
	Point,
	PreviewInteractionDeps,
	PreviewInteractionDepsRef,
} from "./previewInteractionTypes";

export function isSameElementRef({
	left,
	right,
}: {
	left: ElementRef;
	right: ElementRef;
}): boolean {
	return left.trackId === right.trackId && left.elementId === right.elementId;
}

export function buildDragSelection({
	selectedElements,
	dragTarget,
}: {
	selectedElements: readonly ElementRef[];
	dragTarget: ElementWithBounds;
}): ElementRef[] {
	const dragTargetRef = {
		trackId: dragTarget.trackId,
		elementId: dragTarget.elementId,
	};

	if (
		!selectedElements.some((selectedElement) =>
			isSameElementRef({ left: selectedElement, right: dragTargetRef }),
		)
	) {
		return [dragTargetRef];
	}

	return [
		dragTargetRef,
		...selectedElements.filter(
			(selectedElement) =>
				!isSameElementRef({ left: selectedElement, right: dragTargetRef }),
		),
	];
}

export function getVisibleElements({
	deps,
}: {
	deps: PreviewInteractionDeps;
}): ElementWithBounds[] {
	return getVisibleElementsWithBounds({
		tracks: deps.scene.getTracks(),
		currentTime: deps.scene.getCurrentTime(),
		canvasSize: deps.scene.getCanvasSize(),
		mediaAssets: deps.scene.getMediaAssets(),
	});
}

export function tryBeginTextEdit({
	clientX,
	clientY,
	depsRef,
}: {
	clientX: number;
	clientY: number;
	depsRef: PreviewInteractionDepsRef;
}): EditingTextState | null {
	const deps = depsRef.current;
	if (deps.preview.isMaskMode()) return null;

	const startPos = deps.viewport.screenToCanvas({ clientX, clientY });
	if (!startPos) return null;

	const hit = hitTest({
		canvasX: startPos.x,
		canvasY: startPos.y,
		elementsWithBounds: getVisibleElements({ deps }),
	});

	if (!hit || hit.element.type !== "text") return null;

	deps.preview.setEditingTextTarget({
		trackId: hit.trackId,
		elementId: hit.elementId,
	});
	return {
		trackId: hit.trackId,
		elementId: hit.elementId,
		element: hit.element,
	};
}

export interface ClickCycleState {
	readonly x: number;
	readonly y: number;
	readonly hitKeys: readonly string[];
	readonly index: number;
}

const CLICK_CYCLE_THRESHOLD_PX = 12;

function hitKey(hit: ElementWithBounds): string {
	return `${hit.trackId}:${hit.elementId}`;
}

/** Alt+click hoặc click lặp cùng điểm → xoay lớp chồng; mặc định ưu tiên layer đã chọn. */
export function resolveClickTarget({
	hits,
	preferred,
	origin,
	altKey,
	cycleState,
}: {
	hits: readonly ElementWithBounds[];
	preferred: ElementWithBounds | null;
	origin: Point;
	altKey: boolean;
	cycleState: ClickCycleState | null;
}): { hit: ElementWithBounds | null; nextCycleState: ClickCycleState | null } {
	if (hits.length === 0) {
		return { hit: null, nextCycleState: null };
	}

	const keys = hits.map(hitKey);
	const sameSpot =
		cycleState !== null &&
		Math.hypot(origin.x - cycleState.x, origin.y - cycleState.y) <
			CLICK_CYCLE_THRESHOLD_PX &&
		keys.join("|") === cycleState.hitKeys.join("|");

	const shouldCycle = hits.length > 1 && (altKey || sameSpot);

	if (!shouldCycle) {
		const hit = preferred ?? hits[0] ?? null;
		if (!hit) return { hit: null, nextCycleState: null };
		const index = Math.max(0, hits.findIndex((h) => hitKey(h) === hitKey(hit)));
		return {
			hit,
			nextCycleState:
				hits.length > 1
					? { x: origin.x, y: origin.y, hitKeys: keys, index }
					: null,
		};
	}

	const startIdx =
		cycleState?.index ??
		(preferred
			? hits.findIndex((h) => hitKey(h) === hitKey(preferred))
			: -1);
	const nextIdx = (startIdx + 1 + hits.length) % hits.length;
	const hit = hits[nextIdx] ?? hits[0] ?? null;
	return {
		hit,
		nextCycleState: hit
			? { x: origin.x, y: origin.y, hitKeys: keys, index: nextIdx }
			: null,
	};
}

/** Chọn 1 layer từ timeline → canvas chỉ drag layer đó (trừ khi giữ Alt). */
export function resolveLockedSelectionDragTarget({
	selectedElements,
	visibleElements,
	altKey,
}: {
	selectedElements: readonly ElementRef[];
	visibleElements: ElementWithBounds[];
	altKey: boolean;
}): ElementWithBounds | null {
	if (altKey || selectedElements.length !== 1) return null;
	const sel = selectedElements[0];
	return (
		visibleElements.find(
			(el) =>
				el.trackId === sel.trackId && el.elementId === sel.elementId,
		) ?? null
	);
}

export function applyClickSelection({
	topmostHit,
	selection,
}: {
	topmostHit: ElementWithBounds | null;
	selection: PreviewInteractionDeps["selection"];
}): void {
	if (!topmostHit) {
		selection.clearSelection();
		return;
	}

	selection.setSelected([
		{
			trackId: topmostHit.trackId,
			elementId: topmostHit.elementId,
		},
	]);
}

export function handleDoubleClick({
	event,
	editingTextState,
	depsRef,
}: {
	event: ReactMouseEvent;
	editingTextState: EditingTextState | null;
	depsRef: PreviewInteractionDepsRef;
}): EditingTextState | null {
	if (editingTextState) return editingTextState;
	return tryBeginTextEdit({
		clientX: event.clientX,
		clientY: event.clientY,
		depsRef,
	});
}
