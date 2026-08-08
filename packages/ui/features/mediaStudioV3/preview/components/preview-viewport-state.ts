import { useCallback, useEffect, useMemo, useState } from "react";
import {
	canvasToOverlay,
	getDisplayScale,
	positionToOverlay,
	screenPixelsToLogicalThreshold,
	screenToCanvas,
} from "@v3/preview/preview-coords";
import { isNearlyEqual } from "@v3/utils/math";
import { PREVIEW_ZOOM } from "@v3/preview/zoom";
import type { PreviewViewportContextValue } from "./preview-viewport-context";
import {
	clampViewportCenter,
	getClampedZoom,
	getFitScale,
	IS_AT_ACTUAL_SIZE_EPSILON,
	IS_AT_FIT_EPSILON,
} from "./preview-viewport-geometry";
import { usePreviewViewportPan } from "./preview-viewport-interaction";

interface PreviewViewportStateOptions {
	canvasHeight: number;
	canvasWidth: number;
	viewportHeight: number;
	viewportRef: React.RefObject<HTMLDivElement | null>;
	viewportWidth: number;
}

export function usePreviewViewportState({
	canvasHeight,
	canvasWidth,
	viewportHeight,
	viewportRef,
	viewportWidth,
}: PreviewViewportStateOptions): PreviewViewportContextValue {
	const [zoom, setZoomState] = useState(1);
	const [center, setCenter] = useState(() => ({
		x: canvasWidth / 2,
		y: canvasHeight / 2,
	}));

	const fitScale = useMemo(
		() =>
			getFitScale({
				canvasHeight,
				canvasWidth,
				viewportHeight,
				viewportWidth,
			}),
		[canvasHeight, canvasWidth, viewportHeight, viewportWidth],
	);
	const viewportScale = fitScale * zoom;
	const geometry = useMemo(
		() => ({
			canvasHeight,
			canvasWidth,
			centerX: center.x,
			centerY: center.y,
			scale: viewportScale,
			viewportHeight,
			viewportWidth,
		}),
		[
			canvasHeight,
			canvasWidth,
			center.x,
			center.y,
			viewportHeight,
			viewportScale,
			viewportWidth,
		],
	);

	const scaleZoom = useCallback(({ factor }: { factor: number }) => {
		setZoomState((previousZoom) =>
			getClampedZoom({
				zoom: previousZoom * factor,
			}),
		);
	}, []);

	const panByScreenDelta = useCallback(
		({ deltaX, deltaY }: { deltaX: number; deltaY: number }) => {
			if (zoom <= 1 || (deltaX === 0 && deltaY === 0)) {
				return;
			}

			setCenter((previousCenter) =>
				clampViewportCenter({
					canvasHeight,
					canvasWidth,
					centerX: previousCenter.x + deltaX / viewportScale,
					centerY: previousCenter.y + deltaY / viewportScale,
					scale: viewportScale,
					viewportHeight,
					viewportWidth,
				}),
			);
		},
		[
			canvasHeight,
			canvasWidth,
			viewportHeight,
			viewportScale,
			viewportWidth,
			zoom,
		],
	);

	const resetPan = useCallback(() => {
		setCenter({
			x: canvasWidth / 2,
			y: canvasHeight / 2,
		});
	}, [canvasHeight, canvasWidth]);

	const fitToScreen = useCallback(() => {
		setZoomState(1);
		setCenter({
			x: canvasWidth / 2,
			y: canvasHeight / 2,
		});
	}, [canvasHeight, canvasWidth]);

	const zoomIn = useCallback(() => {
		setZoomState((previousZoom) =>
			getClampedZoom({
				zoom: previousZoom * PREVIEW_ZOOM.step,
			}),
		);
	}, []);

	const zoomOut = useCallback(() => {
		setZoomState((previousZoom) =>
			getClampedZoom({
				zoom: previousZoom / PREVIEW_ZOOM.step,
			}),
		);
	}, []);

	const setActualSize = useCallback(() => {
		const actualSizeZoom = fitScale > 0 ? 1 / fitScale : 1;
		setZoomState(
			getClampedZoom({
				zoom: actualSizeZoom,
			}),
		);
	}, [fitScale]);

	const setViewportPercent = useCallback(
		({ percent }: { percent: number }) => {
			const targetZoom = fitScale > 0 ? percent / 100 / fitScale : 1;
			setZoomState(getClampedZoom({ zoom: targetZoom }));
		},
		[fitScale],
	);

	const getViewportRect = useCallback(
		() => viewportRef.current?.getBoundingClientRect() ?? null,
		[viewportRef],
	);

	const screenToCanvasWithViewport = useCallback(
		({ clientX, clientY }: { clientX: number; clientY: number }) => {
			const viewportRect = getViewportRect();
			if (!viewportRect) return null;

			return screenToCanvas({
				clientX,
				clientY,
				geometry,
				viewportRect,
			});
		},
		[getViewportRect, geometry],
	);

	const canvasToOverlayWithViewport = useCallback(
		({ canvasX, canvasY }: { canvasX: number; canvasY: number }) =>
			canvasToOverlay({
				canvasX,
				canvasY,
				geometry,
			}),
		[geometry],
	);

	const positionToOverlayWithViewport = useCallback(
		({ positionX, positionY }: { positionX: number; positionY: number }) =>
			positionToOverlay({
				geometry,
				positionX,
				positionY,
			}),
		[geometry],
	);

	const getDisplayScaleWithViewport = useCallback(
		() => getDisplayScale({ geometry }),
		[geometry],
	);

	const getLogicalThresholdForScreenPixels = useCallback(
		({ screenPixels }: { screenPixels: number }) =>
			screenPixelsToLogicalThreshold({
				geometry,
				screenPixels,
			}),
		[geometry],
	);

	const {
		isPanning,
		handlePanPointerDown,
		handlePanPointerMove,
		handlePanPointerUp,
		resetPanSession,
	} = usePreviewViewportPan({
		canvasHeight,
		canvasWidth,
		viewportHeight,
		viewportScale,
		viewportWidth,
		zoom,
		center,
		setCenter,
	});

	useEffect(() => {
		setZoomState(1);
		setCenter({
			x: canvasWidth / 2,
			y: canvasHeight / 2,
		});
		resetPanSession();
	}, [canvasHeight, canvasWidth, resetPanSession]);

	useEffect(() => {
		setCenter((previousCenter) =>
			clampViewportCenter({
				canvasHeight,
				canvasWidth,
				centerX: previousCenter.x,
				centerY: previousCenter.y,
				scale: viewportScale,
				viewportHeight,
				viewportWidth,
			}),
		);
	}, [canvasHeight, canvasWidth, viewportHeight, viewportScale, viewportWidth]);

	const sceneWidth = canvasWidth * viewportScale;
	const sceneHeight = canvasHeight * viewportScale;
	const sceneLeft = viewportWidth / 2 - center.x * viewportScale;
	const sceneTop = viewportHeight / 2 - center.y * viewportScale;
	const canPan = zoom > 1;
	const zoomPercent = Math.round(viewportScale * 100);

	return useMemo(
		() => ({
			canPan,
			isAtActualSize: isNearlyEqual({
				leftValue: viewportScale,
				rightValue: 1,
				epsilon: IS_AT_ACTUAL_SIZE_EPSILON,
			}),
			isAtFit: isNearlyEqual({
				leftValue: zoom,
				rightValue: 1,
				epsilon: IS_AT_FIT_EPSILON,
			}),
			isPanning,
			sceneHeight,
			sceneLeft,
			sceneTop,
			sceneWidth,
			zoomPercent,
			canvasToOverlay: canvasToOverlayWithViewport,
			fitToScreen,
			getDisplayScale: getDisplayScaleWithViewport,
			handlePanPointerDown,
			handlePanPointerMove,
			handlePanPointerUp,
			panByScreenDelta,
			positionToOverlay: positionToOverlayWithViewport,
			resetPan,
			scaleZoom,
			screenPixelsToLogicalThreshold: getLogicalThresholdForScreenPixels,
			screenToCanvas: screenToCanvasWithViewport,
			setActualSize,
			setViewportPercent,
			zoomIn,
			zoomOut,
		}),
		[
			canPan,
			viewportScale,
			zoom,
			isPanning,
			sceneHeight,
			sceneLeft,
			sceneTop,
			sceneWidth,
			zoomPercent,
			canvasToOverlayWithViewport,
			fitToScreen,
			getDisplayScaleWithViewport,
			handlePanPointerDown,
			handlePanPointerMove,
			handlePanPointerUp,
			panByScreenDelta,
			positionToOverlayWithViewport,
			resetPan,
			scaleZoom,
			getLogicalThresholdForScreenPixels,
			screenToCanvasWithViewport,
			setActualSize,
			setViewportPercent,
			zoomIn,
			zoomOut,
		],
	);
}
