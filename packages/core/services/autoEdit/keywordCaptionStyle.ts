/**
 * Style chữ keyword (trắng + viền đen + in nghiêng, dưới màn) — EDL / ffmpeg / V3.
 */
export const KEYWORD_CAPTION_TEXT_COLOR = '#FFFFFF';

export const KEYWORD_CAPTION_OUTLINE = { width: 4, color: '#000000' } as const;

/** Vị trí EDL — khớp drawtext `bottom` (trên thanh banner dưới). */
export const KEYWORD_CAPTION_POSITION = 'bottom';

/** drawtext y = h * fraction - text_h/2 khi position = bottom. */
export const KEYWORD_CAPTION_Y_FRACTION = 0.82;

export const KEYWORD_CAPTION_FONT_STYLE = 'italic' as const;

export function keywordCaptionFontSizePx(ratio: string): number {
    return ratio === '16:9' ? 80 : 108;
}
