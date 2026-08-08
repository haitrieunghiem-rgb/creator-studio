// ============================================================
// Scene model cho "Viết kịch bản" (Topaz studio).
//
// `scenes[]` là model CANONICAL của editor mới (mỗi xuống-dòng/phần = 1 scene
// có loại + tiêu đề + lời thoại rich + ghi chú hình ảnh). NHƯNG để giữ liên kết
// MẬT THIẾT với Studio / Auto Edit / copy-export, ta luôn DERIVE + persist lại
// `bodyHtml` + `sectionTitles` từ scenes — downstream (sanitizeMediaStudioScripts,
// handlePushToAutoEdit, copyScriptToExcel, buildShortScriptSectionPayload,
// runFullOrchestrator) đọc đúng shape cũ, KHÔNG đổi gì.
//
//   scenes[i].narrationHtml  ─┐ join `<div>…</div>`  ─► bodyHtml  (parseBodyHtml thấy N section)
//   scenes[i].title          ─┘ map                  ─► sectionTitles[]
//
// Migrate script cũ (chỉ có bodyHtml) → scenes khi load. Khi AI ghi đè bodyHtml
// → re-derive scenes từ bodyHtml mới.
// ============================================================
import { normalizeScriptHtml } from '../scriptView/parseBody';
import {
  normalizeKeywordMarks,
  type ScriptKeywordMark,
} from './scriptKeywordMarks';
import {
  normalizeSegmentSplitMarks,
  normalizePartSources,
  normalizeSectionPartSources,
  type SegmentSplitMark,
} from '@core/services/autoEdit/sceneSourceBindings';

export type SceneKind = 'hook' | 'body' | 'end';
export type { ScriptKeywordMark } from './scriptKeywordMarks';
export type SceneSegmentSplitMark = SegmentSplitMark;

export interface Scene {
  id: string;
  kind: SceneKind;
  /** Tiêu đề phần (= sectionTitles[i]). */
  title: string;
  /** Lời thoại / voiceover — HTML rich, có thể chứa <a class="kg-drive-link">. */
  narrationHtml: string;
  /** Ghi chú hình ảnh / b-roll / text overlay — plain text. */
  visual: string;
  /** Keyword caption thủ công — căn theo từ trong lời đọc. */
  keywordMarks?: ScriptKeywordMark[];
  /** Source THỦ CÔNG cho CẢ phần (tên file theo thứ tự) — override quy ước số folder. */
  partSources?: string[];
  /** Source THỦ CÔNG theo ĐOẠN (bôi đen → chuột phải gán file) — align word-level khi dựng. */
  segmentSplitMarks?: SceneSegmentSplitMark[];
}

export const KIND_LABEL: Record<SceneKind, string> = { hook: 'Mở đầu', body: 'Nội dung', end: 'Kết' };
export const KIND_ORDER: SceneKind[] = ['hook', 'body', 'end'];

export const sceneUid = (): string => 'sc_' + Math.random().toString(36).slice(2, 9);

/** mm:ss từ giây. */
export const fmtDur = (s: number): string => {
  const sec = Math.max(0, Math.round(s || 0));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
};

/** Plain text → HTML an toàn cho narration (giữ xuống dòng). */
export function plainTextToNarrationHtml(text: string): string {
  const t = text.trim();
  if (!t) return '';
  const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return escape(t).replace(/\r\n/g, '\n').split('\n').join('<br>');
}

/** Bỏ bọc `<div>` ngoài cùng nếu narration bị lồng 1 lớp (data cũ / paste). */
export function normalizeNarrationHtml(html: string): string {
  const trimmed = (html || '').trim();
  if (!trimmed) return '';
  if (typeof document === 'undefined') {
    const m = trimmed.match(/^<div>([\s\S]*)<\/div>$/i);
    if (m && m[1] != null && !/<div[\s>]/i.test(m[1])) return m[1].trim();
    return trimmed;
  }
  const el = document.createElement('div');
  el.innerHTML = trimmed;
  if (
    el.childNodes.length === 1
    && el.firstChild?.nodeType === Node.ELEMENT_NODE
    && (el.firstChild as HTMLElement).tagName === 'DIV'
  ) {
    return (el.firstChild as HTMLElement).innerHTML;
  }
  return trimmed;
}

/**
 * Một số kịch bản ghi lời thoại vào `visual` (ô ghi chú hình cũ) thay narrationHtml.
 * Khi load → chuyển sang narration để editor + bodyHtml downstream đọc đúng.
 */
export function hydrateSceneVoice(scene: Scene): Scene {
  let narrationHtml = normalizeNarrationHtml(scene.narrationHtml || '');
  let visual = scene.visual || '';
  if (!plainFromHtml(narrationHtml) && visual.trim()) {
    narrationHtml = plainTextToNarrationHtml(visual);
    visual = '';
  }
  if (narrationHtml === scene.narrationHtml && visual === scene.visual) return scene;
  return { ...scene, narrationHtml, visual };
}

function hydrateScenes(scenes: Scene[]): Scene[] {
  return scenes.map(hydrateSceneVoice);
}

