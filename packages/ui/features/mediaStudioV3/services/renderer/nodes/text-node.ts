import { BaseNode } from "./base-node";
import type { TextElement } from "@v3/timeline";
import type { Canvas2dPass, EffectPass } from "@v3/effects/types";
import type { BlendMode, Transform } from "@v3/rendering";
import { drawMeasuredTextLayout, strokeMeasuredTextLayout } from "@v3/text/primitives";
import type { MeasuredTextElement } from "@v3/text/measure-element";

export type TextNodeParams = TextElement & {
	transform: Transform;
	opacity: number;
	blendMode?: BlendMode;
	canvasCenter: { x: number; y: number };
	canvasHeight: number;
	textBaseline?: CanvasTextBaseline;
};

/**
 * Clip rectangle CANVAS-SPACE (px từ top-left canvas) — text element chỉ render
 * trong rect này, phần ngoài bị cắt. Dùng cho marquee ticker (chữ scroll chỉ
 * hiện trong cột bên phải sticker, không lộ qua vùng sticker/cạnh canvas).
 *
 * V3 không có generic overflow-clip cho element; em thêm hỗ trợ riêng text qua
 * `ctx.rect + ctx.clip` BEFORE translate (xem renderTextToContext).
 */
export interface TextClipRect {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

export interface ResolvedTextNodeState {
	transform: Transform;
	opacity: number;
	textColor: string;
	backgroundColor: string;
	/** Width của outline (0 = không vẽ). User > 0 cho kiểu "TỔNG HỢP" đỏ viền đen. */
	strokeWidth: number;
	strokeColor: string;
	/** Shadow (bóng đổ chữ). blur=0 + offsetX=0 + offsetY=0 = không vẽ bóng. */
	shadowBlur: number;
	shadowColor: string;
	shadowOffsetX: number;
	shadowOffsetY: number;
	effectPasses: EffectPass[][];
	canvas2dPasses: Canvas2dPass[];
	measuredText: MeasuredTextElement;
	/** Optional clip rect canvas-space (null = không clip). */
	clipRect: TextClipRect | null;
}

export class TextNode extends BaseNode<TextNodeParams, ResolvedTextNodeState> {}

export function renderTextToContext({
	node,
	ctx,
}: {
	node: TextNode;
	ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
}): void {
	const resolved = node.resolved;
	if (!resolved) {
		return;
	}

	const x = resolved.transform.position.x + node.params.canvasCenter.x;
	const y = resolved.transform.position.y + node.params.canvasCenter.y;
	const baseline = node.params.textBaseline ?? "middle";

	ctx.save();
	// Clip canvas-space TRƯỚC khi translate — vùng ctx.rect dùng coords gốc
	// canvas (origin top-left), không bị ảnh hưởng bởi transform tiếp theo.
	// Dùng cho marquee ticker: text scroll chỉ hiện trong cột bên phải sticker.
	if (resolved.clipRect) {
		const { left, top, right, bottom } = resolved.clipRect;
		const w = Math.max(0, right - left);
		const h = Math.max(0, bottom - top);
		if (w > 0 && h > 0) {
			ctx.beginPath();
			ctx.rect(left, top, w, h);
			ctx.clip();
		}
	}
	ctx.translate(x, y);
	ctx.scale(resolved.transform.scaleX, resolved.transform.scaleY);
	if (resolved.transform.rotate) {
		ctx.rotate((resolved.transform.rotate * Math.PI) / 180);
	}

	// Áp shadow trước khi vẽ stroke + fill (Canvas2D shadow áp cho cả 2).
	const hasShadow = resolved.shadowBlur > 0
		|| resolved.shadowOffsetX !== 0
		|| resolved.shadowOffsetY !== 0;
	if (hasShadow) {
		ctx.shadowBlur = resolved.shadowBlur;
		ctx.shadowColor = resolved.shadowColor;
		ctx.shadowOffsetX = resolved.shadowOffsetX;
		ctx.shadowOffsetY = resolved.shadowOffsetY;
	}

	// Stroke TRƯỚC fill — Canvas API tính lineWidth từ center, vẽ trước sẽ bị fill
	// đè nửa trong. Nhân *2 để outline thấy đủ độ dày user set (nửa ngoài giữ).
	if (resolved.strokeWidth > 0) {
		strokeMeasuredTextLayout({
			ctx,
			layout: resolved.measuredText,
			strokeColor: resolved.strokeColor,
			strokeWidth: resolved.strokeWidth * 2,
			textBaseline: baseline,
		});
	}

	drawMeasuredTextLayout({
		ctx,
		layout: resolved.measuredText,
		textColor: resolved.textColor,
		background: resolved.measuredText.resolvedBackground,
		backgroundColor: resolved.backgroundColor,
		textBaseline: baseline,
	});

	// Reset shadow sau khi vẽ để không rò sang element tiếp theo.
	if (hasShadow) {
		ctx.shadowBlur = 0;
		ctx.shadowColor = 'transparent';
		ctx.shadowOffsetX = 0;
		ctx.shadowOffsetY = 0;
	}

	ctx.restore();
}
