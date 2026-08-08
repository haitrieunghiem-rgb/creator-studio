import type { PointerEvent as ReactPointerEvent } from "react";
import {
	IDLE_GESTURE,
	type CapturedPointerState,
	type GestureSession,
	type Point,
} from "./previewInteractionTypes";

export function movedPastDragThreshold({
	current,
	origin,
	threshold,
}: {
	current: Point;
	origin: Point;
	threshold: Point;
}): boolean {
	return (
		Math.abs(current.x - origin.x) > threshold.x ||
		Math.abs(current.y - origin.y) > threshold.y
	);
}

export function releaseCapturedPointer({
	pointerState,
}: {
	pointerState: CapturedPointerState | null;
}): void {
	if (!pointerState) return;

	if (!pointerState.captureTarget.hasPointerCapture(pointerState.pointerId)) {
		return;
	}

	pointerState.captureTarget.releasePointerCapture(pointerState.pointerId);
}

export function abortDraggingGesture({
	gesture,
	discardPreview,
}: {
	gesture: GestureSession;
	discardPreview: () => void;
}): GestureSession {
	if (gesture.kind === "idle") {
		return gesture;
	}

	if (gesture.kind === "dragging") {
		discardPreview();
	}

	releaseCapturedPointer({ pointerState: gesture });
	return IDLE_GESTURE;
}

export function finishDraggingGesture({
	gesture,
	eventType,
	commitPreview,
	discardPreview,
}: {
	gesture: Extract<GestureSession, { kind: "dragging" }>;
	eventType: ReactPointerEvent["type"];
	commitPreview: () => void;
	discardPreview: () => void;
}): GestureSession {
	if (eventType === "pointercancel") {
		discardPreview();
	} else {
		commitPreview();
	}

	releaseCapturedPointer({ pointerState: gesture });
	return IDLE_GESTURE;
}

export function finishPendingGesture({
	gesture,
	eventType,
}: {
	gesture: Extract<GestureSession, { kind: "pending" }>;
	eventType: ReactPointerEvent["type"];
}): boolean {
	releaseCapturedPointer({ pointerState: gesture });
	return eventType !== "pointercancel";
}