/** Plain text từ HTML (strip tag). DOM-based khi có document, fallback regex. */
export function plainFromHtml(html: string): string {
  if (!html) return '';
  if (typeof document === 'undefined') {
    return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const el = document.createElement('div');
  el.innerHTML = html;
  el.querySelectorAll('br').forEach((node) => node.replaceWith(document.createTextNode(' ')));
  el.querySelectorAll('div, p, li').forEach((node) => {
    node.before(document.createTextNode(' '));
    node.after(document.createTextNode(' '));
  });
  return (el.textContent || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
}

/** Đếm số từ trong narration (HTML). */
export function countWordsHtml(html: string): number {
  const t = plainFromHtml(html);
  return t ? t.split(/\s+/).filter(Boolean).length : 0;
}

/**
 * Ước lượng thời lượng đọc (giây) từ lời thoại — KHÔNG phải field lưu trữ, chỉ
 * hiển thị "thời lượng dự kiến". ~2.6 từ/giây (≈156 từ/phút, tốc độ voiceover VN).
 */
export function estimateDurSec(narrationHtml: string): number {
  const words = countWordsHtml(narrationHtml);
  if (words === 0) return 0;
  return Math.max(2, Math.round(words / 2.6));
}

/**
 * Tách bodyHtml (contenteditable) thành mảng innerHTML của TỪNG section
 * (mỗi top-level `<div>` = 1 section; text node đầu = section 0). Giữ NGUYÊN
 * inner HTML để bảo toàn `<a class="kg-drive-link">`.
 */
export function splitBodyHtmlToSectionHtml(bodyHtml: string): string[] {
  if (typeof document === 'undefined') return [];
  const normalized = normalizeScriptHtml(bodyHtml || '');
  if (!normalized) return [];
  const root = document.createElement('div');
  root.innerHTML = normalized;
  const out: string[] = [];
  for (const child of Array.from(root.childNodes)) {
    if (child.nodeType === Node.ELEMENT_NODE && (child as HTMLElement).tagName === 'DIV') {
      out.push((child as HTMLElement).innerHTML);
    }
  }
  return out;
}

/** Loại hợp lệ hoá kind (defensive với data cũ/bẩn). */
function coerceKind(v: unknown): SceneKind {
  return v === 'hook' || v === 'end' ? v : 'body';
}

/** Một object có "có vẻ là Scene" không. */
function isSceneLike(v: any): boolean {
  return !!v && typeof v === 'object' && typeof v.narrationHtml === 'string';
}

/**
 * Lấy scenes canonical từ script:
 *  - Có `scenes[]` hợp lệ → dùng (normalize field).
 *  - Không → MIGRATE từ bodyHtml + sectionTitles (+ sectionKinds/sectionVisuals nếu có).
 */
export function ensureScenes(script: any): Scene[] {
  const arr = script?.scenes;
  if (Array.isArray(arr) && arr.length > 0 && arr.every(isSceneLike)) {
    // Fast-path: đã sạch (id string duy nhất, kind hợp lệ, field đúng kiểu) →
    // trả về reference NGUYÊN BẢN để tránh churn re-render mỗi render.
    const ids = new Set<string>();
    const clean = arr.every((s: any) => {
      if (typeof s.id !== 'string' || !s.id || ids.has(s.id)) return false;
      ids.add(s.id);
      return (s.kind === 'hook' || s.kind === 'body' || s.kind === 'end')
        && typeof s.title === 'string' && typeof s.narrationHtml === 'string' && typeof s.visual === 'string';
    });
    if (clean) {
      return hydrateScenes(mergeDiskBindings(arr as Scene[], script));
    }
    return hydrateScenes(mergeDiskBindings(arr.map((s: any): Scene => ({
      id: typeof s.id === 'string' && s.id ? s.id : sceneUid(),
      kind: coerceKind(s.kind),
      title: typeof s.title === 'string' ? s.title : '',
      narrationHtml: typeof s.narrationHtml === 'string' ? s.narrationHtml : '',
      visual: typeof s.visual === 'string' ? s.visual : '',
      keywordMarks: normalizeKeywordMarks(s.keywordMarks),
      partSources: normalizePartSources(s.partSources),
      segmentSplitMarks: normalizeSegmentSplitMarks(s.segmentSplitMarks),
    })), script)
      // bảo đảm id duy nhất nếu data cũ trùng
      .map((s: Scene, i: number, list: Scene[]) =>
        list.findIndex((x) => x.id === s.id) === i ? s : { ...s, id: sceneUid() },
      ));
  }

  // Migrate từ bodyHtml.
  const chunks = splitBodyHtmlToSectionHtml(script?.bodyHtml || '');
  const titles: string[] = Array.isArray(script?.sectionTitles) ? script.sectionTitles : [];
  const kinds: string[] = Array.isArray(script?.sectionKinds) ? script.sectionKinds : [];
  const visuals: string[] = Array.isArray(script?.sectionVisuals) ? script.sectionVisuals : [];

  if (chunks.length === 0) return [];
  const disk = readDiskBindings(script);
  return hydrateScenes(chunks.map((inner, i): Scene => ({
    id: sceneUid(),
    kind: coerceKind(kinds[i]),
    title: typeof titles[i] === 'string' ? titles[i]! : '',
    narrationHtml: inner,
    visual: typeof visuals[i] === 'string' ? visuals[i]! : '',
    keywordMarks: disk.marks[i],
    partSources: disk.parts[i]?.length ? disk.parts[i] : undefined,
    segmentSplitMarks: disk.seg[i]?.length ? disk.seg[i] : undefined,
  })));
}

function normalizeSectionKeywordMarksFromScript(script: any): ScriptKeywordMark[][] {
  if (!Array.isArray(script?.sectionKeywordMarks)) return [];
  return script.sectionKeywordMarks.map((row: unknown) => normalizeKeywordMarks(row));
}

/** Đọc 3 mảng-binding song song trên disk (theo sectionIndex): keyword / part-source / segment. */
function readDiskBindings(script: any): {
  marks: ScriptKeywordMark[][];
  parts: string[][];
  seg: SceneSegmentSplitMark[][];
} {
  return {
    marks: normalizeSectionKeywordMarksFromScript(script),
    parts: normalizeSectionPartSources(script?.sectionPartSources),
    seg: Array.isArray(script?.sectionSegmentSplitMarks)
      ? script.sectionSegmentSplitMarks.map((row: unknown) => normalizeSegmentSplitMarks(row))
      : [],
  };
}

/** Bổ sung binding từ disk khi scene CHƯA có (scene-own thắng disk). */
function mergeDiskBindings(scenes: Scene[], script: any): Scene[] {
  const disk = readDiskBindings(script);
  if (!disk.marks.length && !disk.parts.length && !disk.seg.length) return scenes;
  return scenes.map((s, i) => ({
    ...s,
    keywordMarks: s.keywordMarks?.length ? s.keywordMarks : disk.marks[i],
    partSources: s.partSources?.length ? s.partSources : (disk.parts[i]?.length ? disk.parts[i] : undefined),
    segmentSplitMarks: s.segmentSplitMarks?.length
      ? s.segmentSplitMarks
      : (disk.seg[i]?.length ? disk.seg[i] : undefined),
  }));
}

/** Derive bodyHtml (contenteditable shape) từ scenes — mỗi scene = 1 `<div>`. */
export function bodyHtmlFromScenes(scenes: Scene[]): string {
  return scenes
    .map((s) => `<div>${s.narrationHtml && s.narrationHtml.trim() ? s.narrationHtml : '<br>'}</div>`)
    .join('');
}

/** Derive sectionTitles[] từ scenes. */
export function sectionTitlesFromScenes(scenes: Scene[]): string[] {
  return scenes.map((s) => s.title || '');
}

/** Derive sectionKinds[] / sectionVisuals[] (parallel arrays — back-compat + redundancy). */
export function sectionKindsFromScenes(scenes: Scene[]): SceneKind[] {
  return scenes.map((s) => s.kind);
}
export function sectionVisualsFromScenes(scenes: Scene[]): string[] {
  return scenes.map((s) => s.visual || '');
}

export function sectionKeywordMarksFromScenes(scenes: Scene[]): ScriptKeywordMark[][] {
  return scenes.map((s) => s.keywordMarks || []);
}

export function sectionPartSourcesFromScenes(scenes: Scene[]): string[][] {
  return scenes.map((s) => s.partSources || []);
}

export function sectionSegmentSplitMarksFromScenes(scenes: Scene[]): SceneSegmentSplitMark[][] {
  return scenes.map((s) => s.segmentSplitMarks || []);
}

/** Tổng thời lượng ước lượng (giây) toàn kịch bản. */
export function totalEstimatedDur(scenes: Scene[]): number {
  return scenes.reduce((a, s) => a + estimateDurSec(s.narrationHtml), 0);
}

/** Tổng số từ toàn kịch bản. */
export function totalWords(scenes: Scene[]): number {
  return scenes.reduce((a, s) => a + countWordsHtml(s.narrationHtml), 0);
}

/**
 * Patch toàn bộ field derived lên 1 script object (immutably) — gọi mỗi khi
 * scenes đổi để Studio / Auto Edit / copy đọc đúng. KHÔNG xoá field cũ khác.
 */
export function withDerivedScriptFields<T extends Record<string, any>>(script: T, scenes: Scene[]): T {
  return {
    ...script,
    scenes,
    bodyHtml: bodyHtmlFromScenes(scenes),
    sectionTitles: sectionTitlesFromScenes(scenes),
    sectionKinds: sectionKindsFromScenes(scenes),
    sectionVisuals: sectionVisualsFromScenes(scenes),
    sectionKeywordMarks: sectionKeywordMarksFromScenes(scenes),
    sectionPartSources: sectionPartSourcesFromScenes(scenes),
    sectionSegmentSplitMarks: sectionSegmentSplitMarksFromScenes(scenes),
  };
}
