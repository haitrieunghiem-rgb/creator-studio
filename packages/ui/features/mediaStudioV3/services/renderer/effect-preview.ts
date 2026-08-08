import { createCanvasSurface } from "./canvas-utils";
import {
	effectsRegistry,
	resolveCanvas2dPasses,
	resolveEffectPasses,
} from "@v3/effects";
import { applyCanvas2dPasses } from "@v3/effects/canvas2d-runner";
import effectPreviewSourceUrl from "@v3/effects/assets/effect-preview-source.webp";
import { buildDefaultParamValues } from "@v3/params/registry";
import type { ParamValues } from "@v3/params";
import { gpuRenderer } from "./gpu-renderer";

const PREVIEW_SIZE = 160;
export const EFFECT_PREVIEW_SOURCE_URL = effectPreviewSourceUrl;

const DEMONSTRATION_PARAMS: Readonly<Record<string, ParamValues>> = {
	brightness: { amount: 135 },
	contrast: { amount: 145 },
	saturation: { amount: 155 },
	hueRotate: { angle: 55 },
	exposure: { stops: 0.7 },
	temperature: { value: 35 },
};

export function getEffectPreviewParams(effectType: string): ParamValues {
	return DEMONSTRATION_PARAMS[effectType] ?? {};
}

class EffectPreviewService {
	private testSourceCanvas: OffscreenCanvas | null = null;
	private previewImageElement: HTMLImageElement | null = null;
	private onReadyCallbacks = new Set<() => void>();

	readonly PREVIEW_SIZE = PREVIEW_SIZE;

	constructor() {
		this.loadPreviewImage();
	}

	onPreviewImageReady({ callback }: { callback: () => void }): () => void {
		this.onReadyCallbacks.add(callback);
		return () => this.onReadyCallbacks.delete(callback);
	}

	renderPreview({
		effectType,
		params,
		targetCanvas,
		uniformDimensions,
	}: {
		effectType: string;
		params: ParamValues;
		targetCanvas: HTMLCanvasElement;
		uniformDimensions?: { width: number; height: number };
	}): void {
		const size = PREVIEW_SIZE;
		const targetCtx = targetCanvas.getContext(
			"2d",
		) as CanvasRenderingContext2D | null;
		if (!targetCtx) {
			return;
		}

		targetCanvas.width = size;
		targetCanvas.height = size;

		const source = this.getTestSource({ width: size, height: size });
		if (!source) {
			targetCtx.clearRect(0, 0, size, size);
			return;
		}

		try {
			const definition = effectsRegistry.get(effectType);
			const previewParams =
				Object.keys(params).length > 0
					? params
					: getEffectPreviewParams(effectType);
			const resolvedParams =
				Object.keys(previewParams).length > 0
					? previewParams
					: buildDefaultParamValues(definition.params);

			const passes = resolveEffectPasses({
				definition,
				effectParams: resolvedParams,
				width: uniformDimensions?.width ?? size,
				height: uniformDimensions?.height ?? size,
			});
			const canvas2dPasses = resolveCanvas2dPasses({
				definition,
				effectParams: resolvedParams,
				width: uniformDimensions?.width ?? size,
				height: uniformDimensions?.height ?? size,
			});

			let working: OffscreenCanvas | HTMLCanvasElement = source;
			if (canvas2dPasses.length > 0) {
				const { canvas, context } = createCanvasSurface({
					width: size,
					height: size,
				});
				context.drawImage(source, 0, 0, size, size);
				applyCanvas2dPasses({
					ctx: context,
					width: size,
					height: size,
					passes: canvas2dPasses,
				});
				working = canvas;
			}
			if (passes.length > 0 && working instanceof OffscreenCanvas) {
				working = this.applyGpuEffect({
					source: working,
					width: size,
					height: size,
					passes,
				});
			}

			targetCtx.drawImage(working, 0, 0, size, size);
		} catch (error) {
			console.warn("Failed to render effect preview", { effectType, error });
			targetCtx.clearRect(0, 0, size, size);
			targetCtx.drawImage(source, 0, 0, size, size);
		}
	}

	private loadPreviewImage(): void {
		if (typeof window === "undefined") return;
		const image = new Image();
		image.onload = () => {
			this.testSourceCanvas = null;
			for (const callback of this.onReadyCallbacks) {
				callback();
			}
		};
		image.src = EFFECT_PREVIEW_SOURCE_URL;
		this.previewImageElement = image;
	}

	private createTestSource({
		width,
		height,
	}: {
		width: number;
		height: number;
	}): OffscreenCanvas | null {
		const isImageReady =
			this.previewImageElement?.complete &&
			(this.previewImageElement.naturalWidth ?? 0) > 0;
		if (!isImageReady || !this.previewImageElement) {
			return null;
		}

		const { canvas, context } = createCanvasSurface({ width, height });
		context.drawImage(this.previewImageElement, 0, 0, width, height);
		return canvas;
	}

	private getTestSource({
		width,
		height,
	}: {
		width: number;
		height: number;
	}): OffscreenCanvas | null {
		if (
			!this.testSourceCanvas ||
			this.testSourceCanvas.width !== width ||
			this.testSourceCanvas.height !== height
		) {
			this.testSourceCanvas = this.createTestSource({ width, height });
		}
		return this.testSourceCanvas;
	}

	private applyGpuEffect({
		source,
		width,
		height,
		passes,
	}: {
		source: OffscreenCanvas;
		width: number;
		height: number;
		passes: ReturnType<typeof resolveEffectPasses>;
	}): OffscreenCanvas {
		return gpuRenderer.applyEffect({
			source,
			width,
			height,
			passes,
		});
	}
}

export const effectPreviewService = new EffectPreviewService();
