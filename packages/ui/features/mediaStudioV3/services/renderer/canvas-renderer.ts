import type { FrameRate } from "opencut-wasm";
import type { AnyBaseNode } from "./nodes/base-node";
import { createCanvasSurface } from "./canvas-utils";
import { buildFrameDescriptor } from "./compositor/frame-descriptor";
import { wasmCompositor } from "./compositor/wasm-compositor";
import { resolveRenderTree } from "./resolve";
import {
	measureSpanAsync,
	measureSpanSync,
	onRenderPerfFrameComplete,
} from "@v3/diagnostics/render-perf";

export type CanvasRendererParams = {
	width: number;
	height: number;
	fps: FrameRate;
	strict?: boolean;
};

let compositorTransactionTail = Promise.resolve();

async function runCompositorTransaction<T>(operation: () => Promise<T>): Promise<T> {
	const previous = compositorTransactionTail;
	let release!: () => void;
	compositorTransactionTail = new Promise<void>((resolve) => {
		release = resolve;
	});
	await previous;
	try {
		return await operation();
	} finally {
		release();
	}
}

export class CanvasRenderer {
	canvas: OffscreenCanvas;
	context: OffscreenCanvasRenderingContext2D;
	width: number;
	height: number;
	fps: FrameRate;
	private readonly strict: boolean;
	// 🐛 Bug #6 (28/05) — đếm số frame lỗi liên tiếp của wasmCompositor.render().
	// Trước đây nuốt im với `console.warn` mỗi frame → spam log + preview đóng băng
	// mà không có tín hiệu rõ. Sau 3 frame liên tiếp lỗi → escalate console.error
	// + giảm log mỗi 60 frame (~1s). Reset về 0 khi render thành công lại.
	private consecutiveRenderErrors = 0;

	constructor({ width, height, fps, strict = false }: CanvasRendererParams) {
		this.width = width;
		this.height = height;
		this.fps = fps;
		this.strict = strict;

		const surface = createCanvasSurface({ width, height });
		this.canvas = surface.canvas;
		this.context = surface.context;
	}

	getOutputCanvas(): HTMLCanvasElement {
		wasmCompositor.ensureInitialized({
			width: this.width,
			height: this.height,
		});
		return wasmCompositor.getCanvas();
	}

	setSize({ width, height }: { width: number; height: number }) {
		this.width = width;
		this.height = height;

		const surface = createCanvasSurface({ width, height });
		this.canvas = surface.canvas;
		this.context = surface.context;
	}

	async render({ node, time }: { node: AnyBaseNode; time: number }) {
		await runCompositorTransaction(() => this.renderUnlocked({ node, time }));
	}

	async renderAndConsume<T>({
		node,
		time,
		consume,
	}: {
		node: AnyBaseNode;
		time: number;
		consume: (canvas: HTMLCanvasElement) => Promise<T> | T;
	}): Promise<T> {
		return runCompositorTransaction(async () => {
			await this.renderUnlocked({ node, time });
			return consume(wasmCompositor.getCanvas());
		});
	}

	private async renderUnlocked({ node, time }: { node: AnyBaseNode; time: number }) {
		await measureSpanAsync({
			name: "resolve",
			fn: () => resolveRenderTree({ node, renderer: this, time }),
		});
		const { frame, textures } = await measureSpanAsync({
			name: "buildFrame",
			fn: () => buildFrameDescriptor({ node, renderer: this }),
		});
		wasmCompositor.ensureInitialized({
			width: this.width,
			height: this.height,
		});
		measureSpanSync({
			name: "syncTextures",
			fn: () => wasmCompositor.syncTextures(textures),
		});
		measureSpanSync({
			name: "renderFrame",
			fn: () => {
				try {
					wasmCompositor.render(frame);
					// Recovery — log một lần khi render thành công sau chuỗi lỗi.
					if (this.consecutiveRenderErrors > 0) {
						console.warn(
							`[CanvasRenderer] Recovered after ${this.consecutiveRenderErrors} consecutive renderFrame errors.`,
						);
						this.consecutiveRenderErrors = 0;
					}
				} catch (err) {
					if (this.strict) throw err;
					this.consecutiveRenderErrors += 1;
					const message = err instanceof Error ? err.message : String(err);
					if (this.consecutiveRenderErrors === 1) {
						console.warn("[CanvasRenderer] renderFrame failed:", message);
					} else if (this.consecutiveRenderErrors === 3) {
						console.error(
							`[CanvasRenderer] 🚨 3 consecutive renderFrame failures — preview likely frozen:`,
							message,
						);
					} else if (this.consecutiveRenderErrors % 60 === 0) {
						// Sau 3, log mỗi 60 frame (~1s @60fps) để hạn chế spam.
						console.error(
							`[CanvasRenderer] still failing (${this.consecutiveRenderErrors} consecutive):`,
							message,
						);
					}
				}
			},
		});
	}

	async renderToCanvas({
		node,
		time,
		targetCanvas,
	}: {
		node: AnyBaseNode;
		time: number;
		targetCanvas: HTMLCanvasElement;
	}) {
		await this.renderAndConsume({
			node,
			time,
			consume: (outputCanvas) => {
				const ctx = targetCanvas.getContext("2d");
				if (!ctx) {
					throw new Error("Failed to get target canvas context");
				}

				measureSpanSync({
					name: "drawImage",
					fn: () =>
						ctx.drawImage(
							outputCanvas,
							0,
							0,
							targetCanvas.width,
							targetCanvas.height,
						),
				});
			},
		});
		onRenderPerfFrameComplete();
	}
}
