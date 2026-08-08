import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEditor } from "@v3/editor/use-editor";
import { useRafLoop } from "@v3/hooks/use-raf-loop";
import { useContainerSize } from "@v3/hooks/use-container-size";
import { useFullscreen } from "@v3/hooks/use-fullscreen";
import { CanvasRenderer } from "@v3/services/renderer/canvas-renderer";
import {
	createCommittedStudioFrameCaptureProvider,
	registerCommittedStudioFrameCaptureProvider,
} from "@v3/services/renderer/studio-frame-capture";
import { getStudioRuntimeCapabilities } from "@v3/compat/studio-runtime";
import { TICKS_PER_SECOND } from "@v3/wasm";
import type { RootNode } from "@v3/services/renderer/nodes/root-node";
import { buildScene } from "@v3/services/renderer/scene-builder";
import { PreviewOverlayLayer } from "./overlay-layer";
import { PreviewInteractionOverlay } from "./preview-interaction-overlay";
import { ContextMenu, ContextMenuTrigger } from "@v3/components/ui/context-menu";
import type {
	PreviewOverlayControl,
	PreviewOverlayInstance,
} from "@v3/preview/overlays";
import { PreviewContextMenu } from "./context-menu";
import { StudioChromeDock } from "@v3/components/studio/studio-chrome-dock";
import {
	StudioLuminaPreviewBadges,
	StudioLuminaPreviewTransport,
} from "./StudioLuminaPreviewTransport";
import { EmptyViewportPlaceholder } from "./EmptyViewportPlaceholder";
import { DEFAULT_CANVAS_SIZE } from "@v3/canvas/sizes";
import { capPreviewFrameRate, DEFAULT_FPS } from "@v3/fps/defaults";
import {
	PreviewViewportProvider,
	PreviewViewportScene,
	usePreviewViewportState,
} from "./preview-viewport";
import { usePreviewStore } from "@v3/preview/preview-store";
import { presentPreviewFrame } from "./preview-presentation";
import { normalizeWheelDelta } from "./preview-wheel";

function usePreviewSize() {
	const canvasSize = useEditor(
		(e) => e.project.getActiveOrNull()?.settings.canvasSize,
	);

	return {
		width: canvasSize?.width ?? DEFAULT_CANVAS_SIZE.width,
		height: canvasSize?.height ?? DEFAULT_CANVAS_SIZE.height,
	};
}

export function PreviewPanel({
	chromeVariant = "standard",
	overlayControls,
	overlayInstances,
	onOverlayVisibilityChange,
}: {
	chromeVariant?: "standard" | "lumina";
	overlayControls: PreviewOverlayControl[];
	overlayInstances: PreviewOverlayInstance[];
	onOverlayVisibilityChange: (params: {
		overlayId: string;
		isVisible: boolean;
	}) => void;
}) {
	const containerRef = useRef<HTMLDivElement>(null);
	const [container, setContainer] = useState<HTMLDivElement | null>(null);
	const { toggleFullscreen } = useFullscreen({ containerRef });
	const handleContainerRef = useCallback((node: HTMLDivElement | null) => {
		containerRef.current = node;
		setContainer(node);
	}, []);

	return (
		<div
			ref={handleContainerRef}
			className="panel studio-docked-panel relative flex size-full min-h-0 min-w-0 flex-col overflow-hidden"
		>
			<PreviewCanvas
				chromeVariant={chromeVariant}
				container={container}
				onToggleFullscreen={toggleFullscreen}
				overlayControls={overlayControls}
				overlayInstances={overlayInstances}
				onOverlayVisibilityChange={onOverlayVisibilityChange}
			/>
			<RenderTreeController />
		</div>
	);
}

