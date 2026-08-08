import type { EffectDefinition } from "@v3/effects/types";

function num(params: Record<string, unknown>, key: string, fallback: number): number {
	const raw = params[key];
	return typeof raw === "number" ? raw : Number.parseFloat(String(raw ?? fallback));
}
function clamp255(v: number): number {
	return v < 0 ? 0 : v > 255 ? 255 : v;
}

export const kaleidoscopeEffectDefinition: EffectDefinition = {
	type: "kaleidoscope",
	name: "Kaleidoscope",
	category: "distort",
	keywords: ["kaleido", "mirror", "symmetry"],
	params: [
		{
			key: "segments",
			label: "Segments",
			type: "number",
			default: 6,
			min: 2,
			max: 16,
			step: 1,
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const segments = Math.max(2, Math.round(num(effectParams, "segments", 6)));
			return [
				{
					pixelOp: (img, { width: w, height: h }) => {
						const src = new Uint8ClampedArray(img.data);
						const data = img.data;
						const cx = w / 2;
						const cy = h / 2;
						const seg = (Math.PI * 2) / segments;
						for (let y = 0; y < h; y++) {
							for (let x = 0; x < w; x++) {
								const dx = x - cx;
								const dy = y - cy;
								const r = Math.hypot(dx, dy);
								let theta = Math.atan2(dy, dx);
								theta = theta - seg * Math.floor(theta / seg);
								if (theta > seg / 2) theta = seg - theta;
								const sx = Math.round(cx + Math.cos(theta) * r);
								const sy = Math.round(cy + Math.sin(theta) * r);
								const dst = (y * w + x) * 4;
								if (sx < 0 || sx >= w || sy < 0 || sy >= h) {
									data[dst + 3] = 0;
								} else {
									const s = (sy * w + sx) * 4;
									data[dst] = src[s];
									data[dst + 1] = src[s + 1];
									data[dst + 2] = src[s + 2];
									data[dst + 3] = src[s + 3];
								}
							}
						}
					},
					hashKey: `kaleido:${segments}`,
				},
			];
		},
	},
};

export const mirrorEffectDefinition: EffectDefinition = {
	type: "mirror",
	name: "Mirror",
	category: "distort",
	keywords: ["mirror", "flip", "symmetry"],
	params: [
		{
			key: "axis",
			label: "Axis",
			type: "select",
			default: "horizontal",
			options: [
				{ value: "horizontal", label: "Horizontal" },
				{ value: "vertical", label: "Vertical" },
				{ value: "quad", label: "Quad" },
			],
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const axis = String(effectParams.axis ?? "horizontal");
			return [
				{
					pixelOp: (img, { width: w, height: h }) => {
						const src = new Uint8ClampedArray(img.data);
						const data = img.data;
						if (axis === "horizontal") {
							const half = Math.floor(w / 2);
							for (let y = 0; y < h; y++) {
								for (let x = 0; x < half; x++) {
									const a = (y * w + x) * 4;
									const b = (y * w + (w - 1 - x)) * 4;
									for (let c = 0; c < 4; c++) data[b + c] = src[a + c];
								}
							}
						} else if (axis === "vertical") {
							const half = Math.floor(h / 2);
							for (let y = 0; y < half; y++) {
								for (let x = 0; x < w; x++) {
									const a = (y * w + x) * 4;
									const b = ((h - 1 - y) * w + x) * 4;
									for (let c = 0; c < 4; c++) data[b + c] = src[a + c];
								}
							}
						} else {
							const halfW = Math.floor(w / 2);
							const halfH = Math.floor(h / 2);
							for (let y = 0; y < halfH; y++) {
								for (let x = 0; x < halfW; x++) {
									const a = (y * w + x) * 4;
									const flips = [
										(y * w + (w - 1 - x)) * 4,
										((h - 1 - y) * w + x) * 4,
										((h - 1 - y) * w + (w - 1 - x)) * 4,
									];
									for (const f of flips) {
										for (let c = 0; c < 4; c++) data[f + c] = src[a + c];
									}
								}
							}
						}
					},
					hashKey: `mirror:${axis}`,
				},
			];
		},
	},
};

export const swirlEffectDefinition: EffectDefinition = {
	type: "swirl",
	name: "Swirl",
	category: "distort",
	keywords: ["swirl", "twist", "spiral"],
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
		{
			key: "radius",
			label: "Radius",
			type: "number",
			default: 80,
			min: 10,
			max: 100,
			step: 1,
			unit: "percent",
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const amount = num(effectParams, "amount", 50);
			const radiusPct = num(effectParams, "radius", 80);
			if (amount === 0) return [];
			return [
				{
					pixelOp: (img, { width: w, height: h }) => {
						const src = new Uint8ClampedArray(img.data);
						const data = img.data;
						const cx = w / 2;
						const cy = h / 2;
						const maxR = (Math.min(w, h) / 2) * (radiusPct / 100);
						const k = (amount / 100) * 2;
						for (let y = 0; y < h; y++) {
							for (let x = 0; x < w; x++) {
								const dx = x - cx;
								const dy = y - cy;
								const r = Math.hypot(dx, dy);
								let theta = Math.atan2(dy, dx);
								const falloff = Math.max(0, 1 - r / maxR);
								theta += k * falloff;
								const sx = Math.round(cx + Math.cos(theta) * r);
								const sy = Math.round(cy + Math.sin(theta) * r);
								const dst = (y * w + x) * 4;
								if (sx < 0 || sx >= w || sy < 0 || sy >= h) {
									data[dst + 3] = 0;
								} else {
									const s = (sy * w + sx) * 4;
									data[dst] = src[s];
									data[dst + 1] = src[s + 1];
									data[dst + 2] = src[s + 2];
									data[dst + 3] = src[s + 3];
								}
							}
						}
					},
					hashKey: `swirl:${amount}:${radiusPct}`,
				},
			];
		},
	},
};

export const distortEffectDefinitions: EffectDefinition[] = [
	kaleidoscopeEffectDefinition,
	mirrorEffectDefinition,
	swirlEffectDefinition,
];
