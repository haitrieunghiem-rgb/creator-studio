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

export const vignetteEffectDefinition: EffectDefinition = {
	type: "vignette",
	name: "Vignette",
	category: "stylize",
	keywords: ["vignette", "edge darken", "frame"],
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
		{
			key: "size",
			label: "Size",
			type: "number",
			default: 60,
			min: 10,
			max: 100,
			step: 1,
			unit: "percent",
		},
		{
			key: "color",
			label: "Color",
			type: "color",
			default: "#000000",
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams, width, height }) => {
			const amount = num(effectParams, "amount", 60);
			const size = num(effectParams, "size", 60);
			const color = str(effectParams, "color", "#000000");
			if (amount <= 0) return [];
			return [
				{
					overlay: {
						composite: "source-over",
						alpha: amount / 100,
						paint: ({ ctx, width: w, height: h }) => {
							const cx = w / 2;
							const cy = h / 2;
							const outerRadius = Math.hypot(cx, cy);
							const innerRadius = outerRadius * (size / 100);
							const gradient = ctx.createRadialGradient(
								cx,
								cy,
								innerRadius,
								cx,
								cy,
								outerRadius,
							);
							gradient.addColorStop(0, "rgba(0,0,0,0)");
							gradient.addColorStop(1, color);
							ctx.fillStyle = gradient;
							ctx.fillRect(0, 0, w, h);
						},
					},
					hashKey: `vignette:${amount}:${size}:${color}:${width}x${height}`,
				},
			];
		},
	},
};

export const grainEffectDefinition: EffectDefinition = {
	type: "grain",
	name: "Film Grain",
	category: "vintage",
	keywords: ["grain", "noise", "film"],
	params: [
		{
			key: "amount",
			label: "Amount",
			type: "number",
			default: 25,
			min: 0,
			max: 100,
			step: 1,
			unit: "percent",
		},
		{
			key: "size",
			label: "Size",
			type: "number",
			default: 1,
			min: 1,
			max: 4,
			step: 1,
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const amount = num(effectParams, "amount", 25);
			const size = Math.max(1, Math.round(num(effectParams, "size", 1)));
			if (amount <= 0) return [];
			return [
				{
					pixelOp: (img, { width: w, height: h }) => {
						const intensity = (amount / 100) * 64;
						const data = img.data;
						let seed = 19937;
						const rand = () => {
							seed = (seed * 1664525 + 1013904223) >>> 0;
							return (seed >>> 16) / 65536 - 0.5;
						};
						if (size === 1) {
							for (let i = 0; i < data.length; i += 4) {
								const n = rand() * intensity;
								data[i] = clamp255(data[i] + n);
								data[i + 1] = clamp255(data[i + 1] + n);
								data[i + 2] = clamp255(data[i + 2] + n);
							}
						} else {
							for (let y = 0; y < h; y += size) {
								for (let x = 0; x < w; x += size) {
									const n = rand() * intensity;
									for (let dy = 0; dy < size && y + dy < h; dy++) {
										for (let dx = 0; dx < size && x + dx < w; dx++) {
											const idx = ((y + dy) * w + (x + dx)) * 4;
											data[idx] = clamp255(data[idx] + n);
											data[idx + 1] = clamp255(data[idx + 1] + n);
											data[idx + 2] = clamp255(data[idx + 2] + n);
										}
									}
								}
							}
						}
					},
					hashKey: `grain:${amount}:${size}`,
				},
			];
		},
	},
};

export const sharpenEffectDefinition: EffectDefinition = {
	type: "sharpen",
	name: "Sharpen",
	category: "stylize",
	keywords: ["sharpen", "unsharp"],
	params: [
		{
			key: "amount",
			label: "Amount",
			type: "number",
			default: 50,
			min: 0,
			max: 200,
			step: 1,
			unit: "percent",
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const amount = num(effectParams, "amount", 50);
			if (amount <= 0) return [];
			const k = amount / 100;
			return [
				{
					pixelOp: (img, { width: w, height: h }) => {
						const src = new Uint8ClampedArray(img.data);
						const data = img.data;
						const center = 1 + 4 * k;
						const side = -k;
						for (let y = 1; y < h - 1; y++) {
							for (let x = 1; x < w - 1; x++) {
								const i = (y * w + x) * 4;
								const iU = i - w * 4;
								const iD = i + w * 4;
								const iL = i - 4;
								const iR = i + 4;
								for (let c = 0; c < 3; c++) {
									const v =
										src[i + c] * center +
										(src[iU + c] + src[iD + c] + src[iL + c] + src[iR + c]) * side;
									data[i + c] = clamp255(v);
								}
							}
						}
					},
					hashKey: `sharpen:${amount}`,
				},
			];
		},
	},
};

export const pixelateEffectDefinition: EffectDefinition = {
	type: "pixelate",
	name: "Pixelate",
	category: "stylize",
	keywords: ["pixel", "mosaic", "block"],
	params: [
		{
			key: "size",
			label: "Block Size",
			type: "number",
			default: 12,
			min: 2,
			max: 100,
			step: 1,
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const size = Math.max(2, Math.round(num(effectParams, "size", 12)));
			return [
				{
					pixelOp: (img, { width: w, height: h }) => {
						const data = img.data;
						for (let y = 0; y < h; y += size) {
							for (let x = 0; x < w; x += size) {
								const baseIdx = (y * w + x) * 4;
								const r = data[baseIdx];
								const g = data[baseIdx + 1];
								const b = data[baseIdx + 2];
								const a = data[baseIdx + 3];
								for (let dy = 0; dy < size && y + dy < h; dy++) {
									for (let dx = 0; dx < size && x + dx < w; dx++) {
										const idx = ((y + dy) * w + (x + dx)) * 4;
										data[idx] = r;
										data[idx + 1] = g;
										data[idx + 2] = b;
										data[idx + 3] = a;
									}
								}
							}
						}
					},
					hashKey: `pixelate:${size}`,
				},
			];
		},
	},
};

