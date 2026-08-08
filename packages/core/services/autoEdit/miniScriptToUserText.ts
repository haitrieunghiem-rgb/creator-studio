/**
 * Chuyển ShortMiniScript (LLM/compose) → text người dùng chỉnh trong "Soạn short".
 * Format khớp `userShortTextToMiniScript` (dòng 1–2 = hook 3s, giữa = caption, cuối = CTA).
 */
import type { ShortMiniScript, ShortSegmentRole } from './shortEdlComposer.ts';

const BODY_ROLES: ShortSegmentRole[] = ['buildup', 'climax'];

/** Plain text — không HTML / thẻ màu. */
export function sanitizeShortScriptLine(line: string): string {
    return String(line || '')
        .replace(/<[^>]*>/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

export function miniScriptToUserShortText(script: ShortMiniScript): string {
    const lines: string[] = [];
    const seen = new Set<string>();

    const hookSeg = script.segments.find((s) => s.role === 'hook');
    const hookCaps = hookSeg?.captions?.length
        ? hookSeg.captions
        : [{ text: script.hookText }];
    for (const cap of hookCaps) {
        const t = sanitizeShortScriptLine(String(cap.text || ''));
        if (!t) continue;
        const key = t.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        lines.push(t);
    }

    for (const role of BODY_ROLES) {
        const seg = script.segments.find((s) => s.role === role);
        for (const cap of seg?.captions || []) {
            const t = sanitizeShortScriptLine(String(cap.text || ''));
            if (!t) continue;
            const key = t.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            lines.push(t);
        }
    }

    const outro = String(script.outroCta || 'TIẾP THEO?').trim();
    if (outro) {
        const outroLine = /^(cta|tiếp|tiep|follow)/i.test(outro) ? outro : `CTA: ${outro}`;
        lines.push(outroLine);
    }

    return lines.join('\n');
}
