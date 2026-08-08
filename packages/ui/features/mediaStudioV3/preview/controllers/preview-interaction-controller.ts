/** Barrel — public API giữ nguyên; logic tách panZoom / select / transform. */
export type {
	EditingTextState,
	PreviewViewportAdapter,
	InputAdapter,
	SceneReader,
	SelectionApi,
	TimelinePreviewUpdate,
	TimelineOps,
	PlaybackApi,
	PreviewOptions,
	PreviewInteractionDeps,
	PreviewInteractionDepsRef,
} from "./previewInteractionTypes";

import type {
	PointerEvent as ReactPointerEvent,
	MouseEvent as ReactMouseEvent,
} from "react";
import {
	getHitElements,
	resolvePreferredHit,
} from "@v3/preview/hit-test";
import {
	IDLE_GESTURE,
	PRIMARY_POINTER_BUTTON,
	DRAG_THRESHOLD_SCREEN_PIXELS,
	type EditingTextState,
	type GestureSession,
	type PreviewInteractionDeps,
	type PreviewInteractionDepsRef,
} from "./previewInteractionTypes";
import {
	abortDraggingGesture,
	finishDraggingGesture,
	finishPendingGesture,
	movedPastDragThreshold,
} from "./previewInteractionPanZoom";
import {
	applyClickSelection,
	getVisibleElements,
	handleDoubleClick,
	resolveClickTarget,
	resolveLockedSelectionDragTarget,
	type ClickCycleState,
} from "./previewInteractionSelect";
import {
	beginDragFromPending,
	updateDragPreview,
} from "./previewInteractionTransform";

export class PreviewInteractionController {
	private readonly depsRef: PreviewInteractionDepsRef;
	private readonly subscribers = new Set<() => void>();
	private clickCycleState: ClickCycleState | null = null;

	private gesture: GestureSession = IDLE_GESTURE;
	private editingTextState: EditingTextState | null = null;
	private wasPlaying: boolean;
	private unsubscribePlayback: (() => void) | null = null;

	constructor({ depsRef }: { depsRef: PreviewInteractionDepsRef }) {
		this.depsRef = depsRef;
		this.wasPlaying = this.deps.playback.getIsPlaying();

		this.onDoubleClick = this.onDoubleClick.bind(this);
		this.onContextMenu = this.onContextMenu.bind(this);
		this.onPointerDown = this.onPointerDown.bind(this);
		this.onPointerMove = this.onPointerMove.bind(this);
		this.onPointerUp = this.onPointerUp.bind(this);
		this.commitTextEdit = this.commitTextEdit.bind(this);
		this.handlePlaybackChange = this.handlePlaybackChange.bind(this);

		this.unsubscribePlayback = this.deps.playback.subscribe(
			this.handlePlaybackChange,
		);
	}

	private get deps(): PreviewInteractionDeps {
		return this.depsRef.current;
	}

	get isDragging(): boolean {
		return this.gesture.kind === "dragging";
	}

	get editingText(): EditingTextState | null {
		return this.editingTextState;
	}

	subscribe({ listener }: { listener: () => void }): () => void {
		this.subscribers.add(listener);
		return () => this.subscribers.delete(listener);
	}

	destroy(): void {
		this.unsubscribePlayback?.();
		this.unsubscribePlayback = null;
		this.abortActiveGesture();
		this.editingTextState = null;
		this.deps.preview.setEditingTextTarget(null);
		this.subscribers.clear();
	}

	cancel(): void {
		if (this.gesture.kind === "idle") return;
		this.abortActiveGesture();
		this.notify();
	}

	private abortActiveGesture(): void {
		this.gesture = abortDraggingGesture({
			gesture: this.gesture,
			discardPreview: () => this.deps.timeline.discardPreview(),
		});
		this.clearSnapLines();
	}

	commitTextEdit(): void {
		if (!this.editingTextState) return;

		this.editingTextState = null;
		this.deps.preview.setEditingTextTarget(null);
		this.deps.timeline.commitPreview();
		this.notify();
	}

	onDoubleClick(event: ReactMouseEvent): void {
		const next = handleDoubleClick({
			event,
			editingTextState: this.editingTextState,
			depsRef: this.depsRef,
		});
		if (next === this.editingTextState) return;
		this.editingTextState = next;
		this.notify();
	}

	onContextMenu(event: ReactMouseEvent): void {
		if (this.editingTextState) return;
		if (this.deps.preview.isMaskMode()) return;

		const position = this.deps.viewport.screenToCanvas({
			clientX: event.clientX,
			clientY: event.clientY,
		});
		const hits = position
			? getHitElements({
				canvasX: position.x,
				canvasY: position.y,
				elementsWithBounds: getVisibleElements({ deps: this.deps }),
			})
			: [];

		applyClickSelection({
			topmostHit: hits[0] ?? null,
			selection: this.deps.selection,
		});
	}