export const posterizeEffectDefinition: EffectDefinition = {
	type: "posterize",
	name: "Posterize",
	category: "stylize",
	keywords: ["posterize", "quantize", "levels"],
	params: [
		{
			key: "levels",
			label: "Levels",
			type: "number",
			default: 6,
			min: 2,
			max: 16,
			step: 1,
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const levels = Math.max(2, Math.round(num(effectParams, "levels", 6)));
			return [
				{
					pixelOp: (img) => {
						const data = img.data;
						const step = 255 / (levels - 1);
						for (let i = 0; i < data.length; i += 4) {
							data[i] = Math.round(data[i] / step) * step;
							data[i + 1] = Math.round(data[i + 1] / step) * step;
							data[i + 2] = Math.round(data[i + 2] / step) * step;
						}
					},
					hashKey: `poster:${levels}`,
				},
			];
		},
	},
};

export const thresholdEffectDefinition: EffectDefinition = {
	type: "threshold",
	name: "Threshold",
	category: "stylize",
	keywords: ["threshold", "binary"],
	params: [
		{
			key: "level",
			label: "Level",
			type: "number",
			default: 128,
			min: 0,
			max: 255,
			step: 1,
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const level = num(effectParams, "level", 128);
			return [
				{
					pixelOp: (img) => {
						const data = img.data;
						for (let i = 0; i < data.length; i += 4) {
							const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
							const v = gray >= level ? 255 : 0;
							data[i] = v;
							data[i + 1] = v;
							data[i + 2] = v;
						}
					},
					hashKey: `thresh:${level}`,
				},
			];
		},
	},
};

export const glowEffectDefinition: EffectDefinition = {
	type: "glow",
	name: "Glow",
	category: "light",
	keywords: ["glow", "bloom"],
	params: [
		{
			key: "amount",
			label: "Amount",
			type: "number",
			default: 50,
			min: 0,
			max: 100,
			step: 1,
			unit: "percent",
		},
		{
			key: "radius",
			label: "Radius",
			type: "number",
			default: 12,
			min: 1,
			max: 80,
			step: 1,
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams, width, height }) => {
			const amount = num(effectParams, "amount", 50);
			const radius = Math.max(1, num(effectParams, "radius", 12));
			if (amount <= 0) return [];
			return [
				{
					overlay: {
						composite: "screen",
						alpha: amount / 100,
						paint: ({ ctx, width: w, height: h }) => {
							const snapshot = ctx.canvas as CanvasImageSource;
							const previousFilter = ctx.filter;
							ctx.filter = `blur(${radius}px) brightness(140%)`;
							ctx.drawImage(snapshot, 0, 0, w, h);
							ctx.filter = previousFilter;
						},
					},
					hashKey: `glow:${amount}:${radius}:${width}x${height}`,
				},
			];
		},
	},
};

export const rgbShiftEffectDefinition: EffectDefinition = {
	type: "rgbShift",
	name: "RGB Shift",
	category: "glitch",
	keywords: ["chromatic", "aberration", "rgb"],
	params: [
		{
			key: "offset",
			label: "Offset",
			type: "number",
			default: 4,
			min: 0,
			max: 40,
			step: 1,
		},
		{
			key: "angle",
			label: "Angle",
			type: "number",
			default: 0,
			min: 0,
			max: 360,
			step: 1,
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const offset = num(effectParams, "offset", 4);
			const angle = num(effectParams, "angle", 0);
			if (offset <= 0) return [];
			return [
				{
					pixelOp: (img, { width: w, height: h }) => {
						const data = img.data;
						const src = new Uint8ClampedArray(data);
						const rad = (angle * Math.PI) / 180;
						const dx = Math.round(Math.cos(rad) * offset);
						const dy = Math.round(Math.sin(rad) * offset);
						for (let y = 0; y < h; y++) {
							for (let x = 0; x < w; x++) {
								const i = (y * w + x) * 4;
								const xr = Math.min(w - 1, Math.max(0, x - dx));
								const yr = Math.min(h - 1, Math.max(0, y - dy));
								const xb = Math.min(w - 1, Math.max(0, x + dx));
								const yb = Math.min(h - 1, Math.max(0, y + dy));
								data[i] = src[(yr * w + xr) * 4];
								data[i + 2] = src[(yb * w + xb) * 4 + 2];
							}
						}
					},
					hashKey: `rgbShift:${offset}:${angle}`,
				},
			];
		},
	},
};

export const stylizeEffectDefinitions: EffectDefinition[] = [
	vignetteEffectDefinition,
	grainEffectDefinition,
	sharpenEffectDefinition,
	pixelateEffectDefinition,
	posterizeEffectDefinition,
	thresholdEffectDefinition,
	glowEffectDefinition,
	rgbShiftEffectDefinition,
];
