import {
	Input,
	ALL_FORMATS,
	BlobSource,
	CanvasSink,
	UrlSource,
	type WrappedCanvas,
} from "mediabunny";
import {
	isRangeStreamUrl,
	rangeOnlyFetch,
} from "@v3/media/mediabunny-url-source";
import { VideoCacheRetention } from "./retention";
import type { VideoSinkData } from "./types";

export class VideoCache {
	private sinks = new Map<string, VideoSinkData>();
	private initPromises = new Map<string, Promise<void>>();
	private frameChain = new Map<string, Promise<unknown>>();
	private seekGenerations = new Map<string, number>();
	/** Fallback URL không hỗ trợ Range — fetch blob một lần rồi decode. */
	private resolvedFiles = new Map<string, File>();
	private readonly retention: VideoCacheRetention;

	constructor(maxSinks = 4) {
		this.retention = new VideoCacheRetention(maxSinks);
	}

	retainVideos({ mediaIds }: { mediaIds: Iterable<string> }): () => void {
		return this.retention.retain({
			mediaIds,
			onRelease: () => this.evictExcessSinks(),
		});
	}

	async getFrameAt({
		mediaId,
		file,
		url,
		time,
	}: {
		mediaId: string;
		file: File;
		/** Bắt buộc khi file.size === 0 (URL-only asset). */
		url?: string;
		time: number;
	}): Promise<WrappedCanvas | null> {
		const sinkData = this.sinks.get(mediaId);
		if (!sinkData) {
			// Sink chưa sẵn sàng (clip ephemeral cần fetch ~50MB) → KHỞI TẠO NỀN,
			// KHÔNG await trong vòng vẽ. Trả null → renderer giữ frame trước (hoặc trống);
			// khi sink dựng xong, frame kế tiếp sẽ hiện ra. Fix chính chống "đơ khi Play".
			this.ensureSinkInBackground({ mediaId, file, url });
			return null;
		}
		this.touchSink(mediaId, sinkData);

		const generation = (this.seekGenerations.get(mediaId) ?? 0) + 1;
		this.seekGenerations.set(mediaId, generation);

		const previous = this.frameChain.get(mediaId) ?? Promise.resolve();
		const current = previous.then(() => {
			if (this.seekGenerations.get(mediaId) !== generation) {
				return sinkData.currentFrame ?? null;
			}
			return this.resolveFrame({ sinkData, time });
		});
		// frameChain LƯU bản đã swallow để lần gọi sau lấy `previous` không bị reject
		// và làm gãy chain. Caller phía dưới (`return current`) vẫn nhận raw promise —
		// decode error được log ở `resolveFrame`/`seekToTime`/`iterateToTime` rồi
		// propagate ra renderer (resolveTimeline) để render frame trống thay vì crash.
		this.frameChain.set(
			mediaId,
			current.catch(() => {}),
		);
		return current;
	}

	private async resolveFrame({
		sinkData,
		time,
	}: {
		sinkData: VideoSinkData;
		time: number;
	}): Promise<WrappedCanvas | null> {
		if (sinkData.nextFrame && sinkData.nextFrame.timestamp <= time) {
			sinkData.currentFrame = sinkData.nextFrame;
			sinkData.nextFrame = null;
			this.startPrefetch({ sinkData });
		}

		if (
			sinkData.currentFrame &&
			this.isFrameValid({ frame: sinkData.currentFrame, time })
		) {
			if (!sinkData.nextFrame && !sinkData.prefetching) {
				this.startPrefetch({ sinkData });
			}
			return sinkData.currentFrame;
		}

		if (
			sinkData.iterator &&
			sinkData.currentFrame &&
			time >= sinkData.lastTime &&
			time < sinkData.lastTime + 2.0
		) {
			const frame = await this.iterateToTime({ sinkData, targetTime: time });
			if (frame) {
				if (!sinkData.nextFrame && !sinkData.prefetching) {
					this.startPrefetch({ sinkData });
				}
				return frame;
			}
		}

		const frame = await this.seekToTime({ sinkData, time });
		if (frame && !sinkData.nextFrame && !sinkData.prefetching) {
			this.startPrefetch({ sinkData });
		}
		return frame;
	}

