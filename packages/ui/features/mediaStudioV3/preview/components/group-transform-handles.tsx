import { useCallback, useEffect, useRef } from "react";
import { getChannel } from "@v3/animation";
import { registerCanceller } from "@v3/editor/cancel-interaction";
import { useEditor } from "@v3/editor/use-editor";
import { getCornerPosition, getEdgeHandlePosition, getVisibleElementsWithBounds, ROTATION_HANDLE_OFFSET, type Corner, type Edge } from "@v3/preview/element-bounds";
import { getGroupBounds } from "@v3/preview/group-transform";
import { snapRotation } from "@v3/preview/preview-snap";
import { buildTransformFromParams } from "@v3/rendering";
import type { ParamValues } from "@v3/params";
import { usePreviewViewport } from "./preview-viewport";
import { BoundingBoxOutline, CornerHandle, EdgeHandle, IconHandle, getResizeCursor } from "./handle-primitives";
import { Rotate01Icon } from "@hugeicons/core-free-icons";
import { isElementLocked } from "@v3/image-editing/layer-metadata";

type GroupHandle = Corner | Edge | "rotation";

interface GroupItemSnapshot {
	trackId: string;
	elementId: string;
	params: ParamValues;
	position: { x: number; y: number };
	scaleX: number;
	scaleY: number;
	rotate: number;
	visualCenter: { x: number; y: number };
}

interface GroupSession {
	pointerId: number;
	target: Element;
	handle: GroupHandle;
	startAngle: number;
	startDistance: number;
	bounds: NonNullable<ReturnType<typeof getGroupBounds>>;
	items: GroupItemSnapshot[];
}

const CORNERS: Corner[] = ["top-left", "top-right", "bottom-left", "bottom-right"];
const EDGES: Edge[] = ["left", "right", "bottom"];
const TRANSFORM_PATHS = ["transform.positionX", "transform.positionY", "transform.scaleX", "transform.scaleY", "transform.rotate"] as const;

