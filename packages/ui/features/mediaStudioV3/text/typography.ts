export const MIN_FONT_SIZE = 5;
export const MAX_FONT_SIZE = 300;
export const DEFAULT_TEXT_COLOR = "#000000";
export const DEFAULT_STUDIO_FONT_FAMILY = "Inter";

/**
 * higher value: smaller font size
 * lower value: larger font size
 */
export const FONT_SIZE_SCALE_REFERENCE = 90;

export function normalizeStudioFontFamily(fontFamily?: string | null): string {
	const raw = String(fontFamily || "").trim();
	if (!raw) return DEFAULT_STUDIO_FONT_FAMILY;
	return raw;
}
