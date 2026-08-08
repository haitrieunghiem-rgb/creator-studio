import type { ParamDefinition, ParamValues } from "@v3/params";

export interface Effect {
	id: string;
	type: string;
	params: ParamValues;
	enabled: boolean;
}

export type EffectUniformValue = number | number[];

export interface EffectPass {
	shader: string;
	uniforms: Record<string, EffectUniformValue>;
}

export interface EffectPassTemplate {
	shader: string;
	uniforms(params: {
		effectParams: ParamValues;
		width: number;
		height: number;
	}): Record<string, EffectUniformValue>;
}

export interface EffectRendererConfig {
	passes: EffectPassTemplate[];
	buildPasses?: (params: {
		effectParams: ParamValues;
		width: number;
		height: number;
	}) => EffectPass[];
}

export type Canvas2dContext =
	| CanvasRenderingContext2D
	| OffscreenCanvasRenderingContext2D;

export interface Canvas2dPass {
	/** CSS filter string applied to the drawImage call (`ctx.filter = ...`). */
	filter?: string;
	/** ctx.globalCompositeOperation for an overlay step that follows the base draw. */
	overlay?: {
		composite: GlobalCompositeOperation;
		alpha?: number;
		paint: (params: {
			ctx: Canvas2dContext;
			width: number;
			height: number;
		}) => void;
	};
	/** Custom per-pixel operation that mutates ImageData in place. */
	pixelOp?: (data: ImageData, params: { width: number; height: number }) => void;
	/** Stable hash key — feeds into texture contentHash so caching works. */
	hashKey: string;
}

export interface Canvas2dRendererConfig {
	buildPasses: (params: {
		effectParams: ParamValues;
		width: number;
		height: number;
	}) => Canvas2dPass[];
}

export interface EffectDefinition {
	type: string;
	name: string;
	keywords: string[];
	params: ParamDefinition[];
	/** GPU renderer (WASM gaussian-blur, mask-feather). */
	renderer?: EffectRendererConfig;
	/** CPU renderer via Canvas2D filter + pixel ops (everything else). */
	canvas2d?: Canvas2dRendererConfig;
	/** Tags for grouping in UI palette. */
	category?: EffectCategory;
}

export type EffectCategory =
	| "ai"
	| "color"
	| "blur"
	| "stylize"
	| "distort"
	| "light"
	| "vintage"
	| "glitch"
	| "lut";
