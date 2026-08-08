import type { EditorCore } from "@v3/core";
import { getStudioRuntimeCapabilities } from "@v3/compat/studio-runtime";
import { collectUsedVideoMediaIds } from "@v3/core/managers/export-video-assets";
import { videoCache } from "@v3/services/video-cache/service";
import {
	mediaTimeFromSeconds,
	mediaTimeToSeconds,
	roundFrameTime,
	type MediaTime,
} from "@v3/wasm";
import { CanvasRenderer } from "./canvas-renderer";
import { encodeStudioFrameJpeg, studioFrameCaptureSize } from "./studio-frame-capture-jpeg";
import {
	STUDIO_PREVIEW_IDLE_TIMEOUT_MS,
	STUDIO_VIDEO_PREWARM_TIMEOUT_MS,
	withStudioFrameCaptureTimeout,
} from "./studio-frame-capture-timeout";
import type { RootNode } from "./nodes/root-node";
import { buildScene } from "./scene-builder";
const MAX_CAPTURE_TIMESTAMPS = 4;
export type StudioFrameCaptureIdentity = {
	activeProjectId: string;
	activeSceneId: string;
	timelineVersion: number;
	settingsFingerprint: string;
	mediaFingerprint: string;
};

export type CapturedStudioFrame = {
	blob: Blob;
	timestampSec: number;
	timestampTicks: MediaTime;
	width: number;
	height: number;
};

export type CommittedStudioFrameCapture = {
	frames: CapturedStudioFrame[];
	identity: StudioFrameCaptureIdentity;
};

export type CommittedStudioFrameCaptureProvider = (
	timestampsSec: number[],
) => Promise<CommittedStudioFrameCapture>;
let activeProvider: CommittedStudioFrameCaptureProvider | null = null;
let captureQueue: Promise<unknown> = Promise.resolve();
const providerListeners = new Set<() => void>();

function notifyProviderListeners(): void {
	for (const listener of providerListeners) listener();
}

export function subscribeCommittedStudioFrameCaptureProvider(listener: () => void): () => void {
	providerListeners.add(listener);
	return () => providerListeners.delete(listener);
}

export function isCommittedStudioFrameCaptureProviderReady(): boolean {
	return getStudioRuntimeCapabilities().renderedFrameEvidence && activeProvider !== null;
}

export function registerCommittedStudioFrameCaptureProvider(
	provider: CommittedStudioFrameCaptureProvider,
): () => void {
	if (!getStudioRuntimeCapabilities().renderedFrameEvidence) return () => {};
	activeProvider = provider;
	notifyProviderListeners();
	return () => {
		if (activeProvider !== provider) return;
		activeProvider = null;
		notifyProviderListeners();
	};
}

export function captureCommittedStudioFrames(
	timestampsSec: number[],
): Promise<CommittedStudioFrameCapture> {
	if (!getStudioRuntimeCapabilities().renderedFrameEvidence) {
		return Promise.reject(new Error("Rendered-frame evidence chưa được bật cho Studio này"));
	}
	const provider = activeProvider;
	if (!provider) {
		return Promise.reject(new Error("Rendered-frame evidence provider chưa sẵn sàng"));
	}
	const run = captureQueue.then(() => provider(timestampsSec));
	captureQueue = run.then(() => undefined, () => undefined);
	return run;
}

type CaptureProviderDeps = {
	editor: EditorCore;
	previewRenderer: Pick<CanvasRenderer, "render">;
	getCanvasMount: () => HTMLDivElement | null;
	getPreviewCanvas: () => HTMLCanvasElement | null;
	getPreviewRenderTree: () => RootNode | null;
	waitForPreviewIdle: () => Promise<void>;
	setCaptureActive: (active: boolean) => void;
	invalidatePreviewFrame: () => void;
};

type CaptureContext = {
	identity: StudioFrameCaptureIdentity;
	project: ReturnType<EditorCore["project"]["getActive"]>;
	scene: ReturnType<EditorCore["scenes"]["getActiveScene"]>;
	mediaAssets: ReturnType<EditorCore["media"]["getAssets"]>;
	duration: MediaTime;
	lastFrameTime: MediaTime;
};

