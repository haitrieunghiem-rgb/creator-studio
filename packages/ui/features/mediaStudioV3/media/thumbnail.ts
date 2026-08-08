const THUMBNAIL_MAX_WIDTH = 1280;
const THUMBNAIL_MAX_HEIGHT = 720;
const MAX_CONCURRENT_VIDEO_THUMBNAILS = 2;

type ThumbnailJob<T> = {
	run: () => Promise<T>;
	resolve: (value: T) => void;
	reject: (reason: unknown) => void;
};

const thumbnailJobs: ThumbnailJob<unknown>[] = [];
let activeThumbnailJobs = 0;

function runThumbnailJobs(): void {
	while (
		activeThumbnailJobs < MAX_CONCURRENT_VIDEO_THUMBNAILS &&
		thumbnailJobs.length > 0
	) {
		const job = thumbnailJobs.shift();
		if (!job) return;
		activeThumbnailJobs += 1;
		void job.run().then(job.resolve, job.reject).finally(() => {
			activeThumbnailJobs -= 1;
			runThumbnailJobs();
		});
	}
}

function enqueueThumbnail<T>(run: () => Promise<T>): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		thumbnailJobs.push({
			run,
			resolve: resolve as (value: unknown) => void,
			reject,
		});
		runThumbnailJobs();
	});
}

export function thumbnailSize({
	width,
	height,
}: {
	width: number;
	height: number;
}): { width: number; height: number } {
	const aspectRatio = width / height;
	let targetWidth = width;
	let targetHeight = height;

	if (targetWidth > THUMBNAIL_MAX_WIDTH) {
		targetWidth = THUMBNAIL_MAX_WIDTH;
		targetHeight = Math.round(targetWidth / aspectRatio);
	}
	if (targetHeight > THUMBNAIL_MAX_HEIGHT) {
		targetHeight = THUMBNAIL_MAX_HEIGHT;
		targetWidth = Math.round(targetHeight * aspectRatio);
	}

	return { width: targetWidth, height: targetHeight };
}

export function renderThumbnailDataUrl({
	width,
	height,
	draw,
}: {
	width: number;
	height: number;
	draw: ({
		context,
		width,
		height,
	}: {
		context: CanvasRenderingContext2D;
		width: number;
		height: number;
	}) => void;
}): string {
	const size = thumbnailSize({ width, height });
	const canvas = document.createElement("canvas");
	canvas.width = size.width;
	canvas.height = size.height;
	const context = canvas.getContext("2d");

	if (!context) {
		throw new Error("Could not get canvas context");
	}

	draw({ context, width: size.width, height: size.height });
	return canvas.toDataURL("image/jpeg", 0.8);
}

/** Frame đầu từ URL phát được — dùng khi chưa có thumbnailUrl. */
export function captureVideoThumbnailFromUrl({
	url,
	seekSec = 0.1,
	timeoutMs = 8000,
}: {
	url: string;
	seekSec?: number;
	timeoutMs?: number;
}): Promise<string> {
	return enqueueThumbnail(() => captureVideoThumbnailNow({
		url,
		seekSec,
		timeoutMs,
	}));
}

function captureVideoThumbnailNow({
	url,
	seekSec,
	timeoutMs,
}: {
	url: string;
	seekSec: number;
	timeoutMs: number;
}): Promise<string> {
	return new Promise((resolve, reject) => {
		const video = document.createElement("video");
		video.crossOrigin = "anonymous";
		video.muted = true;
		video.playsInline = true;
		video.preload = "metadata";

		const cleanup = () => {
			video.removeAttribute("src");
			video.load();
		};

		const timer = window.setTimeout(() => {
			cleanup();
			reject(new Error("video thumbnail timeout"));
		}, timeoutMs);

		const finish = (dataUrl: string) => {
			window.clearTimeout(timer);
			cleanup();
			resolve(dataUrl);
		};

		const fail = (error: Error) => {
			window.clearTimeout(timer);
			cleanup();
			reject(error);
		};

		video.addEventListener(
			"seeked",
			() => {
				try {
					const w = video.videoWidth;
					const h = video.videoHeight;
					if (!w || !h) {
						fail(new Error("video has no dimensions"));
						return;
					}
					finish(
						renderThumbnailDataUrl({
							width: w,
							height: h,
							draw: ({ context, width, height }) => {
								context.drawImage(video, 0, 0, width, height);
							},
						}),
					);
				} catch (error) {
					fail(
						error instanceof Error
							? error
							: new Error("could not render video frame"),
					);
				}
			},
			{ once: true },
		);

		video.addEventListener(
			"loadedmetadata",
			() => {
				const dur = Number.isFinite(video.duration) ? video.duration : 0;
				const t =
					dur > 0 ? Math.min(seekSec, Math.max(0, dur - 0.05)) : 0;
				video.currentTime = t;
			},
			{ once: true },
		);

		video.addEventListener(
			"error",
			() => fail(new Error("could not load video for thumbnail")),
			{ once: true },
		);

		video.src = url;
	});
}