	private isFrameValid({
		frame,
		time,
	}: {
		frame: WrappedCanvas;
		time: number;
	}): boolean {
		return time >= frame.timestamp && time < frame.timestamp + frame.duration;
	}
	private async iterateToTime({
		sinkData,
		targetTime,
	}: {
		sinkData: VideoSinkData;
		targetTime: number;
	}): Promise<WrappedCanvas | null> {
		if (!sinkData.iterator) return null;

		try {
			while (true) {
				// Wait for any pending prefetch to finish before touching iterator
				if (sinkData.prefetching && sinkData.prefetchPromise) {
					await sinkData.prefetchPromise;
				}

				// Check if the nextFrame (which might have just arrived) is what we need
				if (
					sinkData.nextFrame &&
					sinkData.nextFrame.timestamp <= targetTime + 0.05 // Tolerance
				) {
					sinkData.currentFrame = sinkData.nextFrame;
					sinkData.nextFrame = null;
				} else {
					const { value: frame, done } = await sinkData.iterator.next();

					if (done || !frame) break;

					sinkData.currentFrame = frame;
				}

				const frame = sinkData.currentFrame;
				if (!frame) break;

				sinkData.lastTime = frame.timestamp;

				if (this.isFrameValid({ frame, time: targetTime })) {
					return frame;
				}

				if (frame.timestamp > targetTime + 1.0) break;
			}
		} catch (error) {
			console.warn("Iterator failed, will restart:", error);
			sinkData.iterator = null;
		}

		return null;
	}
	private async seekToTime({
		sinkData,
		time,
	}: {
		sinkData: VideoSinkData;
		time: number;
	}): Promise<WrappedCanvas | null> {
		try {
			if (sinkData.prefetching && sinkData.prefetchPromise) {
				await sinkData.prefetchPromise;
			}

			if (sinkData.iterator) {
				await sinkData.iterator.return();
				sinkData.iterator = null;
			}

			sinkData.nextFrame = null;
			sinkData.iterator = sinkData.sink.canvases(time);
			sinkData.lastTime = time;

			// Fetch current frame
			const { value: frame } = await sinkData.iterator.next();

			if (frame) {
				sinkData.currentFrame = frame;
				this.startPrefetch({ sinkData });
				return frame;
			}
		} catch (error) {
			console.warn("Failed to seek video:", error);
		}

		return null;
	}

	private startPrefetch({ sinkData }: { sinkData: VideoSinkData }): void {
		if (sinkData.prefetching || !sinkData.iterator || sinkData.nextFrame) {
			return;
		}

		sinkData.prefetching = true;
		sinkData.prefetchPromise = this.prefetchNextFrame({ sinkData });
	}

	private async prefetchNextFrame({
		sinkData,
	}: {
		sinkData: VideoSinkData;
	}): Promise<void> {
		if (!sinkData.iterator) {
			sinkData.prefetching = false;
			sinkData.prefetchPromise = null;
			return;
		}

		try {
			const { value: frame, done } = await sinkData.iterator.next();

			if (done || !frame) {
				sinkData.prefetching = false;
				sinkData.prefetchPromise = null;
				return;
			}

			sinkData.nextFrame = frame;
			sinkData.prefetching = false;
			sinkData.prefetchPromise = null;
		} catch (error) {
			console.warn("Prefetch failed:", error);
			sinkData.prefetching = false;
			sinkData.prefetchPromise = null;
			sinkData.iterator = null;
		}
	}
	/**
	 * Prewarm sink + SEEK sẵn tới in-point (giây) trước khi phát. Nạp sink-at-0 chưa
	 * đủ: lúc phát tới clip vẫn phải SEEK tới đuôi (in-point) → trễ → NHÁY ĐEN 1 nhịp
	 * khi cắt cảnh. Seek trước → currentFrame = in-point sẵn → cắt mượt. Best-effort.
	 */
	async prewarmAt({
		mediaId,
		file,
		url,
		time,
	}: {
		mediaId: string;
		file: File;
		url?: string;
		time: number;
	}): Promise<void> {
		try {
			await this.ensureReadyAt({ mediaId, file, url, time });
		} catch {
			/* best-effort prewarm */
		}
	}

	/** Export/standalone load: frame đầu phải sẵn sàng, lỗi phải nổi lên thay vì xuất đen. */
	async ensureReadyAt({
		mediaId,
		file,
		url,
		time,
	}: {
		mediaId: string;
		file: File;
		url?: string;
		time: number;
	}): Promise<void> {
		await this.ensureSink({ mediaId, file, url });
		const frame = await this.getFrameAt({ mediaId, file, url, time });
		if (!frame) throw new Error(`Video ${mediaId}: không decode được frame tại ${time}s`);
	}

	private async resolveSourceFile({
		mediaId,
		file,
		url,
	}: {
		mediaId: string;
		file: File;
		url?: string;
	}): Promise<File> {
		if (file.size > 0) return file;
		const cached = this.resolvedFiles.get(mediaId);
		if (cached && cached.size > 0) return cached;
		if (!url?.trim()) {
			throw new Error(`Video ${mediaId}: empty file and no URL`);
		}
		const res = await fetch(url);
		if (!res.ok) {
			throw new Error(`Video ${mediaId}: fetch failed ${res.status} url=${String(url).slice(0, 90)}`);
		}
		const contentType = res.headers.get("content-type") || "";
		if (contentType.includes("text/html") || contentType.includes("application/json")) {
			throw new Error(`Video ${mediaId}: URL returned ${contentType}, not video`);
		}
		const blob = await res.blob();
		const resolved = new File(
			[blob],
			file.name || "video.mp4",
			{ type: blob.type || file.type || "video/mp4" },
		);
		this.resolvedFiles.set(mediaId, resolved);
		return resolved;
	}

