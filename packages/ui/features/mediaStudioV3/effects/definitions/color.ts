import type { EffectDefinition } from "@v3/effects/types";

function num(params: Record<string, unknown>, key: string, fallback: number): number {
	const raw = params[key];
	return typeof raw === "number" ? raw : Number.parseFloat(String(raw ?? fallback));
}

function str(params: Record<string, unknown>, key: string, fallback: string): string {
	const raw = params[key];
	return typeof raw === "string" ? raw : fallback;
}

/* -------------------------------------------------------------------------- */
/*  CSS-filter-backed effects                                                 */
/* -------------------------------------------------------------------------- */

export const brightnessEffectDefinition: EffectDefinition = {
	type: "brightness",
	name: "Brightness",
	category: "color",
	keywords: ["bright", "exposure", "light"],
	params: [
		{
			key: "amount",
			label: "Amount",
			type: "number",
			default: 100,
			min: 0,
			max: 300,
			step: 1,
			unit: "percent",
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const amount = num(effectParams, "amount", 100);
			if (Math.abs(amount - 100) < 0.5) return [];
			return [
				{
					filter: `brightness(${amount}%)`,
					hashKey: `bright:${amount.toFixed(2)}`,
				},
			];
		},
	},
};

export const contrastEffectDefinition: EffectDefinition = {
	type: "contrast",
	name: "Contrast",
	category: "color",
	keywords: ["contrast", "punch"],
	params: [
		{
			key: "amount",
			label: "Amount",
			type: "number",
			default: 100,
			min: 0,
			max: 300,
			step: 1,
			unit: "percent",
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const amount = num(effectParams, "amount", 100);
			if (Math.abs(amount - 100) < 0.5) return [];
			return [
				{
					filter: `contrast(${amount}%)`,
					hashKey: `contrast:${amount.toFixed(2)}`,
				},
			];
		},
	},
};

export const saturationEffectDefinition: EffectDefinition = {
	type: "saturation",
	name: "Saturation",
	category: "color",
	keywords: ["saturation", "vivid", "vibrance"],
	params: [
		{
			key: "amount",
			label: "Amount",
			type: "number",
			default: 100,
			min: 0,
			max: 300,
			step: 1,
			unit: "percent",
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const amount = num(effectParams, "amount", 100);
			if (Math.abs(amount - 100) < 0.5) return [];
			return [
				{
					filter: `saturate(${amount}%)`,
					hashKey: `sat:${amount.toFixed(2)}`,
				},
			];
		},
	},
};

export const hueRotateEffectDefinition: EffectDefinition = {
	type: "hueRotate",
	name: "Hue Rotate",
	category: "color",
	keywords: ["hue", "rotate", "color shift"],
	params: [
		{
			key: "angle",
			label: "Angle",
			type: "number",
			default: 0,
			min: -180,
			max: 180,
			step: 1,
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const angle = num(effectParams, "angle", 0);
			if (Math.abs(angle) < 0.5) return [];
			return [
				{
					filter: `hue-rotate(${angle}deg)`,
					hashKey: `hue:${angle.toFixed(2)}`,
				},
			];
		},
	},
};

export const grayscaleEffectDefinition: EffectDefinition = {
	type: "grayscale",
	name: "Grayscale",
	category: "color",
	keywords: ["bw", "black white", "monochrome"],
	params: [
		{
			key: "amount",
			label: "Amount",
			type: "number",
			default: 100,
			min: 0,
			max: 100,
			step: 1,
			unit: "percent",
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const amount = num(effectParams, "amount", 100);
			if (amount < 0.5) return [];
			return [
				{
					filter: `grayscale(${amount}%)`,
					hashKey: `gray:${amount.toFixed(2)}`,
				},
			];
		},
	},
};

export const sepiaEffectDefinition: EffectDefinition = {
	type: "sepia",
	name: "Sepia",
	category: "vintage",
	keywords: ["sepia", "vintage", "brown"],
	params: [
		{
			key: "amount",
			label: "Amount",
			type: "number",
			default: 100,
			min: 0,
			max: 100,
			step: 1,
			unit: "percent",
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const amount = num(effectParams, "amount", 100);
			if (amount < 0.5) return [];
			return [
				{
					filter: `sepia(${amount}%)`,
					hashKey: `sepia:${amount.toFixed(2)}`,
				},
			];
		},
	},
};

export const invertEffectDefinition: EffectDefinition = {
	type: "invert",
	name: "Invert",
	category: "color",
	keywords: ["invert", "negative"],
	params: [
		{
			key: "amount",
			label: "Amount",
			type: "number",
			default: 100,
			min: 0,
			max: 100,
			step: 1,
			unit: "percent",
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const amount = num(effectParams, "amount", 100);
			if (amount < 0.5) return [];
			return [
				{
					filter: `invert(${amount}%)`,
					hashKey: `invert:${amount.toFixed(2)}`,
				},
			];
		},
	},
};