	onPointerDown(event: ReactPointerEvent): void {
		if (this.editingTextState) return;
		if (this.deps.preview.isMaskMode()) return;
		if (event.button !== PRIMARY_POINTER_BUTTON) return;

		const startPos = this.deps.viewport.screenToCanvas({
			clientX: event.clientX,
			clientY: event.clientY,
		});
		if (!startPos) return;

		const visibleElements = getVisibleElements({ deps: this.deps });
		const hits = getHitElements({
			canvasX: startPos.x,
			canvasY: startPos.y,
			elementsWithBounds: visibleElements,
		});
		const selectedElements = this.deps.selection.getSelected();
		const lockedTarget = resolveLockedSelectionDragTarget({
			selectedElements: [...selectedElements],
			visibleElements,
			altKey: event.altKey,
		});
		const effectiveHits = lockedTarget ? [lockedTarget] : hits;

		this.gesture = {
			kind: "pending",
			origin: startPos,
			pointerId: event.pointerId,
			captureTarget: event.currentTarget as HTMLElement,
			hits: effectiveHits,
			topmostHit: effectiveHits[0] ?? null,
			selectedHit: lockedTarget ?? resolvePreferredHit({
				hits: effectiveHits,
				preferredElements: [...selectedElements],
			}),
			selectedElements,
		};

		event.currentTarget.setPointerCapture(event.pointerId);
	}

	onPointerMove(event: ReactPointerEvent): void {
		const currentPos = this.deps.viewport.screenToCanvas({
			clientX: event.clientX,
			clientY: event.clientY,
		});
		if (!currentPos) return;

		if (this.gesture.kind === "pending") {
			const pending = this.gesture;
			const dragThreshold = this.deps.viewport.screenPixelsToLogicalThreshold({
				screenPixels: DRAG_THRESHOLD_SCREEN_PIXELS,
			});
			if (
				!movedPastDragThreshold({
					current: currentPos,
					origin: pending.origin,
					threshold: dragThreshold,
				})
			) {
				this.clearSnapLines();
				return;
			}

			const nextGesture = beginDragFromPending({
				pending,
				depsRef: this.depsRef,
			});
			if (nextGesture.kind === "idle") {
				this.clearSnapLines();
			}
			this.gesture = nextGesture;
			if (nextGesture.kind === "dragging") {
				this.notify();
			}
		}

		if (this.gesture.kind !== "dragging") return;

		updateDragPreview({
			drag: this.gesture,
			currentPos,
			depsRef: this.depsRef,
		});
	}

	onPointerUp(event: ReactPointerEvent): void {
		if (this.gesture.kind === "dragging") {
			this.gesture = finishDraggingGesture({
				gesture: this.gesture,
				eventType: event.type,
				commitPreview: () => this.deps.timeline.commitPreview(),
				discardPreview: () => this.deps.timeline.discardPreview(),
			});
			this.clearSnapLines();
			this.notify();
			return;
		}

		if (this.gesture.kind !== "pending") return;

		const pending = this.gesture;
		const shouldApplySelection = finishPendingGesture({
			gesture: pending,
			eventType: event.type,
		});

		if (shouldApplySelection) {
			const visibleElements = getVisibleElements({ deps: this.deps });
			const lockedTarget = resolveLockedSelectionDragTarget({
				selectedElements: [...pending.selectedElements],
				visibleElements,
				altKey: event.altKey,
			});
			if (lockedTarget && pending.hits.length === 0 && !event.altKey) {
				// Giữ selection từ timeline — click nền canvas không bỏ chọn.
			} else {
				const { hit, nextCycleState } = resolveClickTarget({
					hits: pending.hits,
					preferred: pending.selectedHit ?? pending.topmostHit,
					origin: pending.origin,
					altKey: event.altKey,
					cycleState: this.clickCycleState,
				});
				this.clickCycleState = nextCycleState;
				applyClickSelection({
					topmostHit: hit,
					selection: this.deps.selection,
				});
			}
		}

		this.gesture = IDLE_GESTURE;
		this.clearSnapLines();
	}

	private notify(): void {
		for (const listener of this.subscribers) listener();
	}

	private clearSnapLines(): void {
		this.deps.preview.onSnapLinesChange?.([]);
	}

	private handlePlaybackChange(): void {
		const isPlaying = this.deps.playback.getIsPlaying();
		if (isPlaying && !this.wasPlaying && this.editingTextState) {
			this.commitTextEdit();
		}
		this.wasPlaying = isPlaying;
	}
}
