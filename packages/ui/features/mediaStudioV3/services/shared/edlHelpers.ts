/**
 * Helper PURE dùng CHUNG cho 2 converter `edlToV3/` và `shortEdlToV3/`.
 * Trước đây bị copy-paste 100% ở cả 2 nơi (uid/secToTime/clamp/pxToV3FontSize/
 * scalarChannel) → gom 1 chỗ để fix bug 1 lần (vd uid collision, secToTime rounding).
 * KHÔNG side-effect, KHÔNG import từ edlToV3/* hay shortEdlToV3/* (tránh vòng lặp).
 */
import { mediaTimeFromSeconds } from '../../wasm/media-time';
import type { MediaTime } from '../../wasm/media-time';
import { FONT_SIZE_SCALE_REFERENCE } from '../../text/typography';
import type { ScalarChannel } from '../../animation/types';

// ── ID counter ───────────────────────────────────────────────────────────────
let _idCounter = 0;
export function uid(prefix = 'el'): string {
    return `${prefix}_${Date.now()}_${++_idCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

// ── Time ───────────────────────────────────────────────────────────────────────
export function secToTime(sec: unknown): MediaTime {
    const n = Number(sec);
    const safe = Number.isFinite(n) ? Math.max(0, n) : 0;
    return mediaTimeFromSeconds({ seconds: safe });
}

// ── Math ─────────────────────────────────────────────────────────────────────
export function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

// ── Font ───────────────────────────────────────────────────────────────────────
export function pxToV3FontSize(px: number, canvasHeight: number): number {
    const safePx = Number.isFinite(px) && px > 0 ? px : 48;
    return safePx * (FONT_SIZE_SCALE_REFERENCE / Math.max(1, canvasHeight));
}

// ── Scalar channel (V3 animation) ───────────────────────────────────────────────
/**
 * Wrap mảng điểm keyframe thành ScalarChannel shape V3 resolver đọc được.
 * `isLeafChannelData` kiểm `Array.isArray(data.keys)` — mảng `{t,v}` trần bị coi là
 * composite → animation/duck/fade KHÔNG chạy. Phải bọc đúng shape `{ keys: [...] }`.
 */
export function scalarChannel(points: Array<{ tSec: number; value: number }>): ScalarChannel {
    return {
        keys: points
            .filter((p) => Number.isFinite(p.tSec) && Number.isFinite(p.value))
            .sort((a, b) => a.tSec - b.tSec)
            .map((p) => ({
                id: uid('kf'),
                time: secToTime(Math.max(0, p.tSec)),
                value: p.value,
                segmentToNext: 'linear' as const,
                tangentMode: 'flat' as const,
            })),
    };
}