export const exposureEffectDefinition: EffectDefinition = {
	type: "exposure",
	name: "Exposure",
	category: "color",
	keywords: ["exposure", "ev", "stops"],
	params: [
		{
			key: "stops",
			label: "Stops",
			type: "number",
			default: 0,
			min: -3,
			max: 3,
			step: 0.1,
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const stops = num(effectParams, "stops", 0);
			if (Math.abs(stops) < 0.01) return [];
			const factor = Math.pow(2, stops) * 100;
			return [
				{
					filter: `brightness(${factor}%)`,
					hashKey: `exp:${stops.toFixed(2)}`,
				},
			];
		},
	},
};

export const dropShadowEffectDefinition: EffectDefinition = {
	type: "dropShadow",
	name: "Drop Shadow",
	category: "stylize",
	keywords: ["shadow", "drop"],
	params: [
		{
			key: "offsetX",
			label: "Offset X",
			type: "number",
			default: 0,
			min: -200,
			max: 200,
			step: 1,
		},
		{
			key: "offsetY",
			label: "Offset Y",
			type: "number",
			default: 8,
			min: -200,
			max: 200,
			step: 1,
		},
		{
			key: "blur",
			label: "Blur",
			type: "number",
			default: 12,
			min: 0,
			max: 200,
			step: 1,
		},
		{
			key: "color",
			label: "Color",
			type: "color",
			default: "#00000080",
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const ox = num(effectParams, "offsetX", 0);
			const oy = num(effectParams, "offsetY", 8);
			const blur = Math.max(0, num(effectParams, "blur", 12));
			const color = str(effectParams, "color", "#00000080");
			return [
				{
					filter: `drop-shadow(${ox}px ${oy}px ${blur}px ${color})`,
					hashKey: `shadow:${ox}:${oy}:${blur}:${color}`,
				},
			];
		},
	},
};

/* -------------------------------------------------------------------------- */
/*  Pixel-op effects (tint, temperature, channel ops)                          */
/* -------------------------------------------------------------------------- */

function parseHexColor(input: string): {
	r: number;
	g: number;
	b: number;
	a: number;
} {
	const value = input.trim().replace(/^#/, "");
	let hex = value;
	if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
	if (hex.length === 6) hex += "ff";
	if (hex.length !== 8) return { r: 255, g: 255, b: 255, a: 255 };
	return {
		r: parseInt(hex.slice(0, 2), 16),
		g: parseInt(hex.slice(2, 4), 16),
		b: parseInt(hex.slice(4, 6), 16),
		a: parseInt(hex.slice(6, 8), 16),
	};
}

export const tintEffectDefinition: EffectDefinition = {
	type: "tint",
	name: "Tint",
	category: "color",
	keywords: ["tint", "color overlay", "wash"],
	params: [
		{
			key: "color",
			label: "Color",
			type: "color",
			default: "#ff6a00",
		},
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
	],
	canvas2d: {
		buildPasses: ({ effectParams, width, height }) => {
			const color = str(effectParams, "color", "#ff6a00");
			const amount = num(effectParams, "amount", 30);
			if (amount <= 0) return [];
			return [
				{
					overlay: {
						composite: "multiply",
						alpha: amount / 100,
						paint: ({ ctx, width: w, height: h }) => {
							ctx.fillStyle = color;
							ctx.fillRect(0, 0, w, h);
						},
					},
					hashKey: `tint:${color}:${amount}:${width}x${height}`,
				},
			];
		},
	},
};

export const temperatureEffectDefinition: EffectDefinition = {
	type: "temperature",
	name: "Temperature",
	category: "color",
	keywords: ["warm", "cool", "kelvin", "white balance"],
	params: [
		{
			key: "value",
			label: "Value",
			type: "number",
			default: 0,
			min: -100,
			max: 100,
			step: 1,
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }) => {
			const value = num(effectParams, "value", 0);
			if (Math.abs(value) < 0.5) return [];
			return [
				{
					pixelOp: (img) => {
						const t = value / 100;
						const rShift = t > 0 ? t * 40 : t * 20;
						const bShift = t > 0 ? -t * 30 : -t * 40;
						const d = img.data;
						for (let i = 0; i < d.length; i += 4) {
							d[i] = clamp255(d[i] + rShift);
							d[i + 2] = clamp255(d[i + 2] + bShift);
						}
					},
					hashKey: `temp:${value.toFixed(2)}`,
				},
			];
		},
	},
};

function clamp255(v: number): number {
	return v < 0 ? 0 : v > 255 ? 255 : v;
}

export const colorEffectDefinitions: EffectDefinition[] = [
	brightnessEffectDefinition,
	contrastEffectDefinition,
	saturationEffectDefinition,
	hueRotateEffectDefinition,
	grayscaleEffectDefinition,
	sepiaEffectDefinition,
	invertEffectDefinition,
	exposureEffectDefinition,
	dropShadowEffectDefinition,
	tintEffectDefinition,
	temperatureEffectDefinition,
];