export function GroupTransformHandles() {
	const editor = useEditor();
	const viewport = usePreviewViewport();
	const selected = useEditor((value) => value.selection.getSelectedElements());
	const scene = useEditor((value) => value.scenes.getActiveSceneOrNull());
	const currentTime = useEditor((value) => value.playback.getCurrentTime());
	const mediaAssets = useEditor((value) => value.media.getAssets());
	const project = useEditor((value) => value.project.getActiveOrNull());
	const sessionRef = useRef<GroupSession | null>(null);

	const cancel = useCallback(() => {
		const session = sessionRef.current;
		if (session?.target.hasPointerCapture(session.pointerId)) session.target.releasePointerCapture(session.pointerId);
		sessionRef.current = null;
		editor.timeline.discardPreview();
	}, [editor.timeline]);
	useEffect(() => selected.length >= 2 ? registerCanceller({ fn: cancel }) : undefined, [cancel, selected.length]);

	if (selected.length < 2 || !scene || !project) return null;
	const entries = editor.timeline.getElementsWithTracks({ elements: selected });
	if (entries.length !== selected.length || entries.some(({ element }) =>
		element.type === "audio" || element.type === "effect" || isElementLocked(element) ||
		TRANSFORM_PATHS.some((path) => (getChannel({ animations: element.animations, propertyPath: path })?.keys.length ?? 0) > 0),
	)) return null;
	const visible = getVisibleElementsWithBounds({
		tracks: editor.timeline.getPreviewTracks() ?? scene.tracks,
		currentTime,
		canvasSize: project.settings.canvasSize,
		mediaAssets,
	}).filter((item) => selected.some((ref) => ref.trackId === item.trackId && ref.elementId === item.elementId));
	if (visible.length !== selected.length) return null;
	const bounds = getGroupBounds(visible.map((item) => item.bounds));
	if (!bounds) return null;

	const displayScale = viewport.getDisplayScale();
	const center = viewport.canvasToOverlay({ canvasX: bounds.cx, canvasY: bounds.cy });
	const outlineWidth = bounds.width * displayScale.x;
	const outlineHeight = bounds.height * displayScale.y;

	const begin = (event: React.PointerEvent<Element>, handle: GroupHandle) => {
		const point = viewport.screenToCanvas({ clientX: event.clientX, clientY: event.clientY });
		if (!point) return;
		event.stopPropagation();
		event.currentTarget.setPointerCapture(event.pointerId);
		const dx = point.x - bounds.cx;
		const dy = point.y - bounds.cy;
		sessionRef.current = {
			pointerId: event.pointerId,
			target: event.currentTarget,
			handle,
			startAngle: Math.atan2(dy, dx) * 180 / Math.PI,
			startDistance: Math.max(1, Math.hypot(dx, dy)),
			bounds,
			items: visible.map((item) => {
				const transform = buildTransformFromParams({ params: item.element.params });
				return {
					trackId: item.trackId,
					elementId: item.elementId,
					params: item.element.params,
					position: transform.position,
					scaleX: transform.scaleX,
					scaleY: transform.scaleY,
					rotate: transform.rotate,
					visualCenter: { x: item.bounds.cx, y: item.bounds.cy },
				};
			}),
		};
	};

	const move = (event: React.PointerEvent<Element>) => {
		const session = sessionRef.current;
		if (!session || session.pointerId !== event.pointerId) return;
		const point = viewport.screenToCanvas({ clientX: event.clientX, clientY: event.clientY });
		if (!point) return;
		let scaleX = 1;
		let scaleY = 1;
		let deltaRotation = 0;
		if (session.handle === "rotation") {
			deltaRotation = snapRotation({
				proposedRotation: Math.atan2(point.y - session.bounds.cy, point.x - session.bounds.cx) * 180 / Math.PI - session.startAngle,
			}).snappedRotation;
		} else if (CORNERS.includes(session.handle as Corner)) {
			scaleX = scaleY = Math.max(0.02, Math.hypot(point.x - session.bounds.cx, point.y - session.bounds.cy) / session.startDistance);
		} else if (session.handle === "left" || session.handle === "right") {
			scaleX = Math.max(0.02, Math.abs(point.x - session.bounds.cx) / Math.max(1, session.bounds.width / 2));
		} else {
			scaleY = Math.max(0.02, Math.abs(point.y - session.bounds.cy) / Math.max(1, session.bounds.height / 2));
		}
		const radians = deltaRotation * Math.PI / 180;
		const cos = Math.cos(radians);
		const sin = Math.sin(radians);
		editor.timeline.previewElements({ updates: session.items.map((item) => {
			const scaledX = session.bounds.cx + (item.visualCenter.x - session.bounds.cx) * scaleX;
			const scaledY = session.bounds.cy + (item.visualCenter.y - session.bounds.cy) * scaleY;
			const dx = scaledX - session.bounds.cx;
			const dy = scaledY - session.bounds.cy;
			const visualX = session.bounds.cx + dx * cos - dy * sin;
			const visualY = session.bounds.cy + dx * sin + dy * cos;
			return {
				trackId: item.trackId,
				elementId: item.elementId,
				updates: { params: {
					...item.params,
					"transform.positionX": item.position.x + visualX - item.visualCenter.x,
					"transform.positionY": item.position.y + visualY - item.visualCenter.y,
					"transform.scaleX": item.scaleX * scaleX,
					"transform.scaleY": item.scaleY * scaleY,
					"transform.rotate": item.rotate + deltaRotation,
				} },
			};
		}) });
	};

	const finish = (event: React.PointerEvent<Element>) => {
		const session = sessionRef.current;
		if (!session || session.pointerId !== event.pointerId) return;
		if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
		sessionRef.current = null;
		editor.timeline.commitPreview();
	};

	const toOverlay = (point: { x: number; y: number }) => viewport.canvasToOverlay({ canvasX: point.x, canvasY: point.y });
	const rotationHandle = { x: bounds.cx, y: bounds.cy - bounds.height / 2 - ROTATION_HANDLE_OFFSET / displayScale.y };
	return (
		<div className="pointer-events-none absolute inset-0 overflow-hidden" data-group-transform-handles>
			<BoundingBoxOutline center={center} outlineWidth={outlineWidth} outlineHeight={outlineHeight} rotation={0} />
			{CORNERS.map((corner) => {
				const screen = toOverlay(getCornerPosition({ bounds, corner }));
				const angleDeg = Math.atan2(screen.y - center.y, screen.x - center.x) * 180 / Math.PI;
				return <CornerHandle key={corner} cursor={getResizeCursor({ angleDeg })} screen={screen} onPointerDown={(event) => begin(event, corner)} onPointerMove={move} onPointerUp={finish} />;
			})}
			{EDGES.map((edge) => <EdgeHandle key={edge} edge={edge} screen={toOverlay(getEdgeHandlePosition({ bounds, edge }))} rotation={0} onPointerDown={(event) => begin(event, edge)} onPointerMove={move} onPointerUp={finish} />)}
			<IconHandle icon={Rotate01Icon} screen={toOverlay(rotationHandle)} onPointerDown={(event) => begin(event, "rotation")} onPointerMove={move} onPointerUp={finish} />
		</div>
	);
}
