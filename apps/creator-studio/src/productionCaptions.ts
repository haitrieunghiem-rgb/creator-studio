import type { CaptionItem } from '@v3/types/autoEditEdl';

export type ProductionCaptionRecipe = {
  captionStyle: 'none' | 'clean' | 'bold' | 'minimal';
  captionPosition: 'top-center' | 'center' | 'bottom-center';
  captionAnimation: 'none' | 'fade' | 'pop' | 'slide-up';
};

export const DEFAULT_PRODUCTION_CAPTION_RECIPE: ProductionCaptionRecipe = {
  captionStyle: 'clean',
  captionPosition: 'bottom-center',
  captionAnimation: 'fade',
};

const CAPTION_STYLES = {
  clean: { fontSizePx: 54, fontWeight: '700', textColor: '#ffffff', outline: { width: 4, color: '#000000' } },
  bold: { fontSizePx: 62, fontWeight: '800', textColor: '#FFE135', outline: { width: 8, color: '#000000' } },
  minimal: { fontSizePx: 48, fontWeight: '600', textColor: '#ffffff', outline: { width: 2, color: '#000000' } },
} as const;

const MAX_CAPTION_CODE_POINTS = 72;
const MIN_CAPTION_DURATION_SEC = 0.6;
const codePointLength = (value: string) => Array.from(value).length;

function captionChunks(value: string): string[] {
  const words = value.trim().split(/\s+/u).filter(Boolean);
  const chunks: string[] = [];
  let current = '';
  const flush = () => { if (current) chunks.push(current); current = ''; };
  for (const word of words) {
    const chars = Array.from(word);
    for (let index = 0; index < chars.length; index += MAX_CAPTION_CODE_POINTS) {
      const fragment = chars.slice(index, index + MAX_CAPTION_CODE_POINTS).join('');
      const candidate = current ? `${current} ${fragment}` : fragment;
      if (current && codePointLength(candidate) > MAX_CAPTION_CODE_POINTS) flush();
      current = current ? `${current} ${fragment}` : fragment;
      if (/[.!?…]$/u.test(current) && codePointLength(current) >= 12) flush();
    }
  }
  flush();
  return chunks;
}

export function buildProductionCaption(
  text: string,
  durationSec: number,
  recipe: ProductionCaptionRecipe,
): CaptionItem | null {
  const content = text.trim();
  if (!content || recipe.captionStyle === 'none') return null;
  return {
    text: content,
    startSec: 0,
    durationSec: Math.max(0.1, durationSec),
    ...CAPTION_STYLES[recipe.captionStyle],
    position: recipe.captionPosition,
    ...(recipe.captionAnimation === 'none' ? {} : { animation: recipe.captionAnimation }),
  };
}

export function buildProductionCaptions(
  text: string,
  durationSec: number,
  recipe: ProductionCaptionRecipe,
): CaptionItem[] {
  if (recipe.captionStyle === 'none') return [];
  const safeDurationSec = Math.max(0.1, durationSec);
  const rawChunks = captionChunks(text);
  const limit = Math.max(1, Math.floor(safeDurationSec / MIN_CAPTION_DURATION_SEC));
  const chunks = rawChunks.length <= limit ? rawChunks : Array.from({ length: limit }, (_, index) => {
    const start = Math.floor((index * rawChunks.length) / limit);
    const end = Math.floor(((index + 1) * rawChunks.length) / limit);
    return rawChunks.slice(start, end).join(' ');
  });
  if (chunks.length === 0) return [];
  const totalWeight = chunks.reduce((sum, chunk) => sum + codePointLength(chunk), 0);
  let cursorSec = 0;
  return chunks.flatMap((chunk, index) => {
    const duration = index === chunks.length - 1
      ? safeDurationSec - cursorSec
      : safeDurationSec * (codePointLength(chunk) / totalWeight);
    const caption = buildProductionCaption(chunk, duration, recipe);
    if (!caption) return [];
    const positioned = { ...caption, startSec: cursorSec };
    cursorSec += duration;
    return [positioned];
  });
}
