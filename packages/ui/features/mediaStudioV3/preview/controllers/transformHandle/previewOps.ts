import {
	SNAP_THRESHOLD_SCREEN_PIXELS,
	snapRotation,
	snapScale,
	snapScaleAxes,
	type SnapLine,
} from "@v3/preview/preview-snap";
import type {
	CornerScaleSession,
	EdgeScaleSession,
	RotationSession,
	TransformHandleDeps,
} from "./types";
import {
	clampScaleNonZero,
	buildParamsWithTransform,
	getPreferredEdge,
} from "./helpers";

type Point = { readonly x: number; readonly y: number };

// ---------------------------------------------------------------------------
// previewCornerScale
// ---------------------------------------------------------------------------

export function previewCornerScale({
	deps,
	session,
	position,
}: {
	deps: TransformHandleDeps;
	session: CornerScaleSession;
	position: Point;
}): void {
	const deltaX = position.x - session.initialBoundsCx;
	const deltaY = position.y - session.initialBoundsCy;
	const currentDistance = Math.sqrt(deltaX * deltaX + deltaY * deltaY) || 1;
	const scaleFactor = currentDistance / session.initialDistance;

	// Use actual element dimensions (base * current scale) so snapping is
	// computed from the rendered geometry when scaleX != scaleY.
	const effectiveWidth = session.baseWidth * session.initialTransform.scaleX;
	const effectiveHeight = session.baseHeight * session.initialTransform.scaleY;

	const snapThreshold = deps.viewport.screenPixelsToLogicalThreshold({
		screenPixels: SNAP_THRESHOLD_SCREEN_PIXELS,
	});
	const { snappedScale, activeLines } = deps.input.isShiftHeld()
		? { snappedScale: scaleFactor, activeLines: [] as SnapLine[] }
		: snapScale({
				proposedScale: scaleFactor,
				position: session.initialTransform.position,
				baseWidth: effectiveWidth,
				baseHeight: effectiveHeight,
				rotation: session.initialTransform.rotate,
				canvasSize: deps.scene.getCanvasSize(),
				snapThreshold,
			});

	deps.preview.onSnapLinesChange?.(activeLines);

	deps.timeline.previewElements([
		{
			trackId: session.trackId,
			elementId: session.elementId,
			updates: {
				params: buildParamsWithTransform({
					params: session.initialParams,
					transform: {
						...session.initialTransform,
						scaleX: clampScaleNonZero(
							session.initialTransform.scaleX * snappedScale,
						),
						scaleY: clampScaleNonZero(
							session.initialTransform.scaleY * snappedScale,
						),
					},
				}),
				...(session.shouldClearScaleAnimation && {
					animations: session.animationsWithoutScale,
				}),
			},
		},
	]);
}

// ---------------------------------------------------------------------------
// previewEdgeScale
// ---------------------------------------------------------------------------

export function previewEdgeScale({
	deps,
	session,
	position,
}: {
	deps: TransformHandleDeps;
	session: EdgeScaleSession;
	position: Point;
}): void {
	const deltaX = position.x - session.initialBoundsCx;
	const deltaY = position.y - session.initialBoundsCy;
	const xProjection =
		deltaX * Math.cos(session.rotationRad) +
		deltaY * Math.sin(session.rotationRad);
	const yProjection =
		-deltaX * Math.sin(session.rotationRad) +
		deltaY * Math.cos(session.rotationRad);
	const projection =
		session.edge === "right"
			? xProjection
			: session.edge === "left"
				? -xProjection
				: yProjection;

	const baseAxisHalf =
		session.edge === "right" || session.edge === "left"
			? session.baseWidth / 2
			: session.baseHeight / 2;
	const proposedScale = clampScaleNonZero(projection / baseAxisHalf);

	const proposedScaleX =
		session.edge === "right" || session.edge === "left"
			? proposedScale
			: session.initialTransform.scaleX;
	const proposedScaleY =
		session.edge === "bottom"
			? proposedScale
			: session.initialTransform.scaleY;

	const snapThreshold = deps.viewport.screenPixelsToLogicalThreshold({
		screenPixels: SNAP_THRESHOLD_SCREEN_PIXELS,
	});
	const { x: xSnap, y: ySnap } = deps.input.isShiftHeld()
		? {
				x: {
					snappedScale: proposedScaleX,
					snapDistance: Infinity,
					activeLines: [] as SnapLine[],
				},
				y: {
					snappedScale: proposedScaleY,
					snapDistance: Infinity,
					activeLines: [] as SnapLine[],
				},
			}
		: snapScaleAxes({
				proposedScaleX,
				proposedScaleY,
				position: session.initialTransform.position,
				baseWidth: session.baseWidth,
				baseHeight: session.baseHeight,
				rotation: session.initialTransform.rotate,
				canvasSize: deps.scene.getCanvasSize(),
				snapThreshold,
				preferredEdges: getPreferredEdge({ edge: session.edge }),
			});

	const relevantSnap =
		session.edge === "right" || session.edge === "left" ? xSnap : ySnap;
	deps.preview.onSnapLinesChange?.(relevantSnap.activeLines);

	deps.timeline.previewElements([
		{
			trackId: session.trackId,
			elementId: session.elementId,
			updates: {
				params: buildParamsWithTransform({
					params: session.initialParams,
					transform: {
						...session.initialTransform,
						scaleX:
							session.edge === "right" || session.edge === "left"
								? xSnap.snappedScale
								: session.initialTransform.scaleX,
						scaleY:
							session.edge === "bottom"
								? ySnap.snappedScale
								: session.initialTransform.scaleY,
					},
				}),
				...(session.shouldClearScaleAnimation && {
					animations: session.animationsWithoutScale,
				}),
			},
		},
	]);
}

// ---------------------------------------------------------------------------
// previewRotation
// ---------------------------------------------------------------------------

export function previewRotation({
	deps,
	session,
	position,
}: {
	deps: TransformHandleDeps;
	session: RotationSession;
	position: Point;
}): void {
	const deltaX = position.x - session.initialBoundsCx;
	const deltaY = position.y - session.initialBoundsCy;
	const currentAngle = (Math.atan2(deltaY, deltaX) * 180) / Math.PI;
	let deltaAngle = currentAngle - session.initialAngle;
	if (deltaAngle > 180) deltaAngle -= 360;
	if (deltaAngle < -180) deltaAngle += 360;

	const newRotate = session.initialTransform.rotate + deltaAngle;
	const { snappedRotation } = deps.input.isShiftHeld()
		? { snappedRotation: newRotate }
		: snapRotation({ proposedRotation: newRotate });

	deps.timeline.previewElements([
		{
			trackId: session.trackId,
			elementId: session.elementId,
			updates: {
				params: buildParamsWithTransform({
					params: session.initialParams,
					transform: {
						...session.initialTransform,
						rotate: snappedRotation,
					},
				}),
			},
		},
	]);
}
