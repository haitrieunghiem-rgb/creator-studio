import type { EffectDefinition } from "@v3/effects/types";

function num(params: Record<string, unknown>, key: string, fallback: number): number {
	const raw = params[key];
	return typeof raw === "number" ? raw : Number.parseFloat(String(raw ?? fallback));
}
function str(params: Record<string, unknown>, key: string, fallback: string): string {
	const raw = params[key];
	return typeof raw === "string" ? raw : fallback;
}
function clamp255(v: number): number {
	return v < 0 ? 0 : v > 255 ? 255 : v;
}

function parseHex(input: string): [number, number, number] {
	const value = input.trim().replace(/^#/, "");
	let hex = value;
	if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
	if (hex.length === 8) hex = hex.slice(0, 6);
	if (hex.length !== 6) return [255, 255, 255];
	return [
		parseInt(hex.slice(0, 2), 16),
		parseInt(hex.slice(2, 4), 16),
		parseInt(hex.slice(4, 6), 16),
	];
}

export const duotoneEffectDefinition: EffectDefinition = {
	type: "duotone",
	name: "Duotone",
	category: "stylize",
	keywords: ["duo", "two tone", "color map"],
	params: [
		{
			key: "shadow",
			label: "Shadow",
			type: "color",
			default: "#1c2c54",
		},
		{
			key: "highlight",
			label: "Highlight",
			type: "color",
			default: "#ffd166",
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const shadow = str(effectParams, "shadow", "#1c2c54");
			const highlight = str(effectParams, "highlight", "#ffd166");
			const [sr, sg, sb] = parseHex(shadow);
			const [hr, hg, hb] = parseHex(highlight);
			return [
				{
					pixelOp: (img) => {
						const d = img.data;
						for (let i = 0; i < d.length; i += 4) {
							const luma = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
							d[i] = clamp255(sr + (hr - sr) * luma);
							d[i + 1] = clamp255(sg + (hg - sg) * luma);
							d[i + 2] = clamp255(sb + (hb - sb) * luma);
						}
					},
					hashKey: `duo:${shadow}:${highlight}`,
				},
			];
		},
	},
};

export const sketchEffectDefinition: EffectDefinition = {
	type: "sketch",
	name: "Sketch",
	category: "stylize",
	keywords: ["sketch", "pencil", "outline"],
	params: [
		{
			key: "amount",
			label: "Amount",
			type: "number",
			default: 60,
			min: 0,
			max: 100,
			step: 1,
			unit: "percent",
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const amount = num(effectParams, "amount", 60);
			if (amount <= 0) return [];
			const mix = amount / 100;
			return [
				{
					pixelOp: (img, { width: w, height: h }) => {
						const src = new Uint8ClampedArray(img.data);
						const data = img.data;
						for (let y = 1; y < h - 1; y++) {
							for (let x = 1; x < w - 1; x++) {
								const i = (y * w + x) * 4;
								const center = 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
								let edge = 0;
								for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
									const k = ((y + dy) * w + (x + dx)) * 4;
									const v = 0.299 * src[k] + 0.587 * src[k + 1] + 0.114 * src[k + 2];
									edge += Math.abs(center - v);
								}
								const e = 255 - Math.min(255, edge * 1.5);
								data[i] = data[i] * (1 - mix) + e * mix;
								data[i + 1] = data[i + 1] * (1 - mix) + e * mix;
								data[i + 2] = data[i + 2] * (1 - mix) + e * mix;
							}
						}
					},
					hashKey: `sketch:${amount}`,
				},
			];
		},
	},
};

