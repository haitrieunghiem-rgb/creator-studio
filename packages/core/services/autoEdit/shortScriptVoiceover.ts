/**
 * Ước lượng độ dài đọc voiceover short (tiếng Việt, đọc rõ cho TikTok/Reels).
 * Kịch bản "Soạn short" = lời đọc thu `short N.wav`; agent dựng video khớp giọng.
 */

/** Mục tiêu độ dài video + đọc (giây). */
export const SHORT_VOICEOVER_TARGET_SEC = 60;

/** Đọc chậm-rõ ~140 từ/phút. */
export const SHORT_VOICEOVER_WORDS_PER_SEC = 2.35;

export const SHORT_VOICEOVER_MIN_WORDS = Math.round(
    SHORT_VOICEOVER_TARGET_SEC * SHORT_VOICEOVER_WORDS_PER_SEC * 0.85,
);
export const SHORT_VOICEOVER_MAX_WORDS = Math.round(
    SHORT_VOICEOVER_TARGET_SEC * SHORT_VOICEOVER_WORDS_PER_SEC * 1.1,
);

/** Gợi ý số dòng khi chia câu cho thu âm (~8–12 từ/dòng). */
export const SHORT_VOICEOVER_LINE_MIN = 18;
export const SHORT_VOICEOVER_LINE_MAX = 26;

export function countShortScriptWords(text: string): number {
    return String(text || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .length;
}

/** Ước lượng giây đọc (làm tròn). */
export function estimateShortScriptReadDurationSec(text: string): number {
    const words = countShortScriptWords(text);
    if (words === 0) return 0;
    return Math.max(1, Math.round(words / SHORT_VOICEOVER_WORDS_PER_SEC));
}

/** Lưu pipeline: mỗi dòng = 1 beat caption / câu đọc. */
const SENTENCE_END = /(?<=[.!?…])\s+/u;

/** Hiển thị editor: gộp dòng → đoạn chảy full width (tự xuống dòng theo khung). */
export function voiceoverLinesToFlowingText(lineBased: string): string {
    return String(lineBased || '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .join(' ');
}

/** Lưu từ editor chảy → tách theo câu; Enter = xuống dòng beat mới. Chỉ gọi khi Lưu. */
export function flowingTextToVoiceoverLines(flowing: string): string {
    const raw = String(flowing || '');
    if (!raw.trim()) return '';

    const visualLines = raw.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim());
    const lines: string[] = [];

    for (const visual of visualLines) {
        if (!visual) continue;
        const parts = visual.split(SENTENCE_END).map((s) => s.trim()).filter(Boolean);
        if (parts.length > 0) lines.push(...parts);
        else lines.push(visual);
    }

    return lines.join('\n');
}

export function formatShortScriptReadHint(text: string): string {
    const sec = estimateShortScriptReadDurationSec(text);
    const words = countShortScriptWords(text);
    if (words === 0) return `Mục tiêu ~${SHORT_VOICEOVER_TARGET_SEC}s đọc (~${SHORT_VOICEOVER_MIN_WORDS}–${SHORT_VOICEOVER_MAX_WORDS} từ)`;
    const delta = sec - SHORT_VOICEOVER_TARGET_SEC;
    const status = Math.abs(delta) <= 5
        ? '≈ khớp 60s'
        : delta < 0
            ? `còn thiếu ~${-delta}s`
            : `dài hơn ~${delta}s`;
    return `~${sec}s đọc · ${words} từ · ${status}`;
}
