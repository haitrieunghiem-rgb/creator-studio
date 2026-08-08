import { sanitizeShortScriptLine } from '@core/services/autoEdit/miniScriptToUserText';
import type { ParsedSection } from './parseBody';

export { sanitizeShortScriptLine };

export interface ShortScriptSectionPayload {
    sectionTitle: string;
    /** Nội dung chính gửi LLM (lời bình + text chạy + brief). */
    sectionScript: string;
    /** Đoạn focus nếu user bôi đen trong editor. */
    selectedExcerpt?: string;
    peakLabel: string;
    /** Hiển thị trong modal — lời bình thuần. */
    narrationPlain: string;
    overlayLines: string[];
}

/**
 * Gom ngữ cảnh phần được chọn (sidebar / context menu) → payload cho AI soạn short.
 */
export function buildShortScriptSectionPayload(args: {
    sections: ParsedSection[];
    sectionIndex: number;
    sectionTitle: string;
    sentenceTexts?: string[];
    scriptInfo?: string;
    selectedExcerpt?: string;
}): ShortScriptSectionPayload | null {
    const section = args.sections[args.sectionIndex];
    if (!section) return null;

    const narrationPlain = String(section.plainText || '').trim();
    const selected = String(args.selectedExcerpt || '').trim();

    let flat = 0;
    for (let i = 0; i < args.sectionIndex; i++) {
        flat += args.sections[i]?.sentences?.length ?? 0;
    }
    const overlayLines: string[] = [];
    for (let j = 0; j < section.sentences.length; j++) {
        const t = String(args.sentenceTexts?.[flat + j] || '').trim();
        if (t) overlayLines.push(t);
    }

    const firstSentence = section.sentences[0]?.plainText?.trim() || '';
    const peakLabel = (overlayLines[0] || firstSentence || narrationPlain.split(/\s+/).slice(0, 8).join(' ') || args.sectionTitle)
        .slice(0, 120);

    const blocks: string[] = [];
    const brief = String(args.scriptInfo || '').trim();
    if (brief) blocks.push(`[Brief / ghi chú dự án]\n${brief}`);
    blocks.push(`[Tiêu đề phần]\n${args.sectionTitle || `Phần ${args.sectionIndex + 1}`}`);
    if (selected && selected !== narrationPlain) {
        blocks.push(`[Đoạn user đang chọn — ƯU TIÊN làm hook/caption]\n${selected}`);
    }
    if (narrationPlain) {
        blocks.push(`[Lời bình / narration phần này — BẮT BUỘC bám nội dung]\n${narrationPlain}`);
    }
    if (overlayLines.length > 0) {
        blocks.push(`[Text chạy (phụ đề) từng câu]\n${overlayLines.map((t, i) => `${i + 1}. ${t}`).join('\n')}`);
    }
    if (section.sentences.length > 1) {
        blocks.push(
            `[Từng câu lời bình]\n${section.sentences.map((s, i) => `${i + 1}. ${s.plainText}`).join('\n')}`,
        );
    }

    const sectionScript = blocks.join('\n\n').trim();
    if (!sectionScript && !selected) return null;

    return {
        sectionTitle: args.sectionTitle,
        sectionScript: sectionScript || selected || narrationPlain,
        selectedExcerpt: selected || undefined,
        peakLabel,
        narrationPlain,
        overlayLines,
    };
}
