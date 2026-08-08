/**
 * Scene source bindings — gán source THỦ CÔNG trong workspace Kịch bản.
 *
 * 2 mức gán (đều do người dùng tự chỉ định trong trình soạn kịch bản, không máy đoán):
 *   - PER-PHẦN: `partSources[]` = danh sách tên file (theo thứ tự) cho cả phần đó.
 *     Override quy ước số (folder convention). Phần KHÔNG gán → rơi về auto như cũ.
 *   - PER-ĐOẠN: `segmentSplitMarks[]` (segmentSplitBindings) = bôi đen đoạn → chuột phải →
 *     gán 1 file (layout 'full', cắt [in,out]). Align word-level sau TTS → SplitSegment.
 *
 * Engine chỉ đọc field người dùng gán + khớp tên file (cấu trúc), không regex đoán nghĩa.
 */
import {
    normalizeSegmentSplitMarks,
    type SegmentSplitMark,
    type SplitSegment,
    type SplitSegmentClip,
} from './segmentSplitBindings';

export { normalizeSegmentSplitMarks };
export type { SegmentSplitMark, SplitSegment, SplitSegmentClip };

/** File trong folder source (đã liệt kê) — tên + path tuyệt đối. */
export interface FolderFileLite {
    name: string;
    absPath: string;
}

/** Chuẩn hoá list tên file cho 1 phần (bỏ rỗng, trim). */
export function normalizePartSources(v: unknown): string[] {
    if (!Array.isArray(v)) return [];
    return v.map((x) => String(x || '').trim()).filter(Boolean);
}

/** Mảng-của-mảng theo sectionIndex. */
export function normalizeSectionPartSources(v: unknown): string[][] {
    if (!Array.isArray(v)) return [];
    return v.map(normalizePartSources);
}

function baseName(p: string): string {
    return (p.split(/[\\/]/).pop() || p).trim();
}

/**
 * Khớp 1 tag (tên file người dùng chọn) → path tuyệt đối trong folder.
 * Tag = tên file đầy đủ đã chọn từ list → khớp ĐÚNG tên (case-insensitive), fallback
 * khớp basename. KHÔNG đoán nghĩa — chỉ so tên cấu trúc.
 */
export function resolveSourceTag(tag: string, files: FolderFileLite[]): string | null {
    const want = baseName(tag).toLowerCase();
    if (!want) return null;
    const exact = files.find((f) => f.name.trim().toLowerCase() === want);
    if (exact) return exact.absPath;
    const byBase = files.find((f) => baseName(f.name).toLowerCase() === want);
    return byBase ? byBase.absPath : null;
}

/** Ngưỡng lead-in (giây): khúc trước đoạn bôi đen ≤ ngưỡng → đoạn ĂN luôn lead-in. */
export const LEAD_IN_ABSORB_THRESHOLD_SEC = 3;

/**
 * Quy tắc lead-in: xét khúc trước mỗi đoạn (gap tới đoạn trước
 * hoặc đầu phần).
 *   - lead-in > 3s  → GIỮ source trước cho khúc đó (đoạn bôi đen bắt đầu đúng vị trí).
 *   - lead-in ≤ 3s  → đoạn bôi đen ĂN luôn lead-in (kéo startSec về cuối đoạn trước / 0).
 * Pure → test được. `partStartSec` = mốc đầu phần (voice-relative thường = 0).
 */
export function absorbShortLeadIns<T extends { startSec: number; endSec: number }>(
    segs: T[],
    thresholdSec: number = LEAD_IN_ABSORB_THRESHOLD_SEC,
    partStartSec = 0,
): T[] {
    const sorted = [...segs].sort((a, b) => a.startSec - b.startSec);
    let prevEnd = partStartSec;
    const out: T[] = [];
    for (const s of sorted) {
        const leadIn = s.startSec - prevEnd;
        const startSec = leadIn > 0 && leadIn <= thresholdSec ? prevEnd : s.startSec;
        out.push({ ...s, startSec });
        prevEnd = s.endSec;
    }
    return out;
}

/** Resolve danh sách tag (per-phần) → path tuyệt đối, GIỮ thứ tự, bỏ tag không khớp. */
export function resolvePartSourcePaths(tags: string[], files: FolderFileLite[]): string[] {
    const out: string[] = [];
    for (const tag of tags) {
        const p = resolveSourceTag(tag, files);
        if (p) out.push(p);
    }
    return out;
}
