import type { GradientAst } from "./parser";
import { parseGradient } from "./parser";

export type BackgroundLayer =
	| { type: "color"; value: string }
	| { type: "gradient"; value: GradientAst };

const gradientLayerPattern =
	/^(?:-(webkit|o|ms|moz)-)?(linear-gradient|repeating-linear-gradient|radial-gradient|repeating-radial-gradient)/i;

export const parseBackgroundLayers = ({
	css,
}: {
	css: string;
}): Array<BackgroundLayer> => {
	const segments = splitCssLayers({ css });
	const layers: Array<BackgroundLayer> = [];

	for (const segment of segments) {
		if (!segment) {
			continue;
		}

		if (gradientLayerPattern.test(segment)) {
			try {
				const parsed = parseGradient({ code: segment.trim() });
				for (const gradient of parsed) {
					layers.push({ type: "gradient", value: gradient });
				}
				continue;
			} catch {
				layers.push({ type: "color", value: segment });
				continue;
			}
		}

		layers.push({ type: "color", value: segment });
	}

	return layers;
};

export const splitCssLayers = ({ css }: { css: string }): Array<string> => {
	const layers: Array<string> = [];
	let current = "";
	let depth = 0;

	for (const char of css) {
		if (char === "(") {
			depth += 1;
		}
		if (char === ")") {
			depth = Math.max(0, depth - 1);
		}

		if (char === "," && depth === 0) {
			layers.push(current.trim());
			current = "";
			continue;
		}

		current += char;
	}

	if (current.trim()) {
		layers.push(current.trim());
	}

	return layers;
};
