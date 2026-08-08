import type { Canvas2dContext, Canvas2dPass } from "@v3/effects/types";

/**
 * Apply a chain of Canvas2D effect passes to a context. The base content must
 * already be drawn on `ctx`. Each pass may apply a CSS filter (via re-draw),
 * an overlay paint with composite mode, and/or a pixel op via ImageData.
 */
export function applyCanvas2dPasses({
	ctx,
	width,
	height,
	passes,
}: {
	ctx: Canvas2dContext;
	width: number;
	height: number;
	passes: Canvas2dPass[];
}): void {
	if (passes.length === 0) return;

	for (const pass of passes) {
		if (pass.filter && pass.filter !== "none") {
			applyFilterToCanvas({ ctx, width, height, filter: pass.filter });
		}
		if (pass.overlay) {
			const previousComposite = ctx.globalCompositeOperation;
			const previousAlpha = ctx.globalAlpha;
			ctx.globalCompositeOperation = pass.overlay.composite;
			ctx.globalAlpha = pass.overlay.alpha ?? 1;
			pass.overlay.paint({ ctx, width, height });
			ctx.globalCompositeOperation = previousComposite;
			ctx.globalAlpha = previousAlpha;
		}
		if (pass.pixelOp) {
			const data = ctx.getImageData(0, 0, width, height);
			pass.pixelOp(data, { width, height });
			ctx.putImageData(data, 0, 0);
		}
	}
}

/**
 * Apply a CSS filter to the current content by re-blitting through a snapshot.
 * Necessary because `ctx.filter` only applies to subsequent draw calls, not to
 * pixels already on the canvas.
 */
function applyFilterToCanvas({
	ctx,
	width,
	height,
	filter,
}: {
	ctx: Canvas2dContext;
	width: number;
	height: number;
	filter: string;
}): void {
	const snapshot = takeSnapshot({ ctx, width, height });
	const previousFilter = ctx.filter;
	const previousComposite = ctx.globalCompositeOperation;
	ctx.globalCompositeOperation = "copy";
	ctx.filter = filter;
	ctx.drawImage(snapshot, 0, 0, width, height);
	ctx.filter = previousFilter;
	ctx.globalCompositeOperation = previousComposite;
}

function takeSnapshot({
	ctx,
	width,
	height,
}: {
	ctx: Canvas2dContext;
	width: number;
	height: number;
}): OffscreenCanvas | HTMLCanvasElement {
	const canvas =
		typeof OffscreenCanvas !== "undefined"
			? new OffscreenCanvas(width, height)
			: document.createElement("canvas");
	if (canvas instanceof HTMLCanvasElement) {
		canvas.width = width;
		canvas.height = height;
	}
	const sctx = canvas.getContext("2d");
	if (!sctx) {
		throw new Error("Failed to acquire 2d context for canvas snapshot");
	}
	sctx.drawImage(ctx.canvas as CanvasImageSource, 0, 0, width, height);
	return canvas as OffscreenCanvas | HTMLCanvasElement;
}

export function hashCanvas2dPasses({ passes }: { passes: Canvas2dPass[] }): string {
	return passes.map((pass) => pass.hashKey).join("|");
}
