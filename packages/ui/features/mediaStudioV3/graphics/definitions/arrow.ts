import type { ParamDefinition } from "@v3/params";
import type { GraphicDefinition } from "../types";

interface ArrowParams {
	fill: string;
	stroke: string;
	strokeWidth: number;
}

const ARROW_PARAMS: ParamDefinition<keyof ArrowParams & string>[] = [
	{
		key: "fill",
		label: "Fill",
		type: "color",
		default: "#ef4444",
	},
	{
		key: "stroke",
		label: "Color",
		type: "color",
		default: "#ef4444",
		group: "stroke",
	},
	{
		key: "strokeWidth",
		label: "Width",
		type: "number",
		default: 0,
		min: 0,
		max: 64,
		step: 1,
		shortLabel: "W",
		group: "stroke",
	},
];

export const arrowGraphicDefinition: GraphicDefinition = {
	id: "arrow",
	name: "Arrow",
	keywords: ["arrow", "pointer", "direction"],
	params: ARROW_PARAMS,
	render({ ctx, params, width, height }) {
		const fill = String(params.fill ?? "#ef4444");
		const stroke = String(params.stroke ?? fill);
		const strokeWidth = Math.max(0, Number(params.strokeWidth ?? 0));
		const path = new Path2D();
		path.moveTo(width * 0.05, height * 0.41);
		path.lineTo(width * 0.64, height * 0.41);
		path.lineTo(width * 0.64, height * 0.23);
		path.lineTo(width * 0.96, height * 0.5);
		path.lineTo(width * 0.64, height * 0.77);
		path.lineTo(width * 0.64, height * 0.59);
		path.lineTo(width * 0.05, height * 0.59);
		path.closePath();

		ctx.clearRect(0, 0, width, height);
		ctx.fillStyle = fill;
		ctx.fill(path);
		if (strokeWidth > 0) {
			ctx.strokeStyle = stroke;
			ctx.lineWidth = strokeWidth;
			ctx.lineJoin = "round";
			ctx.stroke(path);
		}
	},
};
