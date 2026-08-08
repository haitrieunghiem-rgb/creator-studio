import type { SubtitleStyleOverrides } from "./types";
import {
	ALIGNMENT_MAP,
	type AssScriptInfo,
	type AssStyleRecord,
} from "./assConstants";

export function parseAssBoolean({
	input,
}: {
	input: string | undefined;
}): boolean | null {
	if (input === undefined) {
		return null;
	}

	const trimmed = input.trim();
	if (!trimmed) {
		return null;
	}

	const parsed = Number.parseInt(trimmed, 10);
	if (!Number.isFinite(parsed)) {
		return null;
	}

	return parsed !== 0;
}

export function parseAssColor({
	input,
}: {
	input: string | undefined;
}): { cssColor: string; alpha: number } | null {
	if (!input) {
		return null;
	}

	const normalized = input.trim().replace(/^&?H/i, "").padStart(8, "0");
	if (!/^[0-9a-fA-F]{8}$/.test(normalized)) {
		return null;
	}

	const alphaHex = normalized.slice(0, 2);
	const blueHex = normalized.slice(2, 4);
	const greenHex = normalized.slice(4, 6);
	const redHex = normalized.slice(6, 8);

	const red = Number.parseInt(redHex, 16);
	const green = Number.parseInt(greenHex, 16);
	const blue = Number.parseInt(blueHex, 16);
	const alpha = 1 - Number.parseInt(alphaHex, 16) / 255;

	if (alpha >= 1) {
		return {
			cssColor: `#${redHex}${greenHex}${blueHex}`.toLowerCase(),
			alpha,
		};
	}

	return {
		cssColor: `rgba(${red}, ${green}, ${blue}, ${Math.round(alpha * 1000) / 1000})`,
		alpha,
	};
}

export function mapAssStyleToSubtitleStyle({
	style,
	scriptInfo,
}: {
	style: AssStyleRecord;
	scriptInfo: AssScriptInfo;
}): {
	style: SubtitleStyleOverrides;
	hasUnsupportedFeatures: boolean;
} {
	const fontSize = parseFloat(style.fontsize ?? "");
	const primaryColor = parseAssColor({ input: style.primarycolour });
	const backColor = parseAssColor({ input: style.backcolour });
	const bold = parseAssBoolean({ input: style.bold });
	const italic = parseAssBoolean({ input: style.italic });
	const underline = parseAssBoolean({ input: style.underline });
	const strikeOut = parseAssBoolean({ input: style.strikeout });
	const borderStyle = parseFloat(style.borderstyle ?? "");
	const spacing = parseFloat(style.spacing ?? "");
	const alignment = parseFloat(style.alignment ?? "");
	const marginLeft = parseFloat(style.marginl ?? "");
	const marginRight = parseFloat(style.marginr ?? "");
	const marginVertical = parseFloat(style.marginv ?? "");
	// Store as a ratio of playResY so the builder can convert to app units
	// without the parser needing to know the app's coordinate system.
	const fontSizeRatioOfPlayHeight = Number.isFinite(fontSize)
		? Math.round((fontSize / scriptInfo.playResY) * 1000) / 1000
		: null;

	const mappedAlignment =
		ALIGNMENT_MAP[Math.round(alignment)] ?? ALIGNMENT_MAP[2];
	const placement =
		Number.isFinite(marginLeft) ||
		Number.isFinite(marginRight) ||
		Number.isFinite(marginVertical) ||
		mappedAlignment.verticalAlign !== "bottom"
			? {
					verticalAlign: mappedAlignment.verticalAlign,
					marginLeftRatio: Number.isFinite(marginLeft)
						? marginLeft / scriptInfo.playResX
						: undefined,
					marginRightRatio: Number.isFinite(marginRight)
						? marginRight / scriptInfo.playResX
						: undefined,
					marginVerticalRatio: Number.isFinite(marginVertical)
						? marginVertical / scriptInfo.playResY
						: undefined,
				}
			: undefined;

	const styleOverrides: SubtitleStyleOverrides = {
		...(style.fontname ? { fontFamily: style.fontname.trim() } : {}),
		...(fontSizeRatioOfPlayHeight !== null && fontSizeRatioOfPlayHeight > 0
			? { fontSizeRatioOfPlayHeight }
			: {}),
		...(primaryColor?.cssColor ? { color: primaryColor.cssColor } : {}),
		...(bold !== null ? { fontWeight: bold ? "bold" : "normal" } : {}),
		...(italic !== null ? { fontStyle: italic ? "italic" : "normal" } : {}),
		...(underline || strikeOut
			? {
					textDecoration: underline
						? "underline"
						: strikeOut
							? "line-through"
							: "none",
				}
			: {}),
		...(Number.isFinite(spacing) ? { letterSpacing: spacing } : {}),
		textAlign: mappedAlignment.textAlign,
		...(placement ? { placement } : {}),
		...(backColor?.cssColor && Math.round(borderStyle) === 3
			? {
					background: {
						enabled: backColor.alpha > 0,
						color: backColor.alpha > 0 ? backColor.cssColor : "transparent",
					},
				}
			: {}),
	};

	const hasUnsupportedFeatures =
		Math.round(borderStyle) !== 1 && Math.round(borderStyle) !== 3
			? true
			: (parseFloat(style.outline ?? "") || 0) > 0 ||
				(parseFloat(style.shadow ?? "") || 0) > 0 ||
				(parseFloat(style.angle ?? "") || 0) !== 0 ||
				(Number.isFinite(parseFloat(style.scalex ?? "")) &&
					parseFloat(style.scalex ?? "") !== 100) ||
				(Number.isFinite(parseFloat(style.scaley ?? "")) &&
					parseFloat(style.scaley ?? "") !== 100) ||
				Boolean(underline && strikeOut);

	return {
		style: styleOverrides,
		hasUnsupportedFeatures,
	};
}
