/**
 * Parallelogram graphic — hình bình hành xéo (slant) cho banner và lower-third.
 * Vẽ 4 vertices skew theo trục X:
 *
 *   top-left   = (skew, 0)
 *   top-right  = (width, 0)
 *   bottom-right = (width - skew, height)
 *   bottom-left = (0, height)
 *
 * Skew > 0 → nghiêng phải (\__\), skew < 0 → nghiêng trái (/_/). Skew = 0 →
 * rectangle thường. Đơn vị skew = px tuyệt đối trên source bitmap.
 *
 * Title card section dùng parallelogram thay rectangle
 * để banner có cảm giác "động" / sport-stinger.
 */
import type { ParamDefinition } from "@v3/params";
import { applyAlignedStroke } from "../stroke";
import { STROKE_ALIGN_PARAM, type GraphicStrokeAlign } from "./shared";
import type { GraphicDefinition } from "../types";

interface ParallelogramParams {
	fill: string;
	stroke: string;
	strokeWidth: number;
	strokeAlign: GraphicStrokeAlign;
	/** Skew px — distance dịch ngang top-left so với bottom-left. */
	skew: number;
}

const PARALLELOGRAM_PARAMS: ParamDefinition<keyof ParallelogramParams & string>[] = [
	{
		key: "fill",
		label: "Fill",
		type: "color",
		default: "#000000",
	},
	{
		key: "stroke",
		label: "Color",
		type: "color",
		default: "#000000",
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
	STROKE_ALIGN_PARAM,
	{
		key: "skew",
		label: "Skew",
		type: "number",
		default: 40,
		min: -200,
		max: 200,
		step: 1,
		shortLabel: "Sk",
	},
];

export const parallelogramGraphicDefinition: GraphicDefinition = {
	id: "parallelogram",
	name: "Parallelogram",
	keywords: ["parallelogram", "slant", "skew", "banner"],
	params: PARALLELOGRAM_PARAMS,
	render({ ctx, params, width, height }) {
		const fill = String(params.fill ?? "#000000");
		const stroke = String(params.stroke ?? "#000000");
		const strokeWidth = Math.max(0, Number(params.strokeWidth ?? 0));
		const strokeAlign = (params.strokeAlign ?? "center") as GraphicStrokeAlign;
		const inset = strokeAlign === "center" ? strokeWidth / 2 : 0;
		const drawWidth = Math.max(1, width - inset * 2);
		const drawHeight = Math.max(1, height - inset * 2);

		// Skew clamp về tối đa nửa width để không "lật" hình.
		const skewRaw = Number(params.skew ?? 0);
		const skew = Math.max(-drawWidth / 2, Math.min(drawWidth / 2, skewRaw));

		ctx.clearRect(0, 0, width, height);
		const path = new Path2D();
		path.moveTo(inset + skew, inset); // top-left
		path.lineTo(inset + drawWidth, inset); // top-right
		path.lineTo(inset + drawWidth - skew, inset + drawHeight); // bottom-right
		path.lineTo(inset, inset + drawHeight); // bottom-left
		path.closePath();
		ctx.fillStyle = fill;
		ctx.fill(path);

		if (strokeWidth > 0) {
			applyAlignedStroke({
				ctx,
				path,
				strokeWidth,
				strokeAlign,
				strokeColor: stroke,
			});
		}
	},
};
