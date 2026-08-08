export type ScriptKeywordMark = {
  anchorText: string;
  displayText: string;
};

export function normalizeKeywordMark(value: unknown): ScriptKeywordMark | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const anchorText = String(row.anchorText || '').trim();
  const displayText = String(row.displayText || anchorText).trim();
  return anchorText ? { anchorText, displayText } : null;
}

export function normalizeKeywordMarks(value: unknown): ScriptKeywordMark[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(normalizeKeywordMark)
    .filter((mark): mark is ScriptKeywordMark => mark !== null);
}
