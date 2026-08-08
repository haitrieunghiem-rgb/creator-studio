import type { Canvas2dPass, EffectDefinition } from "@v3/effects/types";

function num(params: Record<string, unknown>, key: string, fallback: number): number {
	const raw = params[key];
	return typeof raw === "number" ? raw : Number.parseFloat(String(raw ?? fallback));
}
function clamp255(v: number): number {
	return v < 0 ? 0 : v > 255 ? 255 : v;
}

type LutFn = (r: number, g: number, b: number) => [number, number, number];

const LUTS: Record<string, { label: string; fn: LutFn }> = {
	"cinematic-cool": {
		label: "Cinematic Cool",
		fn: (r, g, b) => [
			clamp255(r * 0.95 - 8),
			clamp255(g * 0.97),
			clamp255(b * 1.1 + 12),
		],
	},
	"cinematic-warm": {
		label: "Cinematic Warm",
		fn: (r, g, b) => [
			clamp255(r * 1.1 + 12),
			clamp255(g * 1.02 + 4),
			clamp255(b * 0.9 - 8),
		],
	},
	"teal-orange": {
		label: "Teal & Orange",
		fn: (r, g, b) => {
			const luma = 0.299 * r + 0.587 * g + 0.114 * b;
			const shadowMix = (255 - luma) / 255;
			const highlightMix = luma / 255;
			return [
				clamp255(r + highlightMix * 25 - shadowMix * 6),
				clamp255(g + highlightMix * 8),
				clamp255(b - highlightMix * 12 + shadowMix * 35),
			];
		},
	},
	bleach: {
		label: "Bleach Bypass",
		fn: (r, g, b) => {
			const luma = 0.299 * r + 0.587 * g + 0.114 * b;
			return [
				clamp255(r * 0.6 + luma * 0.6),
				clamp255(g * 0.6 + luma * 0.6),
				clamp255(b * 0.6 + luma * 0.6),
			];
		},
	},
	noir: {
		label: "Noir",
		fn: (r, g, b) => {
			const luma = 0.299 * r + 0.587 * g + 0.114 * b;
			const punch = (luma - 128) * 1.4 + 128;
			return [clamp255(punch), clamp255(punch), clamp255(punch)];
		},
	},
	fade: {
		label: "Fade",
		fn: (r, g, b) => [
			clamp255(r * 0.85 + 38),
			clamp255(g * 0.85 + 36),
			clamp255(b * 0.85 + 32),
		],
	},
	"vintage-kodak": {
		label: "Vintage Kodak",
		fn: (r, g, b) => [
			clamp255(r * 1.05 + 12),
			clamp255(g * 1.0 + 6),
			clamp255(b * 0.86 - 4),
		],
	},
	"vintage-fuji": {
		label: "Vintage Fuji",
		fn: (r, g, b) => [
			clamp255(r * 0.96 + 4),
			clamp255(g * 1.03 + 6),
			clamp255(b * 1.02 + 2),
		],
	},
	moody: {
		label: "Moody",
		fn: (r, g, b) => {
			const luma = 0.299 * r + 0.587 * g + 0.114 * b;
			return [
				clamp255(r * 0.92 + (luma < 96 ? -10 : 4)),
				clamp255(g * 0.95 + (luma < 96 ? -6 : 2)),
				clamp255(b * 1.05 + (luma < 96 ? 8 : -4)),
			];
		},
	},
	"summer-pop": {
		label: "Summer Pop",
		fn: (r, g, b) => [
			clamp255(r * 1.08 + 6),
			clamp255(g * 1.05 + 4),
			clamp255(b * 1.02),
		],
	},
};

const LUT_OPTIONS = Object.entries(LUTS).map(([value, { label }]) => ({
	value,
	label,
}));

function blend(
	src: number,
	tgt: number,
	mix: number,
): number {
	return src * (1 - mix) + tgt * mix;
}

export const lutEffectDefinition: EffectDefinition = {
	type: "lut",
	name: "Color Grade (LUT)",
	category: "lut",
	keywords: ["lut", "grade", "look", "preset"],
	params: [
		{
			key: "preset",
			label: "Preset",
			type: "select",
			default: "cinematic-cool",
			options: LUT_OPTIONS,
		},
		{
			key: "intensity",
			label: "Intensity",
			type: "number",
			default: 100,
			min: 0,
			max: 100,
			step: 1,
			unit: "percent",
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams }): Canvas2dPass[] => {
			const preset = String(effectParams.preset ?? "cinematic-cool");
			const intensity = num(effectParams, "intensity", 100);
			const lut = LUTS[preset];
			if (!lut || intensity <= 0) return [];
			const mix = intensity / 100;
			return [
				{
					pixelOp: (img) => {
						const data = img.data;
						for (let i = 0; i < data.length; i += 4) {
							const [r, g, b] = lut.fn(data[i], data[i + 1], data[i + 2]);
							data[i] = blend(data[i], r, mix);
							data[i + 1] = blend(data[i + 1], g, mix);
							data[i + 2] = blend(data[i + 2], b, mix);
						}
					},
					hashKey: `lut:${preset}:${intensity.toFixed(2)}`,
				},
			];
		},
	},
};

export const lutEffectDefinitions: EffectDefinition[] = [lutEffectDefinition];
