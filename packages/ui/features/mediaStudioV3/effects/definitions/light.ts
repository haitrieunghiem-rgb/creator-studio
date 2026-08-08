import type { EffectDefinition } from "@v3/effects/types";

function num(params: Record<string, unknown>, key: string, fallback: number): number {
	const raw = params[key];
	return typeof raw === "number" ? raw : Number.parseFloat(String(raw ?? fallback));
}
function str(params: Record<string, unknown>, key: string, fallback: string): string {
	const raw = params[key];
	return typeof raw === "string" ? raw : fallback;
}

export const lightLeakEffectDefinition: EffectDefinition = {
	type: "lightLeak",
	name: "Light Leak",
	category: "light",
	keywords: ["light", "leak", "flare"],
	params: [
		{
			key: "color",
			label: "Color",
			type: "color",
			default: "#ffb347",
		},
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
			key: "position",
			label: "Position",
			type: "select",
			default: "top-right",
			options: [
				{ value: "top-right", label: "Top Right" },
				{ value: "top-left", label: "Top Left" },
				{ value: "bottom-right", label: "Bottom Right" },
				{ value: "bottom-left", label: "Bottom Left" },
				{ value: "center", label: "Center" },
			],
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams, width, height }) => {
			const color = str(effectParams, "color", "#ffb347");
			const amount = num(effectParams, "amount", 60);
			const position = str(effectParams, "position", "top-right");
			if (amount <= 0) return [];
			return [
				{
					overlay: {
						composite: "screen",
						alpha: amount / 100,
						paint: ({ ctx, width: w, height: h }) => {
							const corners: Record<string, [number, number]> = {
								"top-right": [w * 0.85, h * 0.15],
								"top-left": [w * 0.15, h * 0.15],
								"bottom-right": [w * 0.85, h * 0.85],
								"bottom-left": [w * 0.15, h * 0.85],
								center: [w / 2, h / 2],
							};
							const [cx, cy] = corners[position] ?? corners["top-right"];
							const radius = Math.max(w, h) * 0.7;
							const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
							gradient.addColorStop(0, color);
							gradient.addColorStop(0.4, color + "66");
							gradient.addColorStop(1, "transparent");
							ctx.fillStyle = gradient;
							ctx.fillRect(0, 0, w, h);
						},
					},
					hashKey: `leak:${color}:${amount}:${position}:${width}x${height}`,
				},
			];
		},
	},
};

export const lensFlareEffectDefinition: EffectDefinition = {
	type: "lensFlare",
	name: "Lens Flare",
	category: "light",
	keywords: ["flare", "anamorphic", "sun"],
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
			key: "x",
			label: "X",
			type: "number",
			default: 50,
			min: 0,
			max: 100,
			step: 1,
		},
		{
			key: "y",
			label: "Y",
			type: "number",
			default: 30,
			min: 0,
			max: 100,
			step: 1,
		},
	],
	canvas2d: {
		buildPasses: ({ effectParams, width, height }) => {
			const amount = num(effectParams, "amount", 50);
			const xPct = num(effectParams, "x", 50);
			const yPct = num(effectParams, "y", 30);
			if (amount <= 0) return [];
			return [
				{
					overlay: {
						composite: "screen",
						alpha: amount / 100,
						paint: ({ ctx, width: w, height: h }) => {
							const cx = (xPct / 100) * w;
							const cy = (yPct / 100) * h;
							const r = Math.min(w, h) * 0.5;
							const grd = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
							grd.addColorStop(0, "#fff5cc");
							grd.addColorStop(0.2, "#ffd96eaa");
							grd.addColorStop(0.6, "#ffd96e22");
							grd.addColorStop(1, "transparent");
							ctx.fillStyle = grd;
							ctx.fillRect(0, 0, w, h);
							// Horizontal streak
							const streakGrd = ctx.createLinearGradient(0, cy, w, cy);
							streakGrd.addColorStop(0, "transparent");
							streakGrd.addColorStop(0.5, "#ffd96e55");
							streakGrd.addColorStop(1, "transparent");
							ctx.fillStyle = streakGrd;
							ctx.fillRect(0, cy - 4, w, 8);
						},
					},
					hashKey: `flare:${amount}:${xPct}:${yPct}:${width}x${height}`,
				},
			];
		},
	},
};

export const lightEffectDefinitions: EffectDefinition[] = [
	lightLeakEffectDefinition,
	lensFlareEffectDefinition,
];
