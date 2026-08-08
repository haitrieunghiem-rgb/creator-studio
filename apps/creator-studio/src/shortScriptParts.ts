export interface ShortScriptParts {
  opening: string;
  afterIntro: string;
}

export function splitShortScript(text: string): ShortScriptParts {
  const lines = String(text || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return {
    opening: lines.slice(0, 2).join('\n'),
    afterIntro: lines.slice(2).join('\n'),
  };
}

export function joinShortScript(parts: ShortScriptParts): string {
  return [parts.opening, parts.afterIntro]
    .map((part) => part.replace(/\r\n?/g, '\n').trim())
    .filter(Boolean)
    .join('\n');
}
