/**
 * Fade đen cuối section (long Auto Edit) — chỉ phần giữa, không Mở đầu / áp chót / Kết.
 */

export const SECTION_FADE_TO_BLACK_MAX_SEC = 3;

/**
 * Có áp fade-to-black khi kết thúc section này không.
 *
 * @param sceneOrdinal — vị trí trong mảng scenes đã sort theo sectionIndex (0..n-1)
 */
export function shouldApplySectionFadeToBlack(sceneOrdinal: number, totalScenes: number): boolean {
    if (totalScenes <= 2) return false;
    if (sceneOrdinal <= 0) return false;
    if (sceneOrdinal >= totalScenes - 1) return false;
    if (sceneOrdinal === totalScenes - 2) return false;
    return true;
}

/**
 * Độ dài fade (giây): tối đa 3s, ưu tiên phần tail sau voice (footage dư).
 */
export function computeSectionFadeOutSec(
    sceneDurationSec: number,
    voiceTrimDurSec?: number,
): number {
    const dur = Number.isFinite(sceneDurationSec) && sceneDurationSec > 0 ? sceneDurationSec : 0;
    if (dur <= 0) return 0;

    const maxFade = SECTION_FADE_TO_BLACK_MAX_SEC;
    const voiceDur = Number.isFinite(voiceTrimDurSec) && (voiceTrimDurSec as number) > 0
        ? (voiceTrimDurSec as number)
        : undefined;

    if (voiceDur != null) {
        const tail = Math.max(0, dur - voiceDur);
        if (tail > 0.05) return Math.min(maxFade, tail);
    }

    return Math.min(maxFade, dur);
}