function RenderTreeController() {
	const editor = useEditor();
	// Version counter O(1) thay cho deep-equals tracks tree O(n keyframes).
	const tracksVersion = useEditor((e) => e.timeline.getVersion());
	const mediaAssets = useEditor((e) => e.media.getAssets());
	const activeProject = useEditor((e) => e.project.getActiveOrNull());
	const editingTextTarget = usePreviewStore((s) => s.editingTextTarget);

	const { width, height } = usePreviewSize();

	useEffect(() => {
		// Đọc tracks tươi bên trong effect — tracksVersion trong dep array đảm bảo
		// effect chạy lại khi timeline thay đổi mà không cần deep-compare.
		const tracks =
			editor.timeline.getPreviewTracks() ??
			editor.scenes.getActiveSceneOrNull()?.tracks ??
			null;
		if (!activeProject || !tracks) return;

		const duration = editor.timeline.getTotalDuration();
		const renderTree = buildScene({
			tracks,
			mediaAssets,
			duration,
			canvasSize: { width, height },
			background: activeProject.settings.background,
			isPreview: true,
			excludeTextElementId: editingTextTarget?.elementId ?? null,
		});

		editor.renderer.setRenderTree({ renderTree });
	}, [
		tracksVersion,
		mediaAssets,
		activeProject?.settings.background,
		width,
		height,
		editingTextTarget?.elementId,
	]);

	return null;
}

