import type { Color, ColorStop } from "./parserTypes";
import {
	error,
	match,
	matchCall,
	matchListing,
	scan,
	tokens,
} from "./parserEngine";
import { matchDistance } from "./parserOrientationParse";

export const matchColorStop = (): ColorStop => {
	const color = matchColor() ?? error({ message: "Expected color definition" });
	const length = matchDistance();
	return { ...color, length };
};

const matchColor = (): Color | undefined =>
	matchHexColor() ||
	matchHSLAColor() ||
	matchHSLColor() ||
	matchRGBAColor() ||
	matchRGBColor() ||
	matchVarColor() ||
	matchLiteralColor();

const matchLiteralColor = (): Color | undefined =>
	match({ type: "literal", pattern: tokens.literalColor, captureIndex: 0 });

const matchHexColor = (): Color | undefined =>
	match({ type: "hex", pattern: tokens.hexColor, captureIndex: 1 });

const matchRGBColor = (): Color | undefined =>
	matchCall({
		pattern: tokens.rgbColor,
		callback: () => ({
			type: "rgb",
			value: matchListing({ matcher: matchNumber }),
		}),
	});

const matchRGBAColor = (): Color | undefined =>
	matchCall({
		pattern: tokens.rgbaColor,
		callback: () => ({
			type: "rgba",
			value: matchListing({ matcher: matchNumber }),
		}),
	});

const matchVarColor = (): Color | undefined =>
	matchCall({
		pattern: tokens.varColor,
		callback: () => ({
			type: "var",
			value: matchVariableName(),
		}),
	});

const matchHSLColor = (): Color | undefined =>
	matchCall({
		pattern: tokens.hslColor,
		callback: () => {
			const lookahead = scan({ regexp: tokens.percentageValue });
			if (lookahead) {
				error({
					message:
						"HSL hue value must be a number in degrees (0-360) or normalized (-360 to 360), not a percentage",
				});
			}

			const hue = matchNumber();
			scan({ regexp: tokens.comma });
			let captures = scan({ regexp: tokens.percentageValue });
			const sat = captures ? captures[1] : null;
			scan({ regexp: tokens.comma });
			captures = scan({ regexp: tokens.percentageValue });
			const light = captures ? captures[1] : null;
			const ensuredSat =
				sat ??
				error({
					message:
						"Expected percentage value for saturation and lightness in HSL",
				});
			const ensuredLight =
				light ??
				error({
					message:
						"Expected percentage value for saturation and lightness in HSL",
				});
			return {
				type: "hsl",
				value: [hue, ensuredSat, ensuredLight],
			};
		},
	});

const matchHSLAColor = (): Color | undefined =>
	matchCall({
		pattern: tokens.hslaColor,
		callback: () => {
			const hue = matchNumber();
			scan({ regexp: tokens.comma });
			let captures = scan({ regexp: tokens.percentageValue });
			const sat = captures ? captures[1] : null;
			scan({ regexp: tokens.comma });
			captures = scan({ regexp: tokens.percentageValue });
			const light = captures ? captures[1] : null;
			scan({ regexp: tokens.comma });
			const alpha = matchNumber();
			const ensuredSat =
				sat ??
				error({
					message:
						"Expected percentage value for saturation and lightness in HSLA",
				});
			const ensuredLight =
				light ??
				error({
					message:
						"Expected percentage value for saturation and lightness in HSLA",
				});
			return {
				type: "hsla",
				value: [hue, ensuredSat, ensuredLight, alpha],
			};
		},
	});

const matchVariableName = (): string => {
	const captures =
		scan({ regexp: tokens.variableName }) ??
		error({ message: "Expected CSS variable name" });
	return captures[1];
};

const matchNumber = (): string => {
	const captures =
		scan({ regexp: tokens.number }) ?? error({ message: "Expected number" });
	return captures[1];
};
