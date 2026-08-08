/**
 * selfieSegmenter — singleton MediaPipe Tasks Vision ImageSegmenter dùng cho
 * effect "Tách phông nền" (effects/definitions/removeBg).
 *
 * - Tải wasm + model selfie từ `/mediapipe` đã bundle để chạy không cần mạng.
 * - `segment()` ở IMAGE mode trả ĐỒNG BỘ → gọi được trong pixelOp của canvas2d
 *   effect (không await được trong vòng vẽ). Model load ASYNC một lần; trong lúc
 *   chưa sẵn sàng `segmentForeground` trả null → effect no-op (giữ frame gốc).
 * - Import MediaPipe bằng dynamic import() để KHÔNG nạp thư viện browser khi chạy
 *   unit test (Node) / lúc đăng ký effect.
 */
import type {
	ImageSegmenter,
	ImageSegmenterResult,
} from "@mediapipe/tasks-vision";

const WASM_BASE = "/mediapipe/wasm";
const MODEL_PATH = "/mediapipe/selfie_segmenter.tflite";

type Status = "idle" | "loading" | "ready" | "error";

type ScratchCanvas = OffscreenCanvas;

class SelfieSegmenter {
	private segmenter: ImageSegmenter | null = null;
	private status: Status = "idle";
	private loadPromise: Promise<void> | null = null;
	private readyCallbacks = new Set<() => void>();
	private scratch: ScratchCanvas | null = null;
	private scratchCtx: OffscreenCanvasRenderingContext2D | null = null;

	isReady(): boolean {
		return this.status === "ready" && this.segmenter !== null;
	}

	getStatus(): Status {
		return this.status;
	}

	/** Kích hoạt tải model ở nền (idempotent, an toàn gọi mỗi frame). */
	preload(): void {
		if (typeof window === "undefined" || typeof document === "undefined") {
			return;
		}
		if (this.status === "ready" || this.status === "loading") return;
		void this.load();
	}

	onReady({ callback }: { callback: () => void }): () => void {
		if (this.isReady()) {
			callback();
			return () => {};
		}
		this.readyCallbacks.add(callback);
		return () => this.readyCallbacks.delete(callback);
	}

	private async load(): Promise<void> {
		if (this.loadPromise) return this.loadPromise;
		this.status = "loading";
		this.loadPromise = (async () => {
			try {
				const vision = await import("@mediapipe/tasks-vision");
				const fileset =
					await vision.FilesetResolver.forVisionTasks(WASM_BASE);
				this.segmenter = await vision.ImageSegmenter.createFromOptions(
					fileset,
					{
						baseOptions: { modelAssetPath: MODEL_PATH },
						runningMode: "IMAGE",
						outputConfidenceMasks: true,
						outputCategoryMask: false,
					},
				);
				this.status = "ready";
				for (const cb of this.readyCallbacks) cb();
				this.readyCallbacks.clear();
			} catch (error) {
				this.status = "error";
				console.warn("[selfieSegmenter] tải model thất bại", error);
			}
		})();
		return this.loadPromise;
	}

	/**
	 * ĐỒNG BỘ: trả Float32Array (width*height) = P(foreground) ∈ [0,1], đã resample
	 * về đúng width×height của khung. `null` nếu model chưa sẵn sàng / lỗi.
	 */
	segmentForeground(source: ImageData): Float32Array | null {
		if (!this.isReady() || !this.segmenter) return null;
		const { width, height } = source;
		if (width <= 0 || height <= 0) return null;

		let result: ImageSegmenterResult | null = null;
		try {
			const ctx = this.ensureScratch({ width, height });
			if (!ctx) return null;
			ctx.putImageData(source, 0, 0);
			result = this.segmenter.segment(
				this.scratch as unknown as HTMLCanvasElement,
			) as ImageSegmenterResult;
			const mask = result.confidenceMasks?.[0];
			if (!mask) return null;
			const maskW = mask.width;
			const maskH = mask.height;
			// getAsFloat32Array trả COPY trong JS heap → an toàn dùng sau result.close().
			const raw = mask.getAsFloat32Array();
			if (maskW === width && maskH === height) return raw;
			return resampleBilinear({
				src: raw,
				srcW: maskW,
				srcH: maskH,
				dstW: width,
				dstH: height,
			});
		} catch (error) {
			console.warn("[selfieSegmenter] segment lỗi", error);
			return null;
		} finally {
			result?.close?.();
		}
	}

	private ensureScratch({
		width,
		height,
	}: {
		width: number;
		height: number;
	}): OffscreenCanvasRenderingContext2D | null {
		if (typeof OffscreenCanvas === "undefined") return null;
		if (
			!this.scratch ||
			this.scratch.width !== width ||
			this.scratch.height !== height
		) {
			this.scratch = new OffscreenCanvas(width, height);
			this.scratchCtx = this.scratch.getContext("2d", {
				willReadFrequently: true,
			});
		}
		return this.scratchCtx;
	}
}

/** Bilinear resample một mảng vô hướng (1 kênh). */
function resampleBilinear({
	src,
	srcW,
	srcH,
	dstW,
	dstH,
}: {
	src: Float32Array;
	srcW: number;
	srcH: number;
	dstW: number;
	dstH: number;
}): Float32Array {
	const out = new Float32Array(dstW * dstH);
	const sx = srcW / dstW;
	const sy = srcH / dstH;
	for (let y = 0; y < dstH; y++) {
		const fy = (y + 0.5) * sy - 0.5;
		const y0 = Math.max(0, Math.floor(fy));
		const y1 = Math.min(srcH - 1, y0 + 1);
		const wy = fy - y0;
		for (let x = 0; x < dstW; x++) {
			const fx = (x + 0.5) * sx - 0.5;
			const x0 = Math.max(0, Math.floor(fx));
			const x1 = Math.min(srcW - 1, x0 + 1);
			const wx = fx - x0;
			const a = src[y0 * srcW + x0];
			const b = src[y0 * srcW + x1];
			const c = src[y1 * srcW + x0];
			const d = src[y1 * srcW + x1];
			const top = a + (b - a) * wx;
			const bot = c + (d - c) * wx;
			out[y * dstW + x] = top + (bot - top) * wy;
		}
	}
	return out;
}

export const selfieSegmenter = new SelfieSegmenter();
