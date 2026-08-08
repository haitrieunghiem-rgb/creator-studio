/**
 * Exported types and interfaces for the EDL → V3 pipeline.
 * Base layer — chỉ import HẰNG SỐ chung từ @creator-studio/core (không import nội bộ edlToV3).
 */

import { SECTION_TITLE_LEAD_SEC } from './overlayStyle';

// ── Exported types ─────────────────────────────────────────────────────────────

export interface EdlMediaEntry {
    mediaId: string;
    /** Absolute file path trên disk. */
    filePath: string;
    /** 'video' | 'audio' | 'image' (image cho logo dải đáy) */
    kind: 'video' | 'audio' | 'image';
    /** Tên hiển thị. */
    name: string;
}

export interface EdlToV3Result {
    project: import('../../project/types').TProject;
    /** Tất cả media cần register vào V3 media store. */
    mediaEntries: EdlMediaEntry[];
}

export type ScoutCatalogLike = {
    index: number;
    segmentPath: string;
    durationSec?: number;
    label?: string;
    character?: string;
    clipId?: string;
};

export interface EdlToV3Options {
    voiceTiming?: Array<{ sectionIndex: number; role: string; audioPath: string; startSec: number; endSec: number }>;
    /** Toàn bộ clip scout đã cắt — hiện trong thư viện Studio, không chỉ clip composer chọn. */
    scoutCatalog?: ScoutCatalogLike[];
}

// ── Section title card constants ───────────────────────────────────────────────

// Đoạn đầu mỗi phần giữa chỉ chiếu ảnh + tiêu đề, không voice.
export const SECTION_TITLE_CARD_DURATION_SEC = SECTION_TITLE_LEAD_SEC;
export const SECTION_TITLE_CARD_FADE_IN_SEC = 0.4;
export const SECTION_TITLE_CARD_FADE_OUT_SEC = 0.4;
// Lower-third hai thanh chữ nhật:
//   thanh ĐEN (chứa chữ) NẰM TRÊN + thanh ĐỎ CÙNG chiều cao, rộng hơn, ĐÈ phía
//   SAU (z dưới) → đỏ ló 2 bên như viền. KHÔNG tách rời.
/** Chiều cao 2 thanh (đen = đỏ) — cao cho chữ to. */
export const SECTION_TITLE_BAR_HEIGHT_FRACTION = 0.14;
/** Thanh đen (trên) gần tràn khung. */
export const SECTION_TITLE_BLACK_WIDTH_FRACTION = 0.97;
/** Thanh đỏ (sau) — TRÀN khung hình (>1 để bleed sát mép, ló viền đỏ mảnh 2 bên). */
export const SECTION_TITLE_RED_WIDTH_FRACTION = 1.06;
/** Cách đáy canvas. */
export const SECTION_TITLE_BOTTOM_MARGIN_FRACTION = 0.08;
/** Cỡ chữ tiêu đề so với chiều cao thanh (to). */
export const SECTION_TITLE_FONT_HEIGHT_RATIO = 0.62;
/** Màu thanh đỏ (đồng tông intro). */
export const SECTION_TITLE_RED_COLOR = '#ef4444';

/**
 * Hệ số phóng to nguồn b-roll (ĐỒNG ĐỀU X+Y — KHÔNG méo tỉ lệ).
 *
 * Nguồn video ngang (≥16:9) trong khung 16:9 dùng `media.fit:
 * cover` tự cắt 2 BÊN, giữ NGUYÊN chiều cao (full UI trên/dưới). Để 1.0 = không
 * zoom thêm (zoom cũ 1.15 cắt mất UI; scaleX≠scaleY làm méo hình). Tăng >1 nếu
 * muốn phóng to đều (cả W+H).
 */
export const B_ROLL_DEFAULT_SCALE = 1.0;