	/** Dựng sink ở chế độ nền — không chặn vòng vẽ. Idempotent. */
	private ensureSinkInBackground({
		mediaId,
		file,
		url,
	}: {
		mediaId: string;
		file: File;
		url?: string;
	}): void {
		if (this.sinks.has(mediaId) || this.initPromises.has(mediaId)) return;
		const initPromise = this.initializeSink({ mediaId, file, url });
		this.initPromises.set(mediaId, initPromise);
		initPromise
			.catch((err) => console.warn(`[VideoCache] background sink init failed ${mediaId}:`, err))
			.finally(() => {
				if (this.initPromises.get(mediaId) === initPromise) this.initPromises.delete(mediaId);
			});
	}

	private async ensureSink({
		mediaId,
		file,
		url,
	}: {
		mediaId: string;
		file: File;
		url?: string;
	}): Promise<void> {
		if (this.sinks.has(mediaId)) return;

		if (this.initPromises.has(mediaId)) {
			await this.initPromises.get(mediaId);
			return;
		}

		const initPromise = this.initializeSink({ mediaId, file, url });
		this.initPromises.set(mediaId, initPromise);

		try {
			await initPromise;
		} finally {
			if (this.initPromises.get(mediaId) === initPromise) this.initPromises.delete(mediaId);
		}
	}
	private async initializeSink({
		mediaId,
		file,
		url,
	}: {
		mediaId: string;
		file: File;
		url?: string;
	}): Promise<void> {
		const generation = this.retention.captureGeneration(mediaId);
		const input = file.size === 0 && url && isRangeStreamUrl(url)
			? new Input({
					source: new UrlSource(url, {
						fetchFn: rangeOnlyFetch,
						getRetryDelay: () => null,
						maxCacheSize: 8 * 1024 * 1024,
						parallelism: 1,
					}),
					formats: ALL_FORMATS,
				})
			: new Input({
					source: new BlobSource(await this.resolveSourceFile({ mediaId, file, url })),
					formats: ALL_FORMATS,
				});

		try {
			const videoTrack = await input.getPrimaryVideoTrack();
			if (!videoTrack) {
				throw new Error("No video track found");
			}

			const canDecode = await videoTrack.canDecode();
			if (!canDecode) {
				throw new Error("Video codec not supported for decoding");
			}

			const sink = new CanvasSink(videoTrack, {
				poolSize: 3,
				fit: "contain",
			});
			if (!this.retention.isCurrent(mediaId, generation)) {
				this.resolvedFiles.delete(mediaId);
				throw new Error(`Video ${mediaId}: khởi tạo decoder đã bị huỷ`);
			}

			this.sinks.set(mediaId, {
				input,
				sink,
				iterator: null,
				currentFrame: null,
				nextFrame: null,
				lastTime: -1,
				prefetching: false,
				prefetchPromise: null,
			});
			this.evictExcessSinks();
		} catch (error) {
			input.dispose();
			console.error(`Failed to initialize video sink for ${mediaId}:`, error);
			throw error;
		}
	}

	private touchSink(mediaId: string, sinkData: VideoSinkData): void {
		this.sinks.delete(mediaId);
		this.sinks.set(mediaId, sinkData);
	}

	private evictExcessSinks(): void {
		while (true) {
			const mediaId = this.retention.selectEvictionCandidate([...this.sinks.keys()]);
			if (!mediaId) return;
			this.clearVideo({ mediaId });
		}
	}

	clearVideo({ mediaId }: { mediaId: string }): void {
		this.retention.invalidate(mediaId);
		this.resolvedFiles.delete(mediaId);
		const sinkData = this.sinks.get(mediaId);
		if (sinkData) {
			if (sinkData.iterator) {
				void sinkData.iterator.return();
			}

			sinkData.input.dispose();
			this.sinks.delete(mediaId);
		}

		this.initPromises.delete(mediaId);
		this.frameChain.delete(mediaId);
		this.seekGenerations.delete(mediaId);
	}

	clearAll(): void {
		this.retention.clearRetained();
		this.resolvedFiles.clear();
		const mediaIds = new Set([...this.sinks.keys(), ...this.initPromises.keys()]);
		for (const mediaId of mediaIds) {
			this.clearVideo({ mediaId });
		}
	}

	getStats() {
		return {
			totalSinks: this.sinks.size,
			activeSinks: Array.from(this.sinks.values()).filter((s) => s.iterator)
				.length,
			cachedFrames: Array.from(this.sinks.values()).filter(
				(s) => s.currentFrame,
			).length,
		};
	}
}

export const videoCache = new VideoCache();
