/**
 * Pure helper functions — math, formatting, uid.
 * No side-effects, no imports from other edlToV3/* modules.
 */

import { ZERO_MEDIA_TIME } from '../../wasm/media-time';
// uid/secToTime/clamp/pxToV3FontSize/scalarChannel gom ở shared (trước copy-paste 2 nơi).
import { uid, secToTime, clamp, pxToV3FontSize, scalarChannel } from '../shared/edlHelpers';

export { ZERO_MEDIA_TIME, uid, secToTime, clamp, pxToV3FontSize, scalarChannel };

export function finiteNumber(value: unknown, fallback: number): number {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

// ── Canvas helpers ──────────────────────────────────────────────────────────────

export function canvasYFromFraction(fraction: number, canvasHeight: number): number {
    return (fraction - 0.5) * canvasHeight;
}

export function canvasXFromFraction(fraction: number, canvasWidth: number): number {
    return (fraction - 0.5) * canvasWidth;
}

/** Clip scout đã cắt sẵn — trim trong file con luôn từ 0 (tránh seek 300s+ trên file 15s → preview đen). */
export function isMaterializedHighlightPath(filePath: string): boolean {
    const p = filePath.replace(/\\/g, '/');
    return p.includes('/_highlight-clips/') || p.includes('_highlight-clips/');
}

// ── Caption position helpers ───────────────────────────────────────────────────

import { KEYWORD_CAPTION_Y_FRACTION } from '@creator-studio/core/services/autoEdit/keywordCaptionStyle';

export function captionPositionY(position: string | undefined, canvasHeight: number): number {
    const pos = (position || 'top').toLowerCase();
    if (pos === 'top') return canvasYFromFraction(0.08, canvasHeight);
    if (pos === 'center' || pos === 'middle') return 0;
    if (pos === 'bottom' || pos === 'bottom-center' || pos === 'upper-center' || pos === 'upper') {
        return canvasYFromFraction(KEYWORD_CAPTION_Y_FRACTION, canvasHeight);
    }
    return canvasYFromFraction(0.08, canvasHeight);
}

export function captionPositionX(position: string | undefined, canvasWidth: number): number {
    const pos = (position || '').toLowerCase();
    if (pos === 'bottom-left') return canvasXFromFraction(0.18, canvasWidth);
    if (pos === 'bottom-right') return canvasXFromFraction(0.82, canvasWidth);
    return 0;
}

export function captionTextAlign(position?: string): 'left' | 'center' | 'right' {
    const pos = (position || '').toLowerCase();
    if (pos === 'bottom-left') return 'left';
    if (pos === 'bottom-right') return 'right';
    return 'center';
}

export function captionFontSizeV3(raw: number | undefined, canvasHeight: number): number {
    const px = Number(raw);
    return pxToV3FontSize(Number.isFinite(px) && px > 0 ? px : 48, canvasHeight);
}

export function normalizeFontWeight(value?: string): 'normal' | 'bold' {
    const normalized = String(value || '').toLowerCase();
    return normalized === 'normal' || normalized === 'regular' ? 'normal' : 'bold';
}

export function normalizeFontStyle(value?: string): 'normal' | 'italic' {
    return String(value || '').toLowerCase() === 'italic' ? 'italic' : 'normal';
}
