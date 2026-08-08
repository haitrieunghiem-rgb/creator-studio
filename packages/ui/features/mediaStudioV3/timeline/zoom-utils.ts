import {
	BASE_TIMELINE_PIXELS_PER_SECOND,
	TIMELINE_ZOOM_MAX,
} from "@v3/timeline/scale";
import { TICKS_PER_SECOND } from "@v3/wasm";

// Tỉ lệ đệm (khoảng trống) cuối timeline. Ở min-zoom = mức "Fit toàn clip":
// content lấp (1 − PADDING_MAX_RATIO) bề ngang. Trước = 0.75 → fit chỉ lấp 25%
// ⇒ video 2 phút hiện cực nhỏ, phải zoom vào mới xem được. Hạ về 0.15 (≈ giữ
// đệm cuối ~15% để kéo-thả clip sau đoạn cuối) ⇒ fit lấp ~85%, clip to gấp ~3×.
const PADDING_MAX_RATIO = 0.15;
const PADDING_MIN_RATIO = 0.15;
const PADDING_MIN_AT_ZOOM_PERCENT = 0.2;

export function getTimelineZoomMin({
	duration,
	containerWidth,
}: {
	duration: number;
	containerWidth: number | null | undefined;
}): number {
	const safeDurationSeconds = Math.max(duration / TICKS_PER_SECOND, 1);
	const safeContainerWidth = containerWidth ?? 1000;
	const contentRatioAtMinZoom = 1 - PADDING_MAX_RATIO;
	const availableWidth = safeContainerWidth * contentRatioAtMinZoom;
	const zoomToFit =
		availableWidth / (safeDurationSeconds * BASE_TIMELINE_PIXELS_PER_SECOND);

	return Math.min(TIMELINE_ZOOM_MAX, zoomToFit);
}

// Mặc định KHI MỞ project: hiển thị ~ngần này giây trong 1 bề-ngang màn hình.
// Video dài hơn → timeline TRÀN ra ngoài → có thanh cuộn ngang để kéo (đây là
// để người dùng kéo). Video ngắn hơn → dùng mức "fit" (lấp gần kín, không cuộn).
const DEFAULT_VISIBLE_SECONDS = 40;

/**
 * Zoom MẶC ĐỊNH khi mở/đổi project (auto-fit-on-import dùng cái này, KHÔNG dùng
 * min-zoom). Đủ to để clip xem được + đủ "chật" để video dài tràn ra → hiện thanh
 * cuộn ngang. Không bao giờ nhỏ hơn min-zoom (đáy = mức "Fit toàn clip").
 */
export function getTimelineDefaultZoom({
	duration,
	containerWidth,
}: {
	duration: number;
	containerWidth: number | null | undefined;
}): number {
	const minZoom = getTimelineZoomMin({ duration, containerWidth });
	const safeContainerWidth = containerWidth ?? 1000;
	const comfortable =
		safeContainerWidth /
		DEFAULT_VISIBLE_SECONDS /
		BASE_TIMELINE_PIXELS_PER_SECOND;
	return Math.min(TIMELINE_ZOOM_MAX, Math.max(minZoom, comfortable));
}

export function getTimelinePaddingPx({
	containerWidth,
	zoomLevel,
	minZoom,
}: {
	containerWidth: number;
	zoomLevel: number;
	minZoom: number;
}): number {
	const zoomPercent = getZoomPercent({ zoomLevel, minZoom });
	const paddingTransitionPercent = Math.min(
		zoomPercent / PADDING_MIN_AT_ZOOM_PERCENT,
		1,
	);
	const paddingRatio =
		PADDING_MAX_RATIO -
		(PADDING_MAX_RATIO - PADDING_MIN_RATIO) * paddingTransitionPercent;

	return containerWidth * paddingRatio;
}

export function getZoomPercent({
	zoomLevel,
	minZoom,
}: {
	zoomLevel: number;
	minZoom: number;
}): number {
	return (zoomLevel - minZoom) / (TIMELINE_ZOOM_MAX - minZoom);
}

/**
 * convert linear slider position (0-1) to exponential zoom level.
 * at low slider values, zoom changes are small. at high values, changes are large.
 */
export function sliderToZoom({
	sliderPosition,
	minZoom,
	maxZoom = TIMELINE_ZOOM_MAX,
}: {
	sliderPosition: number;
	minZoom: number;
	maxZoom?: number;
}): number {
	const clampedPosition = Math.max(0, Math.min(1, sliderPosition));
	return minZoom * (maxZoom / minZoom) ** clampedPosition;
}

/**
 * convert exponential zoom level to linear slider position (0-1).
 */
export function zoomToSlider({
	zoomLevel,
	minZoom,
	maxZoom = TIMELINE_ZOOM_MAX,
}: {
	zoomLevel: number;
	minZoom: number;
	maxZoom?: number;
}): number {
	const clampedZoom = Math.max(minZoom, Math.min(maxZoom, zoomLevel));
	return Math.log(clampedZoom / minZoom) / Math.log(maxZoom / minZoom);
}
