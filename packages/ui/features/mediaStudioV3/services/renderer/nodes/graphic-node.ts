import { createCanvasSurface } from "../canvas-utils";
import {
	DEFAULT_GRAPHIC_SOURCE_SIZE,
	getGraphicDefinition,
	registerDefaultGraphics,
} from "@v3/graphics";
import type { ParamValues } from "@v3/params";
import {
	VisualNode,
	type ResolvedVisualNodeState,
	type VisualNodeParams,
} from "./visual-node";

export interface GraphicNodeParams extends VisualNodeParams {
	definitionId: string;
	params: ParamValues;
}

export interface ResolvedGraphicNodeState extends ResolvedVisualNodeState {
	resolvedParams: ParamValues;
}

const MAX_GRAPHIC_RASTER_SCALE = 4;

export function getGraphicRasterScale({
	renderedWidth,
	renderedHeight,
}: {
	renderedWidth: number;
	renderedHeight: number;
}): number {
	const renderedSize = Math.max(Math.abs(renderedWidth), Math.abs(renderedHeight));
	return Math.max(
		1,
		Math.min(MAX_GRAPHIC_RASTER_SCALE, Math.ceil(renderedSize / DEFAULT_GRAPHIC_SOURCE_SIZE)),
	);
}

export class GraphicNode extends VisualNode<
	GraphicNodeParams,
	ResolvedGraphicNodeState
> {
	private cachedKey: string | null = null;
	private cachedSource: OffscreenCanvas | null = null;

	constructor(params: GraphicNodeParams) {
		super(params);
		registerDefaultGraphics();
	}

	getSource({
		resolvedParams,
		rasterScale,
	}: {
		resolvedParams: ParamValues;
		rasterScale: number;
	}): OffscreenCanvas {
		const definition = getGraphicDefinition({
			definitionId: this.params.definitionId,
		});
		const cacheKey = JSON.stringify({
			definitionId: this.params.definitionId,
			params: resolvedParams,
			rasterScale,
		});
		if (this.cachedSource && this.cachedKey === cacheKey) {
			return this.cachedSource;
		}

		const rasterSize = DEFAULT_GRAPHIC_SOURCE_SIZE * rasterScale;
		const { canvas, context } = createCanvasSurface({
			width: rasterSize,
			height: rasterSize,
		});
		context.scale(rasterScale, rasterScale);

		definition.render({
			ctx: context,
			params: resolvedParams,
			width: DEFAULT_GRAPHIC_SOURCE_SIZE,
			height: DEFAULT_GRAPHIC_SOURCE_SIZE,
		});

		this.cachedKey = cacheKey;
		this.cachedSource = canvas;
		return canvas;
	}
}
