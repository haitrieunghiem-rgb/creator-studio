import type { SubtitleStyleOverrides } from "./types";

export const ASS_DEFAULT_PLAY_RES_X = 384;
export const ASS_DEFAULT_PLAY_RES_Y = 288;
export const STYLE_SECTION_NAMES = new Set(["v4 styles", "v4+ styles"]);

export const ALIGNMENT_MAP: Record<
	number,
	{
		textAlign: NonNullable<SubtitleStyleOverrides["textAlign"]>;
		verticalAlign: NonNullable<
			NonNullable<SubtitleStyleOverrides["placement"]>["verticalAlign"]
		>;
	}
> = {
	1: { textAlign: "left", verticalAlign: "bottom" },
	2: { textAlign: "center", verticalAlign: "bottom" },
	3: { textAlign: "right", verticalAlign: "bottom" },
	4: { textAlign: "left", verticalAlign: "middle" },
	5: { textAlign: "center", verticalAlign: "middle" },
	6: { textAlign: "right", verticalAlign: "middle" },
	7: { textAlign: "left", verticalAlign: "top" },
	8: { textAlign: "center", verticalAlign: "top" },
	9: { textAlign: "right", verticalAlign: "top" },
};

export interface AssScriptInfo {
	playResX: number;
	playResY: number;
}

export interface AssStyleRecord {
	name: string;
	fontname?: string;
	fontsize?: string;
	primarycolour?: string;
	secondarycolour?: string;
	outlinecolour?: string;
	backcolour?: string;
	bold?: string;
	italic?: string;
	underline?: string;
	strikeout?: string;
	scalex?: string;
	scaley?: string;
	spacing?: string;
	angle?: string;
	borderstyle?: string;
	outline?: string;
	shadow?: string;
	alignment?: string;
	marginl?: string;
	marginr?: string;
	marginv?: string;
}