function readCaptureContext(editor: EditorCore): CaptureContext {
	const project = editor.project.getActiveOrNull();
	const scene = editor.scenes.getActiveSceneOrNull();
	if (!project || !scene) throw new Error("Không có project hoặc scene để chụp evidence");
	const duration = editor.timeline.getTotalDuration();
	if (duration <= 0) throw new Error("Timeline rỗng, không có frame để chụp evidence");
	const mediaAssets = editor.media.getAssets();
	return {
		project,
		scene,
		mediaAssets,
		duration,
		lastFrameTime: editor.timeline.getLastFrameTime(),
		identity: {
			activeProjectId: project.metadata.id,
			activeSceneId: scene.id,
			timelineVersion: editor.timeline.getVersion(),
			settingsFingerprint: JSON.stringify(project.settings),
			mediaFingerprint: JSON.stringify(mediaAssets.map((asset) => ({
				id: asset.id,
				type: asset.type,
				url: asset.url ?? "",
				size: asset.file.size,
				lastModified: asset.file.lastModified,
			}))),
		},
	};
}

function identityToken(identity: StudioFrameCaptureIdentity): string {
	return JSON.stringify(identity);
}
function normalizeTimestamps(
	timestampsSec: number[],
	context: CaptureContext,
): MediaTime[] {
	if (timestampsSec.length === 0) throw new Error("Cần ít nhất một timestamp để chụp evidence");
	if (timestampsSec.length > MAX_CAPTURE_TIMESTAMPS) {
		throw new Error(`Mỗi lượt evidence chỉ nhận tối đa ${MAX_CAPTURE_TIMESTAMPS} timestamp`);
	}
	const unique = new Map<number, MediaTime>();
	const lastSec = mediaTimeToSeconds({ time: context.lastFrameTime });
	for (const seconds of timestampsSec) {
		if (!Number.isFinite(seconds)) throw new Error("Timestamp evidence phải là số hữu hạn");
		const clamped = Math.max(0, Math.min(lastSec, seconds));
		const rounded = roundFrameTime({
			time: mediaTimeFromSeconds({ seconds: clamped }),
			fps: context.project.settings.fps,
		});
		const time = Math.min(rounded, context.lastFrameTime) as MediaTime;
		unique.set(time, time);
	}
	return [...unique.values()];
}

function freezePreview(
	mount: HTMLDivElement,
	output: HTMLCanvasElement,
): () => void {
	if (output.width <= 0 || output.height <= 0) {
		throw new Error("Preview canvas chưa sẵn sàng để chụp evidence");
	}
	const frozen = document.createElement("canvas");
	frozen.width = output.width;
	frozen.height = output.height;
	const context = frozen.getContext("2d");
	if (!context) throw new Error("Không tạo được frozen preview canvas");
	context.drawImage(output, 0, 0, frozen.width, frozen.height);
	Object.assign(frozen.style, {
		position: "absolute",
		inset: "0",
		width: "100%",
		height: "100%",
		pointerEvents: "none",
	});
	const previousVisibility = output.style.visibility || "";
	mount.appendChild(frozen);
	output.style.visibility = "hidden";
	return () => {
		output.style.visibility = previousVisibility;
		try {
			mount.removeChild(frozen);
		} catch {
			// Preview có thể đã unmount trong lúc capture; DOM đã tự cleanup.
		}
	};
}

async function prewarmCommittedVideos(context: CaptureContext): Promise<void> {
	const usedIds = collectUsedVideoMediaIds(context.scene.tracks);
	for (const asset of context.mediaAssets) {
		if (asset.type !== "video" || !asset.url || !usedIds.has(asset.id)) continue;
		await videoCache.ensureReadyAt({
			mediaId: asset.id,
			file: asset.file,
			url: asset.url,
			time: 0,
		});
	}
}

