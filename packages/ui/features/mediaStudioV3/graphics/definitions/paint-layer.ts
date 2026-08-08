import type { GraphicDefinition } from "../types";
import { parsePaintStrokes } from "@v3/image-editing/paint";

const strokeCache = new Map<string, ReturnType<typeof parsePaintStrokes>>();

function readCachedStrokes(value: unknown) {
	const key = typeof value === "string" ? value : "";
	const cached = strokeCache.get(key);
	if (cached) return cached;
	const strokes = parsePaintStrokes(key);
	if (strokeCache.size >= 24) strokeCache.delete(strokeCache.keys().next().value ?? "");
	strokeCache.set(key, strokes);
	return strokes;
}

export const paintLayerGraphicDefinition: GraphicDefinition = {
	id: "paint-layer",
	name: "Paint layer",
	keywords: ["paint", "brush", "eraser"],
	params: [],
	render({ ctx, params, width, height }) {
		ctx.clearRect(0, 0, width, height);
		ctx.save();
		ctx.lineCap = "round";
		ctx.lineJoin = "round";
		for (const stroke of readCachedStrokes(params["paint.strokes"])) {
			const points = stroke.points.map((point) => ({ x: point.x * width, y: point.y * height }));
			const first = points[0];
			if (!first) continue;
			ctx.globalCompositeOperation = stroke.mode === "erase" ? "destination-out" : "source-over";
			ctx.strokeStyle = stroke.color;
			ctx.fillStyle = stroke.color;
			ctx.lineWidth = Math.max(1, stroke.size * width);
			if (points.length === 1) {
				ctx.beginPath();
				ctx.arc(first.x, first.y, ctx.lineWidth / 2, 0, Math.PI * 2);
				ctx.fill();
				continue;
			}
			ctx.beginPath();
			ctx.moveTo(first.x, first.y);
			for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
			ctx.stroke();
		}
		ctx.restore();
	},
};