function PreviewCanvas({
	chromeVariant,
	container,
	onToggleFullscreen,
	overlayControls,
	overlayInstances,
	onOverlayVisibilityChange,
}: {
	chromeVariant: "standard" | "lumina";
	container: HTMLElement | null;
	onToggleFullscreen: () => void;
	overlayControls: PreviewOverlayControl[];
	overlayInstances: PreviewOverlayInstance[];
	onOverlayVisibilityChange: (params: {
		overlayId: string;
		isVisible: boolean;
	}) => void;
}) {
	const canvasMountRef = useRef<HTMLDivElement>(null);
	const presentationCanvasRef = useRef<HTMLCanvasElement | null>(null);
	const viewportRef = useRef<HTMLDivElement>(null);
	const lastFrameRef = useRef(-1);
	const lastSceneRef = useRef<RootNode | null>(null);
	const renderingRef = useRef(false);
	const activeRenderPromisesRef = useRef(new Set<Promise<void>>());
	const evidenceCaptureActiveRef = useRef(false);
	const [evidenceCaptureActive, setEvidenceCaptureActive] = useState(false);
	const renderStartedAtRef = useRef(0);
	const { width: nativeWidth, height: nativeHeight } = usePreviewSize();
	const viewportSize = useContainerSize({ containerRef: viewportRef });
	const editor = useEditor();
	const activeProject = useEditor((e) => e.project.getActiveOrNull());
	const renderTree = useEditor((e) => e.renderer.getRenderTree());
	const [isPlaying, playbackTime, isExporting] = useEditor((e) => [
		e.playback.getIsPlaying(),
		e.playback.getCurrentTime(),
		e.project.getExportState().isExporting,
	] as const);

	if (!activeProject) {
		return (
			<div className="studio-preview-stage flex min-h-0 flex-1 items-center justify-center bg-[#141414]">
				<p className="text-muted-foreground text-kb-md">Đang mở project…</p>
			</div>
		);
	}
	// Empty state: chưa có media VÀ chưa có element timeline → placeholder upload.
	const hasMedia = useEditor((e) => e.media.getAssets().length > 0);
	const hasTimelineElements = useEditor((e) => {
		const scene = e.scenes.getActiveSceneOrNull();
		if (!scene) return false;
		const allTracks = [...scene.tracks.overlay, scene.tracks.main];
		return allTracks.some(
			(track) =>
				!("hidden" in track && track.hidden) &&
				track.elements.some((element) => !("hidden" in element && element.hidden)),
		);
	});
	const showEmptyPlaceholder = !hasMedia && !hasTimelineElements;
	const viewport = usePreviewViewportState({
		canvasHeight: nativeHeight,
		canvasWidth: nativeWidth,
		viewportHeight: viewportSize.height,
		viewportRef,
		viewportWidth: viewportSize.width,
	});
	const { canPan, panByScreenDelta, scaleZoom } = viewport;

	const renderer = useMemo(() => {
		return new CanvasRenderer({
			width: nativeWidth,
			height: nativeHeight,
			fps: capPreviewFrameRate(activeProject.settings.fps ?? DEFAULT_FPS),
		});
	}, [nativeWidth, nativeHeight, activeProject.settings.fps]);

	useEffect(() => {
		if (!renderTree || !getStudioRuntimeCapabilities().renderedFrameEvidence) return;
		return registerCommittedStudioFrameCaptureProvider(
			createCommittedStudioFrameCaptureProvider({
				editor,
				previewRenderer: renderer,
				getCanvasMount: () => canvasMountRef.current,
				getPreviewCanvas: () => presentationCanvasRef.current,
				getPreviewRenderTree: () => editor.renderer.getRenderTree(),
				waitForPreviewIdle: async () => {
					const pending = [...activeRenderPromisesRef.current];
					if (pending.length > 0) await Promise.allSettled(pending);
				},
				setCaptureActive: (active) => {
					evidenceCaptureActiveRef.current = active;
					setEvidenceCaptureActive(active);
				},
				invalidatePreviewFrame: () => {
					lastFrameRef.current = -1;
					lastSceneRef.current = null;
				},
			}),
		);
	}, [editor, renderer, renderTree]);

	// Present vào backing canvas theo đúng số pixel màn hình. Gắn thẳng frame
	// 4K/8K rồi để CSS thu nhỏ làm nét mảnh bị răng cưa ở chế độ Vừa.
	useEffect(() => {
		const mount = canvasMountRef.current;
		if (!mount) return;
		const presentationCanvas = document.createElement("canvas");
		Object.assign(presentationCanvas.style, {
			display: "block",
			width: "100%",
			height: "100%",
		});
		presentationCanvasRef.current = presentationCanvas;
		mount.appendChild(presentationCanvas);
		return () => {
			presentationCanvasRef.current = null;
			if (presentationCanvas.parentElement === mount) {
				mount.removeChild(presentationCanvas);
			}
		};
	}, []);

	useEffect(() => {
		lastFrameRef.current = -1;
	}, [viewport.sceneHeight, viewport.sceneWidth]);

	const render = useCallback(() => {
		if (!renderTree || evidenceCaptureActive || evidenceCaptureActiveRef.current || isExporting) return false;
		if (renderingRef.current) {
			// Watchdog: 1 render treo quá lâu (fetch blob ~50MB khi clip ephemeral) →
			// giải phóng để vòng vẽ tiếp tục. Sau Fix A (ensureSinkInBackground) nhánh
			// này gần như không chạm — giữ làm lưới an toàn chống đơ vĩnh viễn.
			if (performance.now() - renderStartedAtRef.current < 2000) return true;
			// eslint-disable-next-line no-console
			console.warn('[Preview] render watchdog: giải phóng render kẹt');
		}

		const renderTime = Math.min(
			isPlaying ? editor.playback.getCurrentTime() : playbackTime,
			editor.timeline.getLastFrameTime(),
		);
		const ticksPerFrame = Math.round(
			(TICKS_PER_SECOND * renderer.fps.denominator) / renderer.fps.numerator,
		);
		const frame = Math.floor(renderTime / ticksPerFrame);

		if (
			frame === lastFrameRef.current &&
			renderTree === lastSceneRef.current
		) {
			return isPlaying && editor.playback.getIsPlaying();
		}

		renderStartedAtRef.current = performance.now();
		lastSceneRef.current = renderTree;
		lastFrameRef.current = frame;
		renderingRef.current = true;
		const pending = renderer
			.renderAndConsume({
				node: renderTree,
				time: renderTime,
				consume: (outputCanvas) => {
					const target = presentationCanvasRef.current;
					if (!target) return;
					presentPreviewFrame({
						source: outputCanvas,
						target,
						cssWidth: viewport.sceneWidth,
						cssHeight: viewport.sceneHeight,
						devicePixelRatio: window.devicePixelRatio || 1,
					});
				},
			})
			.catch((err) => {
				console.warn("[Preview] render failed:", err);
			});
		activeRenderPromisesRef.current.add(pending);
		void pending.finally(() => {
			renderingRef.current = false;
			activeRenderPromisesRef.current.delete(pending);
		});
		return true;
	}, [
		evidenceCaptureActive,
		renderer,
		renderTree,
		isExporting,
		isPlaying,
		playbackTime,
		editor.playback,
		editor.timeline,
		viewport.sceneHeight,
		viewport.sceneWidth,
	]);

	useRafLoop(render);

	useEffect(() => {
		const container = viewportRef.current;
		if (!container) return;

		let pendingZoomDelta = 0;
		let pendingPanDeltaX = 0;
		let pendingPanDeltaY = 0;
		let zoomRafId: ReturnType<typeof requestAnimationFrame> | null = null;
		let panRafId: ReturnType<typeof requestAnimationFrame> | null = null;

		const onWheel = (event: WheelEvent) => {
			const normalizedDeltaX = normalizeWheelDelta({
				delta: event.deltaX,
				deltaMode: event.deltaMode,
				pageSize: container.clientWidth,
			});
			const normalizedDeltaY = normalizeWheelDelta({
				delta: event.deltaY,
				deltaMode: event.deltaMode,
				pageSize: container.clientHeight,
			});
			const isZoomGesture = event.ctrlKey || event.metaKey;
			if (isZoomGesture) {
				event.preventDefault();
				pendingZoomDelta += normalizedDeltaY;

				if (zoomRafId === null) {
					zoomRafId = requestAnimationFrame(() => {
						const cappedDelta =
							Math.sign(pendingZoomDelta) *
							Math.min(Math.abs(pendingZoomDelta), 30);
						const zoomFactor = Math.exp(-cappedDelta / 300);

						scaleZoom({ factor: zoomFactor });
						pendingZoomDelta = 0;
						zoomRafId = null;
					});
				}

				return;
			}

			if (!canPan) {
				return;
			}

			if (normalizedDeltaX === 0 && normalizedDeltaY === 0) {
				return;
			}

			event.preventDefault();
			pendingPanDeltaX += normalizedDeltaX;
			pendingPanDeltaY += normalizedDeltaY;

			if (panRafId === null) {
				panRafId = requestAnimationFrame(() => {
					panByScreenDelta({
						deltaX: pendingPanDeltaX,
						deltaY: pendingPanDeltaY,
					});
					pendingPanDeltaX = 0;
					pendingPanDeltaY = 0;
					panRafId = null;
				});
			}
		};

		container.addEventListener("wheel", onWheel, {
			capture: true,
			passive: false,
		});

		return () => {
			container.removeEventListener("wheel", onWheel, {
				capture: true,
			});
			if (zoomRafId !== null) {
				cancelAnimationFrame(zoomRafId);
			}
			if (panRafId !== null) {
				cancelAnimationFrame(panRafId);
			}
		};
	}, [canPan, panByScreenDelta, scaleZoom]);

	return (
		<PreviewViewportProvider value={viewport}>
			<div className="flex size-full min-h-0 min-w-0 flex-col">
				<div className="studio-preview-stage min-h-0 min-w-0 flex-1 overflow-hidden">
					<div className="studio-preview-stage-inner relative flex size-full min-h-0 min-w-0 flex-col">
					<ContextMenu>
						<ContextMenuTrigger asChild>
							<div className="contents">
								<PreviewViewportScene
									viewportRef={viewportRef}
									canvasMountRef={canvasMountRef}
									viewport={viewport}
									backgroundColor={
										activeProject.settings.background.type === "blur"
											? "transparent"
											: activeProject?.settings.background.color
									}
								>
									{chromeVariant === "lumina" && (
										<StudioLuminaPreviewBadges
											canvasWidth={nativeWidth}
											canvasHeight={nativeHeight}
											left={viewport.sceneLeft}
											top={viewport.sceneTop}
											width={viewport.sceneWidth}
											height={viewport.sceneHeight}
											fps={Math.round(
												(activeProject.settings.fps ?? DEFAULT_FPS).numerator /
													(activeProject.settings.fps ?? DEFAULT_FPS).denominator,
											)}
										/>
									)}
									{showEmptyPlaceholder && nativeWidth && nativeHeight && (
										<EmptyViewportPlaceholder
											left={viewport.sceneLeft}
											top={viewport.sceneTop}
											width={viewport.sceneWidth}
											height={viewport.sceneHeight}
											canvasWidth={nativeWidth}
											canvasHeight={nativeHeight}
										/>
									)}
									<PreviewOverlayLayer
										instances={overlayInstances}
										plane="under-interaction"
									/>
									<PreviewInteractionOverlay />
									<PreviewOverlayLayer
										instances={overlayInstances}
										plane="over-interaction"
									/>
								</PreviewViewportScene>
							</div>
						</ContextMenuTrigger>
						<PreviewContextMenu
							onToggleFullscreen={onToggleFullscreen}
							container={container}
							overlayControls={overlayControls}
							onOverlayVisibilityChange={onOverlayVisibilityChange}
						/>
					</ContextMenu>
					</div>
				</div>
				{chromeVariant === "lumina" ? (
					<StudioLuminaPreviewTransport />
				) : (
					<StudioChromeDock onToggleFullscreen={onToggleFullscreen} />
				)}
			</div>
		</PreviewViewportProvider>
	);
}
