export const INTRO_TEXT_OVERLAY_TAIL_SEC = 4;
export const SECTION_TITLE_LEAD_SEC = 2;
export const INTRO_DIM_MAX_OPACITY = 0.42;
export const INTRO_TEXT_FILL_COLOR = '#ef4444';
export const INTRO_TEXT_STROKE_COLOR = '#000000';
export const INTRO_TEXT_STROKE_WIDTH_PX = 4;
export const INTRO_TEXT_FONT_FAMILY = 'Inter';
export const INTRO_HEADLINE_FONT_SCALE = 0.075;
export const INTRO_HEADLINE_FONT_MIN_PX = 48;
export const INTRO_HEADLINE_FONT_MAX_PX = 88;

export function splitIntroOverlayLines(raw: string): string[] {
  return String(raw || '')
    .trim()
    .normalize('NFC')
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}
