import type { GradientAst } from "./parser";
import { parseBackgroundLayers } from "./gradientLayerParse";
import { drawLinearGradient } from "./gradientLinearCanvas";
import { drawRadialGradient } from "./gradientRadialCanvas";

export function drawCssBackground({
	ctx,
	width,
	height,
	css,
}: {
	ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
	width: number;
	height: number;
	css: string;
}): void {
	const layers = parseBackgroundLayers({ css });
	const layersInPaintOrder = layers.slice().reverse();

	for (const layer of layersInPaintOrder) {
		if (layer.type === "color") {
			ctx.fillStyle = layer.value;
			ctx.fillRect(0, 0, width, height);
			continue;
		}

		drawGradientLayer({ ctx, width, height, gradient: layer.value });
	}
}

const drawGradientLayer = ({
	ctx,
	width,
	height,
	gradient,
}: {
	ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
	width: number;
	height: number;
	gradient: GradientAst;
}): void => {
	if (gradient.type.includes("linear")) {
		drawLinearGradient({ ctx, width, height, gradient });
		return;
	}

	drawRadialGradient({ ctx, width, height, gradient });
};
