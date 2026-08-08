import type { EffectDefinition } from "@v3/effects/types";

function num(params: Record<string, unknown>, key: string, fallback: number): number {
	const value = params[key];
	return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function clamp255(value: number): number {
	return Math.min(255, Math.max(0, Math.round(value)));
}

function rgbToHsl(r8: number, g8: number, b8: number): [number, number, number] {
	const r = r8 / 255;
	const g = g8 / 255;
	const b = b8 / 255;
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const delta = max - min;
	const lightness = (max + min) / 2;
	if (delta === 0) return [0, 0, lightness];
	const saturation = delta / (1 - Math.abs(2 * lightness - 1));
	const hue = max === r
		? 60 * (((g - b) / delta) % 6)
		: max === g
			? 60 * ((b - r) / delta + 2)
			: 60 * ((r - g) / delta + 4);
	return [(hue + 360) % 360, saturation, lightness];
}

function hslToRgb(hue: number, saturation: number, lightness: number): [number, number, number] {
	const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
	const segment = ((hue % 360) + 360) % 360 / 60;
	const x = chroma * (1 - Math.abs(segment % 2 - 1));
	const values = segment < 1 ? [chroma, x, 0]
		: segment < 2 ? [x, chroma, 0]
			: segment < 3 ? [0, chroma, x]
				: segment < 4 ? [0, x, chroma]
					: segment < 5 ? [x, 0, chroma]
						: [chroma, 0, x];
	const match = lightness - chroma / 2;
	return values.map((value) => clamp255((value + match) * 255)) as [number, number, number];
}

export const levelsEffectDefinition: EffectDefinition = {
	type: "levels",
	name: "Levels",
	category: "color",
	keywords: ["levels", "black point", "white point", "gamma"],
	params: [
		{ key: "inputBlack", label: "Input black", type: "number", default: 0, min: 0, max: 254, step: 1 },
		{ key: "inputWhite", label: "Input white", type: "number", default: 255, min: 1, max: 255, step: 1 },
		{ key: "gamma", label: "Gamma", type: "number", default: 1, min: 0.1, max: 5, step: 0.01 },
		{ key: "outputBlack", label: "Output black", type: "number", default: 0, min: 0, max: 255, step: 1 },
		{ key: "outputWhite", label: "Output white", type: "number", default: 255, min: 0, max: 255, step: 1 },
	],
	canvas2d: { buildPasses: ({ effectParams }) => {
		const inputBlack = num(effectParams, "inputBlack", 0);
		const inputWhite = Math.max(inputBlack + 1, num(effectParams, "inputWhite", 255));
		const gamma = Math.max(0.1, num(effectParams, "gamma", 1));
		const outputBlack = num(effectParams, "outputBlack", 0);
		const outputWhite = num(effectParams, "outputWhite", 255);
		if (inputBlack === 0 && inputWhite === 255 && gamma === 1 && outputBlack === 0 && outputWhite === 255) return [];
		return [{
		pixelOp: (image) => {
			for (let index = 0; index < image.data.length; index += 4) {
				for (let channel = 0; channel < 3; channel++) {
					const normalized = Math.min(1, Math.max(0, (image.data[index + channel] - inputBlack) / (inputWhite - inputBlack)));
					image.data[index + channel] = clamp255(outputBlack + Math.pow(normalized, 1 / gamma) * (outputWhite - outputBlack));
				}
			}
		},
		hashKey: `levels:${JSON.stringify(effectParams)}`,
		}];
	} },
};

export const toneCurveEffectDefinition: EffectDefinition = {
	type: "toneCurve",
	name: "Tone Curve",
	category: "color",
	keywords: ["curve", "shadows", "midtones", "highlights"],
	params: [
		{ key: "shadows", label: "Shadows", type: "number", default: 0, min: -100, max: 100, step: 1 },
		{ key: "midtones", label: "Midtones", type: "number", default: 0, min: -100, max: 100, step: 1 },
		{ key: "highlights", label: "Highlights", type: "number", default: 0, min: -100, max: 100, step: 1 },
	],
	canvas2d: { buildPasses: ({ effectParams }) => {
		const shadows = num(effectParams, "shadows", 0) / 400;
		const midtones = num(effectParams, "midtones", 0) / 400;
		const highlights = num(effectParams, "highlights", 0) / 400;
		if (shadows === 0 && midtones === 0 && highlights === 0) return [];
		return [{
		pixelOp: (image) => {
			for (let index = 0; index < image.data.length; index += 4) {
				for (let channel = 0; channel < 3; channel++) {
					const x = image.data[index + channel] / 255;
					const delta = shadows * (1 - x) ** 2 + midtones * 4 * x * (1 - x) + highlights * x ** 2;
					image.data[index + channel] = clamp255((x + delta) * 255);
				}
			}
		},
		hashKey: `curve:${JSON.stringify(effectParams)}`,
		}];
	} },
};

export const advancedHslEffectDefinition: EffectDefinition = {
	type: "advancedHsl",
	name: "HSL",
	category: "color",
	keywords: ["hsl", "hue", "saturation", "lightness"],
	params: [
		{ key: "hue", label: "Hue", type: "number", default: 0, min: -180, max: 180, step: 1 },
		{ key: "saturation", label: "Saturation", type: "number", default: 0, min: -100, max: 100, step: 1 },
		{ key: "lightness", label: "Lightness", type: "number", default: 0, min: -100, max: 100, step: 1 },
	],
	canvas2d: { buildPasses: ({ effectParams }) => {
		const hueShift = num(effectParams, "hue", 0);
		const saturationShift = num(effectParams, "saturation", 0) / 100;
		const lightnessShift = num(effectParams, "lightness", 0) / 100;
		if (hueShift === 0 && saturationShift === 0 && lightnessShift === 0) return [];
		return [{
		pixelOp: (image) => {
			for (let index = 0; index < image.data.length; index += 4) {
				const [hue, saturation, lightness] = rgbToHsl(image.data[index], image.data[index + 1], image.data[index + 2]);
				const rgb = hslToRgb(hue + hueShift, Math.min(1, Math.max(0, saturation + saturationShift)), Math.min(1, Math.max(0, lightness + lightnessShift)));
				image.data[index] = rgb[0]; image.data[index + 1] = rgb[1]; image.data[index + 2] = rgb[2];
			}
		},
		hashKey: `hsl:${JSON.stringify(effectParams)}`,
		}];
	} },
};

const TARGET_HUES: Record<string, number> = { reds: 0, yellows: 60, greens: 120, cyans: 180, blues: 240, magentas: 300 };

export const selectiveColorEffectDefinition: EffectDefinition = {
	type: "selectiveColor",
	name: "Selective Color",
	category: "color",
	keywords: ["selective", "color range", "cmyk"],
	params: [
		{ key: "target", label: "Color range", type: "select", default: "reds", options: [...Object.keys(TARGET_HUES), "neutrals"].map((value) => ({ value, label: value })) },
		{ key: "cyan", label: "Cyan", type: "number", default: 0, min: -100, max: 100, step: 1 },
		{ key: "magenta", label: "Magenta", type: "number", default: 0, min: -100, max: 100, step: 1 },
		{ key: "yellow", label: "Yellow", type: "number", default: 0, min: -100, max: 100, step: 1 },
		{ key: "black", label: "Black", type: "number", default: 0, min: -100, max: 100, step: 1 },
	],
	canvas2d: { buildPasses: ({ effectParams }) => {
		const target = String(effectParams.target ?? "reds");
		const changes = ["cyan", "magenta", "yellow"].map((key) => num(effectParams, key, 0) / 100 * 64);
		const black = num(effectParams, "black", 0) / 100 * 64;
		if (changes.every((value) => value === 0) && black === 0) return [];
		return [{
		pixelOp: (image) => {
			for (let index = 0; index < image.data.length; index += 4) {
				const [hue, saturation, lightness] = rgbToHsl(image.data[index], image.data[index + 1], image.data[index + 2]);
				const center = TARGET_HUES[target];
				const distance = center === undefined ? 0 : Math.min(Math.abs(hue - center), 360 - Math.abs(hue - center));
				const weight = target === "neutrals" ? (1 - saturation) * (1 - Math.abs(lightness - 0.5)) : Math.max(0, 1 - distance / 60) * saturation;
				image.data[index] = clamp255(image.data[index] - (changes[0] + black) * weight);
				image.data[index + 1] = clamp255(image.data[index + 1] - (changes[1] + black) * weight);
				image.data[index + 2] = clamp255(image.data[index + 2] - (changes[2] + black) * weight);
			}
		},
		hashKey: `selective:${JSON.stringify(effectParams)}`,
		}];
	} },
};

export const advancedColorEffectDefinitions = [
	levelsEffectDefinition,
	toneCurveEffectDefinition,
	advancedHslEffectDefinition,
	selectiveColorEffectDefinition,
];