export function createCommittedStudioFrameCaptureProvider({
	editor,
	previewRenderer,
	getCanvasMount,
	getPreviewCanvas,
	getPreviewRenderTree,
	waitForPreviewIdle,
	setCaptureActive,
	invalidatePreviewFrame,
}: CaptureProviderDeps): CommittedStudioFrameCaptureProvider {
	return async (timestampsSec) => {
		if (timestampsSec.length > MAX_CAPTURE_TIMESTAMPS) {
			throw new Error(`Mỗi lượt evidence chỉ nhận tối đa ${MAX_CAPTURE_TIMESTAMPS} timestamp`);
		}
		const originalTime = editor.playback.getCurrentTime();
		const wasPlaying = editor.playback.getIsPlaying();
		let unfreeze: (() => void) | null = null;
		let captureError: unknown;
		let result: CommittedStudioFrameCapture | undefined;
		setCaptureActive(true);
		try {
			if (wasPlaying) editor.playback.pause();
			await withStudioFrameCaptureTimeout(
				waitForPreviewIdle(), STUDIO_PREVIEW_IDLE_TIMEOUT_MS, "Preview evidence chưa idle",
			);
			const context = readCaptureContext(editor);
			const times = normalizeTimestamps(timestampsSec, context);
			await withStudioFrameCaptureTimeout(
				prewarmCommittedVideos(context), STUDIO_VIDEO_PREWARM_TIMEOUT_MS, "Prewarm video evidence",
			);
			if (identityToken(readCaptureContext(editor).identity) !== identityToken(context.identity)) {
				throw new Error("Timeline đã thay đổi trong lúc chuẩn bị rendered-frame evidence");
			}
			const previewTree = getPreviewRenderTree();
			const mount = getCanvasMount();
			const previewCanvas = getPreviewCanvas();
			if (!previewTree || !mount || !previewCanvas) {
				throw new Error("Preview chưa sẵn sàng để chụp evidence");
			}
			unfreeze = freezePreview(mount, previewCanvas);
			const { canvasSize, fps, background } = context.project.settings;
			const rootNode = buildScene({
				tracks: context.scene.tracks,
				mediaAssets: context.mediaAssets,
				duration: context.duration,
				canvasSize,
				background,
				isPreview: false,
			});
			const evidenceRenderer = new CanvasRenderer({
				width: canvasSize.width,
				height: canvasSize.height,
				fps,
				strict: true,
			});
			const size = studioFrameCaptureSize(canvasSize.width, canvasSize.height);
			const frames: CapturedStudioFrame[] = [];
			for (const time of times) {
				const target = document.createElement("canvas");
				target.width = size.width;
				target.height = size.height;
				await evidenceRenderer.renderToCanvas({ node: rootNode, time, targetCanvas: target });
				frames.push({
					blob: await encodeStudioFrameJpeg(target),
					timestampSec: mediaTimeToSeconds({ time }),
					timestampTicks: time,
					...size,
				});
			}
			if (identityToken(readCaptureContext(editor).identity) !== identityToken(context.identity)) {
				throw new Error("Timeline đã thay đổi trong lúc chụp rendered-frame evidence");
			}
			result = { frames, identity: context.identity };
		} catch (error) {
			captureError = error;
		} finally {
			try {
				const previewTree = getPreviewRenderTree();
				if (unfreeze && previewTree) {
					await previewRenderer.render({
						node: previewTree,
						time: Math.min(originalTime, editor.timeline.getLastFrameTime()),
					});
				}
			} catch (error) {
				captureError ??= error;
			} finally {
				try {
					try {
						unfreeze?.();
					} finally {
						invalidatePreviewFrame();
					}
				} catch (error) {
					captureError ??= error;
				} finally {
					try {
						if (wasPlaying) editor.playback.play();
					} catch (error) {
						captureError ??= error;
					} finally {
						setCaptureActive(false);
					}
				}
			}
		}
		if (captureError) throw captureError;
		if (!result) throw new Error("Không tạo được rendered-frame evidence");
		return result;
	};
}