export const halftoneEffectDefinition: EffectDefinition = {
	type: "halftone",
	name: "Halftone",
	category: "stylize",
	keywords: ["halftone", "dots", "comic"],
	params: [
		{
			key: "dotSize",
			label: "Dot Size",
			type: "number",
			default: 6,
			min: 2,
			max: 30,
			step: 1,
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const dotSize = Math.max(2, Math.round(num(effectParams, "dotSize", 6)));
			return [
				{
					pixelOp: (img, { width: w, height: h }) => {
						const src = new Uint8ClampedArray(img.data);
						const data = img.data;
						data.fill(255);
						for (let y = 0; y < h; y += dotSize) {
							for (let x = 0; x < w; x += dotSize) {
								let rSum = 0;
								let gSum = 0;
								let bSum = 0;
								let count = 0;
								for (let dy = 0; dy < dotSize && y + dy < h; dy++) {
									for (let dx = 0; dx < dotSize && x + dx < w; dx++) {
										const idx = ((y + dy) * w + (x + dx)) * 4;
										rSum += src[idx];
										gSum += src[idx + 1];
										bSum += src[idx + 2];
										count += 1;
									}
								}
								const rAvg = rSum / count;
								const gAvg = gSum / count;
								const bAvg = bSum / count;
								const luma = 0.299 * rAvg + 0.587 * gAvg + 0.114 * bAvg;
								const radius = (1 - luma / 255) * (dotSize / 2);
								const cx = x + dotSize / 2;
								const cy = y + dotSize / 2;
								for (let dy = 0; dy < dotSize && y + dy < h; dy++) {
									for (let dx = 0; dx < dotSize && x + dx < w; dx++) {
										const px = x + dx;
										const py = y + dy;
										const r = Math.hypot(px - cx, py - cy);
										if (r <= radius) {
											const idx = (py * w + px) * 4;
											data[idx] = rAvg;
											data[idx + 1] = gAvg;
											data[idx + 2] = bAvg;
										}
									}
								}
							}
						}
					},
					hashKey: `halftone:${dotSize}`,
				},
			];
		},
	},
};

export const oilPaintEffectDefinition: EffectDefinition = {
	type: "oilPaint",
	name: "Oil Paint",
	category: "stylize",
	keywords: ["oil", "paint", "painterly"],
	params: [
		{
			key: "radius",
			label: "Radius",
			type: "number",
			default: 3,
			min: 1,
			max: 8,
			step: 1,
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const radius = Math.max(1, Math.round(num(effectParams, "radius", 3)));
			const bins = 16;
			return [
				{
					pixelOp: (img, { width: w, height: h }) => {
						const src = new Uint8ClampedArray(img.data);
						const data = img.data;
						for (let y = 0; y < h; y++) {
							for (let x = 0; x < w; x++) {
								const counts = new Uint16Array(bins);
								const rSum = new Uint32Array(bins);
								const gSum = new Uint32Array(bins);
								const bSum = new Uint32Array(bins);
								for (let dy = -radius; dy <= radius; dy++) {
									const yy = y + dy;
									if (yy < 0 || yy >= h) continue;
									for (let dx = -radius; dx <= radius; dx++) {
										const xx = x + dx;
										if (xx < 0 || xx >= w) continue;
										const idx = (yy * w + xx) * 4;
										const r = src[idx];
										const g = src[idx + 1];
										const b = src[idx + 2];
										const luma = 0.299 * r + 0.587 * g + 0.114 * b;
										const bin = Math.min(bins - 1, Math.floor(luma / (256 / bins)));
										counts[bin] += 1;
										rSum[bin] += r;
										gSum[bin] += g;
										bSum[bin] += b;
									}
								}
								let bestBin = 0;
								let bestCount = counts[0];
								for (let i = 1; i < bins; i++) {
									if (counts[i] > bestCount) {
										bestCount = counts[i];
										bestBin = i;
									}
								}
								const dst = (y * w + x) * 4;
								data[dst] = rSum[bestBin] / bestCount;
								data[dst + 1] = gSum[bestBin] / bestCount;
								data[dst + 2] = bSum[bestBin] / bestCount;
							}
						}
					},
					hashKey: `oil:${radius}`,
				},
			];
		},
	},
};

export const artisticEffectDefinitions: EffectDefinition[] = [
	duotoneEffectDefinition,
	sketchEffectDefinition,
	halftoneEffectDefinition,
	oilPaintEffectDefinition,
];
