/**
 * Segment split bindings — mark thủ công trong workspace Kịch bản để CHIA MÀN
 * (split-screen) hoặc bind clip theo ĐOẠN lời thoại. Bôi đen đoạn → chuột phải →
 * chọn layout + tên file mỗi ô. Align word-level sau TTS (resolveManualKeywordSpans)
 * ra [startSec,endSec] rồi dựng `SplitSegment` trên SceneEntry.
 *
 * Layout + file do người dùng tự đánh dấu (không máy đoán nghĩa). Engine chỉ
 * neo theo `anchorText` + đọc field mark — KHÔNG regex đoán nghĩa.
 */

/** Kiểu chia màn cho 1 đoạn. `full` = 1 clip phủ kín (bind-clip-theo-đoạn). */
export type SplitLayout =
    | 'full'
    | 'diagonal'
    | 'split2-v'
    | 'split2-h'
    | 'split3'
    | 'split4';

export const SPLIT_LAYOUTS: SplitLayout[] = [
    'full', 'diagonal', 'split2-v', 'split2-h', 'split3', 'split4',
];

/** Số ô (clip cùng lúc) cho mỗi layout. */
export function expectedSlotCount(layout: SplitLayout): number {
    switch (layout) {
        case 'full': return 1;
        case 'diagonal':
        case 'split2-v':
        case 'split2-h': return 2;
        case 'split3': return 3;
        case 'split4': return 4;
        default: return 1;
    }
}

function isSplitLayout(v: unknown): v is SplitLayout {
    return typeof v === 'string' && (SPLIT_LAYOUTS as string[]).includes(v);
}

/** 1 ô của layout — trỏ tới nguồn clip bằng tag tên/số file (vd "1_1").
 *  `inSec`/`outSec` = cắt [vào,ra] TRONG clip nguồn (giây). Bỏ trống → dùng nguyên clip. */
export interface SegmentSlot {
    sourceTag: string;
    inSec?: number;
    outSec?: number;
}

/** Mark người dùng gán: đoạn neo + layout + slot mỗi ô. */
export interface SegmentSplitMark {
    anchorText: string;
    layout: SplitLayout;
    slots: SegmentSlot[];
}

/** 1 clip trong split segment (đã resolve ra path tuyệt đối). */
export interface SplitSegmentClip {
    clipPath: string;
    clipStartSec?: number;
    clipEndSec?: number;
}

/** Đoạn [startSec,endSec] (TƯƠNG ĐỐI scene) hiện nhiều clip cùng lúc theo layout. */
export interface SplitSegment {
    startSec: number;
    endSec: number;
    layout: SplitLayout;
    clips: SplitSegmentClip[];
}

/** Giây hợp lệ ≥0 (clamp) hoặc undefined. */
function normalizeSec(v: unknown): number | undefined {
    if (v === null || v === undefined || v === '') return undefined;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return undefined;
    return n;
}

export function normalizeSegmentSlot(v: unknown): SegmentSlot | null {
    if (!v || typeof v !== 'object') return null;
    const row = v as Record<string, unknown>;
    const sourceTag = String(row.sourceTag || '').trim();
    if (!sourceTag) return null;
    const inSec = normalizeSec(row.inSec);
    const outSec = normalizeSec(row.outSec);
    const slot: SegmentSlot = { sourceTag };
    if (inSec !== undefined) slot.inSec = inSec;
    if (outSec !== undefined && (inSec === undefined || outSec > inSec)) slot.outSec = outSec;
    return slot;
}

/** @deprecated dùng normalizeSegmentSlot — giữ alias cho call-site cũ. */
const normalizeSlot = normalizeSegmentSlot;

export function normalizeSegmentSplitMark(v: unknown): SegmentSplitMark | null {
    if (!v || typeof v !== 'object') return null;
    const row = v as Record<string, unknown>;
    const anchorText = String(row.anchorText || '').trim();
    if (!anchorText) return null;
    const layout: SplitLayout = isSplitLayout(row.layout) ? row.layout : 'full';
    const slots = Array.isArray(row.slots)
        ? row.slots.map(normalizeSlot).filter((s): s is SegmentSlot => s !== null)
        : [];
    if (slots.length === 0) return null;
    return { anchorText, layout, slots };
}

export function normalizeSegmentSplitMarks(v: unknown): SegmentSplitMark[] {
    if (!Array.isArray(v)) return [];
    return v.map(normalizeSegmentSplitMark).filter((m): m is SegmentSplitMark => m !== null);
}

/** Mark theo từng section (mảng-của-mảng, index = sectionIndex). */
export function normalizeSectionSegmentSplitMarks(v: unknown): SegmentSplitMark[][] {
    if (!Array.isArray(v)) return [];
    return v.map(normalizeSegmentSplitMarks);
}
