import type { Canvas2dPass, EffectDefinition } from "@v3/effects/types";
import { selfieSegmenter } from "@v3/services/segmentation/selfieSegmenter";
import { compositeRemoveBg, type RemoveBgMode } from "./composite";

function num(params: Record<string, unknown>, key: string, fallback: number): number {
	const raw = params[key];
	return typeof raw === "number" ? raw : Number.parseFloat(String(raw ?? fallback));
}

function str(params: Record<string, unknown>, key: string, fallback: string): string {
	const raw = params[key];
	return typeof raw === "string" ? raw : fallback;
}

function clamp01(v: number): number {
	return v < 0 ? 0 : v > 1 ? 1 : v;
}

function parseHexRgb(input: string): { r: number; g: number; b: number } {
	let hex = input.trim().replace(/^#/, "");
	if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
	if (hex.length < 6) return { r: 0, g: 177, b: 64 };
	return {
		r: parseInt(hex.slice(0, 2), 16),
		g: parseInt(hex.slice(2, 4), 16),
		b: parseInt(hex.slice(4, 6), 16),
	};
}

/** Bản RGBA đã làm mờ qua canvas filter; null nếu môi trường không có canvas. */
function makeBlur(
	source: ImageData,
	width: number,
	height: number,
	blurPx: number,
): Uint8ClampedArray | null {
	if (typeof OffscreenCanvas === "undefined") return null;
	const src = new OffscreenCanvas(width, height);
	const sctx = src.getContext("2d");
	if (!sctx) return null;
	sctx.putImageData(source, 0, 0);
	const dst = new OffscreenCanvas(width, height);
	const dctx = dst.getContext("2d", { willReadFrequently: true });
	if (!dctx) return null;
	dctx.filter = `blur(${blurPx}px)`;
	dctx.drawImage(src, 0, 0);
	dctx.filter = "none";
	return dctx.getImageData(0, 0, width, height).data;
}

const MODE_OPTIONS: Array<{ value: RemoveBgMode; label: string }> = [
	{ value: "transparent", label: "Trong suốt" },
	{ value: "blur", label: "Làm mờ nền" },
	{ value: "color", label: "Màu nền" },
];

export const removeBgEffectDefinition: EffectDefinition = {
	type: "removeBg",
	name: "Tách phông nền",
	category: "ai",
	keywords: [
		"tách phông",
		"phông nền",
		"background",
		"remove bg",
		"segment",
		"selfie",
		"chân dung",
		"matting",
		"ai",
	],
	params: [
		{
			key: "mode",
			label: "Kiểu nền",
			type: "select",
			default: "transparent",
			options: MODE_OPTIONS,
		},
		{
			key: "threshold",
			label: "Ngưỡng tách",
			type: "number",
			default: 50,
			min: 0,
			max: 100,
			step: 1,
			unit: "percent",
		},
		{
			key: "softness",
			label: "Mềm viền",
			type: "number",
			default: 30,
			min: 0,
			max: 100,
			step: 1,
			unit: "percent",
		},
		{
			key: "invert",
			label: "Đảo vùng giữ",
			type: "boolean",
			default: false,
		},
		{
			key: "blurAmount",
			label: "Độ mờ nền",
			type: "number",
			default: 40,
			min: 0,
			max: 100,
			step: 1,
			unit: "percent",
			dependencies: [{ param: "mode", equals: "blur" }],
		},
		{
			key: "bgColor",
			label: "Màu nền",
			type: "color",
			default: "#00b140",
			dependencies: [{ param: "mode", equals: "color" }],
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams, width, height }): Canvas2dPass[] => {
			const mode = str(effectParams, "mode", "transparent") as RemoveBgMode;
			const threshold = num(effectParams, "threshold", 50);
			const softness = num(effectParams, "softness", 30);
			const invert = effectParams.invert === true;
			const blurAmount = num(effectParams, "blurAmount", 40);
			const bgColorStr = str(effectParams, "bgColor", "#00b140");

			const center = clamp01(threshold / 100);
			const softHalf = Math.max(0.002, softness / 100 / 2);
			const bgColor = parseHexRgb(bgColorStr);
			const blurPx = Math.round((blurAmount / 100) * Math.max(width, height) * 0.06);

			return [
				{
					pixelOp: (img, dims) => {
						selfieSegmenter.preload();
						if (!selfieSegmenter.isReady()) return;
						const fg = selfieSegmenter.segmentForeground(img);
						if (!fg) return;
						const blurData =
							mode === "blur" && blurPx > 0
								? makeBlur(img, dims.width, dims.height, blurPx)
								: null;
						compositeRemoveBg({
							data: img.data,
							fg,
							width: dims.width,
							height: dims.height,
							mode,
							center,
							softHalf,
							invert,
							bgColor,
							blurData,
						});
					},
					hashKey: `removebg:${mode}:${threshold}:${softness}:${invert}:${blurAmount}:${bgColorStr}`,
				},
			];
		},
	},
};
