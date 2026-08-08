import { useCallback, useRef, useState } from "react";
import { useCommittedRef } from "@v3/hooks/use-committed-ref";
import {
	clampViewportCenter,
	MIDDLE_MOUSE_BUTTON,
} from "./preview-viewport-geometry";

export interface PanSession {
	centerX: number;
	centerY: number;
	clientX: number;
	clientY: number;
	pointerId: number;
}

export function usePreviewViewportPan({
	canvasHeight,
	canvasWidth,
	viewportHeight,
	viewportScale,
	viewportWidth,
	zoom,
	center,
	setCenter,
}: {
	canvasHeight: number;
	canvasWidth: number;
	viewportHeight: number;
	viewportScale: number;
	viewportWidth: number;
	zoom: number;
	center: { x: number; y: number };
	setCenter: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>;
}) {
	const [isPanning, setIsPanning] = useState(false);
	const panSessionRef = useRef<PanSession | null>(null);
	const centerRef = useCommittedRef(center);

	const handlePanPointerDown = useCallback(
		({
			event,
			allowPrimary = false,
		}: {
			event: React.PointerEvent;
			allowPrimary?: boolean;
		}) => {
			const canStartWithButton =
				event.button === MIDDLE_MOUSE_BUTTON || (allowPrimary && event.button === 0);
			if (!canStartWithButton || zoom <= 1) {
				return false;
			}

			event.preventDefault();
			event.stopPropagation();

			panSessionRef.current = {
				centerX: centerRef.current.x,
				centerY: centerRef.current.y,
				clientX: event.clientX,
				clientY: event.clientY,
				pointerId: event.pointerId,
			};
			setIsPanning(true);
			event.currentTarget.setPointerCapture(event.pointerId);
			return true;
		},
		[centerRef, zoom],
	);

	const handlePanPointerMove = useCallback(
		({ event }: { event: React.PointerEvent }) => {
			const panSession = panSessionRef.current;
			if (!panSession) {
				return false;
			}

			event.preventDefault();
			event.stopPropagation();

			const deltaX = event.clientX - panSession.clientX;
			const deltaY = event.clientY - panSession.clientY;
			const nextCenter = clampViewportCenter({
				canvasHeight,
				canvasWidth,
				centerX: panSession.centerX - deltaX / viewportScale,
				centerY: panSession.centerY - deltaY / viewportScale,
				scale: viewportScale,
				viewportHeight,
				viewportWidth,
			});

			setCenter(nextCenter);
			return true;
		},
		[canvasHeight, canvasWidth, viewportHeight, viewportScale, viewportWidth, setCenter],
	);

	const handlePanPointerUp = useCallback(
		({ event }: { event: React.PointerEvent }) => {
			const panSession = panSessionRef.current;
			if (!panSession) {
				return false;
			}

			if (event.currentTarget.hasPointerCapture(panSession.pointerId)) {
				event.currentTarget.releasePointerCapture(panSession.pointerId);
			}

			panSessionRef.current = null;
			setIsPanning(false);
			return true;
		},
		[],
	);

	const resetPanSession = useCallback(() => {
		panSessionRef.current = null;
		setIsPanning(false);
	}, []);

	return {
		isPanning,
		handlePanPointerDown,
		handlePanPointerMove,
		handlePanPointerUp,
		resetPanSession,
	};
}
