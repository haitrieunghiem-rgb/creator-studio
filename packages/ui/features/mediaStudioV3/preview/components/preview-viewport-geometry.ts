import { clamp } from "@v3/utils/math";
import { PREVIEW_ZOOM } from "@v3/preview/zoom";

export function getClampedCenterAxis({
	axisSize,
	center,
	scale,
	viewportSize,
}: {
	axisSize: number;
	center: number;
	scale: number;
	viewportSize: number;
}): number {
	if (axisSize <= 0 || scale <= 0 || viewportSize <= 0) {
		return axisSize / 2;
	}

	const visibleHalfSpan = viewportSize / (2 * scale);
	if (visibleHalfSpan >= axisSize / 2) {
		return axisSize / 2;
	}

	return clamp({
		value: center,
		min: visibleHalfSpan,
		max: axisSize - visibleHalfSpan,
	});
}

export function clampViewportCenter({
	canvasHeight,
	canvasWidth,
	centerX,
	centerY,
	scale,
	viewportHeight,
	viewportWidth,
}: {
	canvasHeight: number;
	canvasWidth: number;
	centerX: number;
	centerY: number;
	scale: number;
	viewportHeight: number;
	viewportWidth: number;
}): { x: number; y: number } {
	return {
		x: getClampedCenterAxis({
			center: centerX,
			axisSize: canvasWidth,
			scale,
			viewportSize: viewportWidth,
		}),
		y: getClampedCenterAxis({
			center: centerY,
			axisSize: canvasHeight,
			scale,
			viewportSize: viewportHeight,
		}),
	};
}

export function getFitScale({
	canvasHeight,
	canvasWidth,
	viewportHeight,
	viewportWidth,
}: {
	canvasHeight: number;
	canvasWidth: number;
	viewportHeight: number;
	viewportWidth: number;
}): number {
	if (
		canvasHeight <= 0 ||
		canvasWidth <= 0 ||
		viewportHeight <= 0 ||
		viewportWidth <= 0
	) {
		return 1;
	}

	return Math.min(viewportWidth / canvasWidth, viewportHeight / canvasHeight);
}

export function getClampedZoom({ zoom }: { zoom: number }): number {
	return clamp({
		value: zoom,
		min: PREVIEW_ZOOM.min,
		max: PREVIEW_ZOOM.max,
	});
}

export const MIDDLE_MOUSE_BUTTON = 1;
export const IS_AT_FIT_EPSILON = 0.001;
export const IS_AT_ACTUAL_SIZE_EPSILON = 0.01;
