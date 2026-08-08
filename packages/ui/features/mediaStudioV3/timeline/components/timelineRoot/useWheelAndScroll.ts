
import { useCallback, useEffect, useRef } from "react";
import { TIMELINE_HORIZONTAL_WHEEL_STEP_PX } from "../interaction";

type UseWheelAndScrollOptions = {
	timelineRef: React.RefObject<HTMLDivElement | null>;
	rulerScrollRef: React.RefObject<HTMLDivElement | null>;
	tracksScrollRef: React.RefObject<HTMLDivElement | null>;
	trackLabelsScrollRef: React.RefObject<HTMLDivElement | null>;
	setZoomLevel: React.Dispatch<React.SetStateAction<number>>;
	saveScrollPosition: () => void;
	minZoomLevel: number;
	defaultZoomLevel: number;
	timelineDuration: number;
};

type UseWheelAndScrollResult = {
	syncFollowers: () => void;
};

export function useWheelAndScroll({
	timelineRef,
	rulerScrollRef,
	tracksScrollRef,
	trackLabelsScrollRef,
	setZoomLevel,
	saveScrollPosition,
	minZoomLevel,
	defaultZoomLevel,
	timelineDuration,
}: UseWheelAndScrollOptions): UseWheelAndScrollResult {
	// Stable refs so wheel listener never goes stale
	const setZoomLevelRef = useRef(setZoomLevel);
	useEffect(() => {
		setZoomLevelRef.current = setZoomLevel;
	}, [setZoomLevel]);

	const saveScrollPositionRef = useRef(saveScrollPosition);
	useEffect(() => {
		saveScrollPositionRef.current = saveScrollPosition;
	}, [saveScrollPosition]);

	const minZoomLevelRef = useRef(minZoomLevel);
	useEffect(() => {
		minZoomLevelRef.current = minZoomLevel;
	}, [minZoomLevel]);

	const defaultZoomLevelRef = useRef(defaultZoomLevel);
	useEffect(() => {
		defaultZoomLevelRef.current = defaultZoomLevel;
	}, [defaultZoomLevel]);

	// Keyboard shortcut Fit: '0' (CapCut) hoặc '\' (Premiere) → zoom timeline về minZoom
	// (toàn clip vừa khít visible). Bỏ qua nếu focus đang ở input/textarea/contenteditable.
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.ctrlKey || e.metaKey || e.altKey) return;
			if (e.key !== '0' && e.key !== '\\') return;
			const target = e.target as HTMLElement | null;
			if (target) {
				const tag = target.tagName?.toLowerCase();
				if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
				if (target.isContentEditable) return;
			}
			e.preventDefault();
			setZoomLevelRef.current(minZoomLevelRef.current);
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, []);

	// Auto-fit on import: khi project chuyển từ "empty timeline" (duration=0) sang
	// "có clip" (duration>0), tự bấm Fit để user không bị zoom quá-detail mặc định.
	// Chỉ trigger 1 lần per session (track ref) — sau đó user tự control zoom.
	const hasAutoFittedRef = useRef(false);
	const lastDurationRef = useRef(0);
	useEffect(() => {
		const prev = lastDurationRef.current;
		lastDurationRef.current = timelineDuration;
		if (hasAutoFittedRef.current) return;
		if (prev === 0 && timelineDuration > 0) {
			// Defer 1 tick để container ref có width thật (tracksContainerWidth).
			const t = setTimeout(() => {
				// Zoom mặc định "thoải mái" (KHÔNG fit sát) → video dài tràn ra → có
				// thanh cuộn ngang để kéo timeline. Fit toàn-clip vẫn dùng phím 0/\.
				setZoomLevelRef.current(defaultZoomLevelRef.current);
				hasAutoFittedRef.current = true;
			}, 50);
			return () => clearTimeout(t);
		}
	}, [timelineDuration]);

	// Pushes tracks scroll position to the two overflow:hidden followers
	// (ruler and track labels). Called from the wheel handler (before paint,
	// zero lag) and from onScroll on the tracks area (covers scrollbar drag).
	const syncFollowers = useCallback(() => {
		const tracks = tracksScrollRef.current;
		if (!tracks) return;
		if (rulerScrollRef.current) {
			rulerScrollRef.current.scrollLeft = tracks.scrollLeft;
		}
		if (trackLabelsScrollRef.current) {
			trackLabelsScrollRef.current.scrollTop = tracks.scrollTop;
		}
	}, [rulerScrollRef, tracksScrollRef, trackLabelsScrollRef]);

	// Single non-passive capture listener owns all wheel input. Prevents any
	// native scroll or browser zoom from firing inside the timeline.
	useEffect(() => {
		const container = timelineRef.current;
		if (!container) return;

		let pendingZoomDelta = 0;
		let zoomRafId: ReturnType<typeof requestAnimationFrame> | null = null;

		const onWheel = (e: WheelEvent) => {
			const isZoom = e.ctrlKey || e.metaKey;

			if (isZoom) {
				e.preventDefault();
				const normalizedDelta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
				pendingZoomDelta += normalizedDelta;

				if (zoomRafId === null) {
					zoomRafId = requestAnimationFrame(() => {
						const frameRawDelta = pendingZoomDelta;
						const cappedDelta =
							Math.sign(frameRawDelta) * Math.min(Math.abs(frameRawDelta), 30);
						const zoomFactor = Math.exp(-cappedDelta / 300);
						setZoomLevelRef.current((prev) => prev * zoomFactor);
						pendingZoomDelta = 0;
						zoomRafId = null;
					});
				}
				return;
			}

			const tracksEl = tracksScrollRef.current;
			if (!tracksEl) return;

			const isHorizontal =
				e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY);

			e.preventDefault();

			if (isHorizontal) {
				const raw =
					Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
				const clamped =
					Math.sign(raw) *
					Math.min(Math.abs(raw), TIMELINE_HORIZONTAL_WHEEL_STEP_PX);
				tracksEl.scrollLeft = Math.max(0, tracksEl.scrollLeft + clamped);
			} else {
				tracksEl.scrollTop = Math.max(0, tracksEl.scrollTop + e.deltaY);
			}

			syncFollowers();
			saveScrollPositionRef.current();
		};

		container.addEventListener("wheel", onWheel, {
			passive: false,
			capture: true,
		});
		return () => {
			container.removeEventListener("wheel", onWheel, { capture: true });
			if (zoomRafId !== null) cancelAnimationFrame(zoomRafId);
		};
	}, [syncFollowers, tracksScrollRef, timelineRef]);

	return { syncFollowers };
}
