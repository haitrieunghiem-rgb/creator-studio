import { createContext, useContext } from "react";

export interface PreviewViewportContextValue {
	canPan: boolean;
	isAtFit: boolean;
	isAtActualSize: boolean;
	isPanning: boolean;
	sceneHeight: number;
	sceneLeft: number;
	sceneTop: number;
	sceneWidth: number;
	zoomPercent: number;
	canvasToOverlay: ({
		canvasX,
		canvasY,
	}: {
		canvasX: number;
		canvasY: number;
	}) => { x: number; y: number };
	fitToScreen: () => void;
	getDisplayScale: () => { x: number; y: number };
	handlePanPointerDown: ({
		event,
		allowPrimary,
	}: {
		event: React.PointerEvent;
		allowPrimary?: boolean;
	}) => boolean;
	handlePanPointerMove: ({ event }: { event: React.PointerEvent }) => boolean;
	handlePanPointerUp: ({ event }: { event: React.PointerEvent }) => boolean;
	positionToOverlay: ({
		positionX,
		positionY,
	}: {
		positionX: number;
		positionY: number;
	}) => { x: number; y: number };
	panByScreenDelta: ({
		deltaX,
		deltaY,
	}: {
		deltaX: number;
		deltaY: number;
	}) => void;
	resetPan: () => void;
	scaleZoom: ({ factor }: { factor: number }) => void;
	screenPixelsToLogicalThreshold: ({
		screenPixels,
	}: {
		screenPixels: number;
	}) => { x: number; y: number };
	screenToCanvas: ({
		clientX,
		clientY,
	}: {
		clientX: number;
		clientY: number;
	}) => { x: number; y: number } | null;
	setActualSize: () => void;
	setViewportPercent: ({ percent }: { percent: number }) => void;
	zoomIn: () => void;
	zoomOut: () => void;
}

const PreviewViewportContext =
	createContext<PreviewViewportContextValue | null>(null);

interface PreviewViewportProviderProps {
	children: React.ReactNode;
	value: PreviewViewportContextValue;
}

export function PreviewViewportProvider({
	children,
	value,
}: PreviewViewportProviderProps) {
	return (
		<PreviewViewportContext.Provider value={value}>
			{children}
		</PreviewViewportContext.Provider>
	);
}

export function usePreviewViewport() {
	const context = useContext(PreviewViewportContext);
	if (!context) {
		throw new Error(
			"usePreviewViewport must be used within PreviewViewportProvider",
		);
	}

	return context;
}
