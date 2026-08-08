import type { EffectDefinition } from "@v3/effects/types";

function num(params: Record<string, unknown>, key: string, fallback: number): number {
	const raw = params[key];
	return typeof raw === "number" ? raw : Number.parseFloat(String(raw ?? fallback));
}
function clamp255(v: number): number {
	return v < 0 ? 0 : v > 255 ? 255 : v;
}

export const scanlinesEffectDefinition: EffectDefinition = {
	type: "scanlines",
	name: "Scanlines",
	category: "glitch",
	keywords: ["scanline", "crt", "retro tv"],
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
			key: "spacing",
			label: "Spacing",
			type: "number",
			default: 2,
			min: 1,
			max: 8,
			step: 1,
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const amount = num(effectParams, "amount", 50);
			const spacing = Math.max(1, Math.round(num(effectParams, "spacing", 2)));
			if (amount <= 0) return [];
			return [
				{
					pixelOp: (img, { width: w, height: h }) => {
						const data = img.data;
						const factor = 1 - amount / 100;
						for (let y = 0; y < h; y++) {
							if (y % (spacing * 2) < spacing) {
								const rowStart = y * w * 4;
								const rowEnd = rowStart + w * 4;
								for (let i = rowStart; i < rowEnd; i += 4) {
									data[i] = data[i] * factor;
									data[i + 1] = data[i + 1] * factor;
									data[i + 2] = data[i + 2] * factor;
								}
							}
						}
					},
					hashKey: `scan:${amount}:${spacing}`,
				},
			];
		},
	},
};

export const glitchSliceEffectDefinition: EffectDefinition = {
	type: "glitchSlice",
	name: "Glitch Slice",
	category: "glitch",
	keywords: ["glitch", "slice", "tear", "datamosh"],
	params: [
		{
			key: "amount",
			label: "Amount",
			type: "number",
			default: 30,
			min: 0,
			max: 100,
			step: 1,
			unit: "percent",
		},
		{
			key: "seed",
			label: "Seed",
			type: "number",
			default: 1,
			min: 1,
			max: 999,
			step: 1,
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const amount = num(effectParams, "amount", 30);
			const seed = Math.round(num(effectParams, "seed", 1));
			if (amount <= 0) return [];
			return [
				{
					pixelOp: (img, { width: w, height: h }) => {
						const data = img.data;
						const src = new Uint8ClampedArray(data);
						let s = seed * 1000;
						const rand = () => {
							s = (s * 1664525 + 1013904223) >>> 0;
							return (s >>> 16) / 65536;
						};
						const sliceCount = Math.max(2, Math.round((amount / 100) * 18));
						const maxShift = Math.round((amount / 100) * (w / 5));
						for (let i = 0; i < sliceCount; i++) {
							const y0 = Math.floor(rand() * h);
							const sliceH = Math.floor(rand() * (h / sliceCount)) + 2;
							const shift =
								Math.floor((rand() - 0.5) * maxShift * 2);
							for (let y = y0; y < y0 + sliceH && y < h; y++) {
								for (let x = 0; x < w; x++) {
									const dst = (y * w + x) * 4;
									const srcX = (x + shift + w) % w;
									const sIdx = (y * w + srcX) * 4;
									data[dst] = src[sIdx];
									data[dst + 1] = src[sIdx + 1];
									data[dst + 2] = src[sIdx + 2];
								}
							}
						}
					},
					hashKey: `glitch:${amount}:${seed}`,
				},
			];
		},
	},
};

export const crtBarrelEffectDefinition: EffectDefinition = {
	type: "crtBarrel",
	name: "CRT Barrel",
	category: "glitch",
	keywords: ["crt", "barrel", "lens", "fisheye"],
	params: [
		{
			key: "amount",
			label: "Amount",
			type: "number",
			default: 20,
			min: 0,
			max: 100,
			step: 1,
			unit: "percent",
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const amount = num(effectParams, "amount", 20);
			if (amount <= 0) return [];
			const k = amount / 100;
			return [
				{
					pixelOp: (img, { width: w, height: h }) => {
						const src = new Uint8ClampedArray(img.data);
						const data = img.data;
						const cx = w / 2;
						const cy = h / 2;
						const maxR = Math.hypot(cx, cy);
						for (let y = 0; y < h; y++) {
							for (let x = 0; x < w; x++) {
								const dx = (x - cx) / cx;
								const dy = (y - cy) / cy;
								const r2 = dx * dx + dy * dy;
								const factor = 1 + k * r2;
								const srcX = Math.round(cx + dx * cx * factor);
								const srcY = Math.round(cy + dy * cy * factor);
								const dst = (y * w + x) * 4;
								if (srcX < 0 || srcX >= w || srcY < 0 || srcY >= h) {
									data[dst] = 0;
									data[dst + 1] = 0;
									data[dst + 2] = 0;
									data[dst + 3] = src[dst + 3];
								} else {
									const s = (srcY * w + srcX) * 4;
									data[dst] = src[s];
									data[dst + 1] = src[s + 1];
									data[dst + 2] = src[s + 2];
									data[dst + 3] = src[s + 3];
								}
							}
						}
						// Suppress unused warning if any
						void maxR;
					},
					hashKey: `crt:${amount}`,
				},
			];
		},
	},
};

export const vhsEffectDefinition: EffectDefinition = {
	type: "vhs",
	name: "VHS",
	category: "glitch",
	keywords: ["vhs", "tape", "retro"],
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
					filter: `saturate(${100 + 30 * mix}%) contrast(${100 - 8 * mix}%)`,
					hashKey: `vhs-filter:${amount}`,
				},
				{
					pixelOp: (img, { width: w, height: h }) => {
						const data = img.data;
						const src = new Uint8ClampedArray(data);
						const shift = Math.round(mix * 3);
						for (let y = 0; y < h; y++) {
							for (let x = 0; x < w; x++) {
								const i = (y * w + x) * 4;
								const xr = Math.max(0, x - shift);
								data[i] = src[(y * w + xr) * 4];
							}
						}
						// scanline blacks
						const factor = 1 - mix * 0.3;
						for (let y = 0; y < h; y += 3) {
							const rs = y * w * 4;
							for (let i = rs; i < rs + w * 4; i += 4) {
								data[i] = data[i] * factor;
								data[i + 1] = data[i + 1] * factor;
								data[i + 2] = data[i + 2] * factor;
							}
						}
					},
					hashKey: `vhs-pixel:${amount}`,
				},
			];
		},
	},
};

export const glitchEffectDefinitions: EffectDefinition[] = [
	scanlinesEffectDefinition,
	glitchSliceEffectDefinition,
	crtBarrelEffectDefinition,
	vhsEffectDefinition,
];
