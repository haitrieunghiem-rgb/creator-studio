import { useCallback, useEffect, useRef } from "react";
import { registerCanceller } from "@v3/editor/cancel-interaction";
import { useEditor } from "@v3/editor/use-editor";
import { applyCropHandleDrag, type CropHandleEdge } from "@v3/image-editing/crop-interaction";
import { buildImageCropParams, readImageCropFromParams } from "@v3/image-editing/crop";
import { useImageEditorUiStore } from "@v3/image-editing/image-editor-ui-store";
import { getVisibleElementsWithBounds } from "@v3/preview/element-bounds";
import { usePreviewViewport } from "./preview-viewport";
import { buildTransformFromParams } from "@v3/rendering";
import type { ImageElement } from "@v3/timeline";
import { isElementLocked } from "@v3/image-editing/layer-metadata";

interface CropSession {
	pointerId: number;
	target: HTMLElement;
	edge: CropHandleEdge;
	start: { x: number; y: number };
	trackId: string;
	elementId: string;
	element: ImageElement;
	bounds: { width: number; height: number; rotation: number };
}

const EDGES: CropHandleEdge[] = ["left", "right", "top", "bottom"];

function edgePoint({
	edge,
	bounds,
}: {
	edge: CropHandleEdge;
	bounds: { cx: number; cy: number; width: number; height: number; rotation: number };
}): { x: number; y: number } {
	const localX = edge === "left" ? -Math.abs(bounds.width) / 2 : edge === "right" ? Math.abs(bounds.width) / 2 : 0;
	const localY = edge === "top" ? -Math.abs(bounds.height) / 2 : edge === "bottom" ? Math.abs(bounds.height) / 2 : 0;
	const radians = bounds.rotation * Math.PI / 180;
	return {
		x: bounds.cx + localX * Math.cos(radians) - localY * Math.sin(radians),
		y: bounds.cy + localX * Math.sin(radians) + localY * Math.cos(radians),
	};
}

export function CropHandles() {
	const editor = useEditor();
	const viewport = usePreviewViewport();
	const target = useImageEditorUiStore((state) => state.cropTarget);
	const setCropTarget = useImageEditorUiStore((state) => state.setCropTarget);
	const selected = useEditor((value) => value.selection.getSelectedElements());
	const scene = useEditor((value) => value.scenes.getActiveSceneOrNull());
	const currentTime = useEditor((value) => value.playback.getCurrentTime());
	const mediaAssets = useEditor((value) => value.media.getAssets());
	const project = useEditor((value) => value.project.getActiveOrNull());
	const sessionRef = useRef<CropSession | null>(null);

	const cancel = useCallback(() => {
		const session = sessionRef.current;
		if (session && session.target.hasPointerCapture(session.pointerId)) {
			session.target.releasePointerCapture(session.pointerId);
		}
		sessionRef.current = null;
		editor.timeline.discardPreview();
		setCropTarget(null);
	}, [editor.timeline, setCropTarget]);

	useEffect(() => target ? registerCanceller({ fn: cancel }) : undefined, [cancel, target]);

	if (!target || !scene || !project || selected.length !== 1 || selected[0].trackId !== target.trackId || selected[0].elementId !== target.elementId) {
		return null;
	}
	const entry = editor.timeline.getElementsWithTracks({ elements: [target] })[0];
	if (!entry || entry.element.type !== "image" || isElementLocked(entry.element)) return null;
	const imageElement = entry.element;
	const visible = getVisibleElementsWithBounds({
		tracks: editor.timeline.getPreviewTracks() ?? scene.tracks,
		currentTime,
		canvasSize: project.settings.canvasSize,
		mediaAssets,
	}).find((item) => item.trackId === target.trackId && item.elementId === target.elementId);
	if (!visible) return null;

	const displayScale = viewport.getDisplayScale();
	const center = viewport.canvasToOverlay({ canvasX: visible.bounds.cx, canvasY: visible.bounds.cy });
	const width = Math.abs(visible.bounds.width) * displayScale.x;
	const height = Math.abs(visible.bounds.height) * displayScale.y;

	const begin = (event: React.PointerEvent<HTMLButtonElement>, edge: CropHandleEdge) => {
		const start = viewport.screenToCanvas({ clientX: event.clientX, clientY: event.clientY });
		if (!start) return;
		event.stopPropagation();
		event.currentTarget.setPointerCapture(event.pointerId);
		sessionRef.current = {
			pointerId: event.pointerId,
			target: event.currentTarget,
			edge,
			start,
			trackId: target.trackId,
			elementId: target.elementId,
			element: imageElement,
			bounds: visible.bounds,
		};
	};

	const move = (event: React.PointerEvent<HTMLButtonElement>) => {
		const session = sessionRef.current;
		if (!session || session.pointerId !== event.pointerId) return;
		const current = viewport.screenToCanvas({ clientX: event.clientX, clientY: event.clientY });
		if (!current) return;
		const transform = buildTransformFromParams({ params: session.element.params });
		const result = applyCropHandleDrag({
			crop: readImageCropFromParams({ params: session.element.params }),
			edge: session.edge,
			delta: { x: current.x - session.start.x, y: current.y - session.start.y },
			bounds: session.bounds,
			position: transform.position,
		});
		editor.timeline.previewElements({ updates: [{
			trackId: session.trackId,
			elementId: session.elementId,
			updates: { params: {
				...session.element.params,
				...buildImageCropParams(result.crop),
				"transform.positionX": result.position.x,
				"transform.positionY": result.position.y,
			} },
		}] });
	};

	const finish = (event: React.PointerEvent<HTMLButtonElement>) => {
		const session = sessionRef.current;
		if (!session || session.pointerId !== event.pointerId) return;
		if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
		sessionRef.current = null;
		editor.timeline.commitPreview();
	};

	return (
		<div className="pointer-events-none absolute inset-0 z-30" data-crop-handles>
			<div
				className="absolute border-2 border-[var(--studio-accent)]"
				style={{ left: center.x - width / 2, top: center.y - height / 2, width, height, transform: `rotate(${visible.bounds.rotation}deg)` }}
			>
				<div className="absolute inset-y-0 left-1/3 w-px bg-white/35" />
				<div className="absolute inset-y-0 right-1/3 w-px bg-white/35" />
				<div className="absolute inset-x-0 top-1/3 h-px bg-white/35" />
				<div className="absolute inset-x-0 bottom-1/3 h-px bg-white/35" />
			</div>
			{EDGES.map((edge) => {
				const point = edgePoint({ edge, bounds: visible.bounds });
				const screen = viewport.canvasToOverlay({ canvasX: point.x, canvasY: point.y });
				return (
					<button
						key={edge}
						type="button"
						aria-label={`Cắt cạnh ${edge}`}
						className={`pointer-events-auto absolute size-4 -translate-x-1/2 -translate-y-1/2 border-2 border-[var(--studio-accent)] bg-background ${edge === "left" || edge === "right" ? "cursor-ew-resize" : "cursor-ns-resize"}`}
						style={{ left: screen.x, top: screen.y }}
						onPointerDown={(event) => begin(event, edge)}
						onPointerMove={move}
						onPointerUp={finish}
						onPointerCancel={cancel}
					/>
				);
			})}
		</div>
	);
}
