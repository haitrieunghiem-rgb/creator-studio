/* ============================================================
   Thư viện — kiểu dữ liệu, hằng số, hàm helper dùng chung
   ============================================================ */
import type { CSSProperties } from 'react';

export type MediaType = 'image' | 'video' | 'audio' | 'other';
export type NavKey = 'all' | 'fav' | 'recent' | MediaType;
export type SortKey = 'date' | 'name' | 'size' | 'type';
export type LayoutKey = 'grouped' | 'grid' | 'gallery';

export type LibIconName = import('../libraryTopazIcons').LibIconName;

// Chỉ gồm đuôi mà webview phát được (opus/oga/weba là dạng Ogg/WebM).
export const AUDIO_EXTS = new Set(['.m4a', '.mp3', '.wav', '.aac', '.ogg', '.oga', '.opus', '.weba', '.flac']);

// File tài liệu/văn bản mở bằng DocViewer in-app (iframe) thay vì app ngoài.
// pdf → trình PDF Chromium; còn lại hiển thị text thuần (xem nội dung).
// Danh sách này quyết định file nào được DocViewer đọc như văn bản.
export const DOC_EXTS = new Set([
  '.pdf',
  '.md', '.markdown', '.txt', '.text', '.log',
  '.json', '.jsonc', '.json5', '.geojson',
  '.csv', '.tsv',
  '.xml', '.yaml', '.yml', '.toml', '.ini', '.conf', '.cfg', '.env', '.properties',
  '.html', '.htm', '.css', '.scss', '.less',
  '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx',
  '.py', '.rb', '.go', '.rs', '.java', '.c', '.h', '.cpp', '.cs', '.php', '.lua',
  '.sh', '.bash', '.zsh', '.ps1', '.bat', '.sql',
  '.srt', '.vtt',
]);
export const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export const LEGACY_VIOLET_ACCENTS = new Set(['#6541e0', '#7a5af8', '#ac97f8', '#9079f2', '#a78bfa', '#5230bc']);

// Đơn sắc (DESIGN_V2): MỌI loại dùng chung 1 màu mực trung tính `--fg2`
// (đọc được trên cả dark đen tuyền lẫn light giấy ấm). Phân biệt loại CHỈ bằng
// glyph icon (image/play/audio-lines/file-text đã khác hình), KHÔNG bằng màu.
export const TYPE_META: Record<MediaType, { label: string; icon: LibIconName; color: string }> = {
  image: { label: 'Ảnh', icon: 'image', color: 'var(--fg2)' },
  video: { label: 'Video', icon: 'play', color: 'var(--fg2)' },
  audio: { label: 'Âm thanh', icon: 'audio-lines', color: 'var(--fg2)' },
  other: { label: 'Tài liệu', icon: 'file-text', color: 'var(--fg2)' },
};
export const TYPE_ORDER: MediaType[] = ['image', 'video', 'audio', 'other'];

/** Tuỳ chỉnh nhấn inspector — mặc định `theme` = moonsilver/topaz từ app (--kb-*). */
export const LIB_ACCENT_THEME = 'theme';
export const ACCENTS: Record<string, { a: string; h: string; ad: string; hd: string; ring: string; glow: string; glowd: string }> = {
  '#4a7ba8': { a: '#4A7BA8', h: '#5A8EC0', ad: '#7BA8D4', hd: '#8DB8E4', ring: 'rgba(74,123,168,.34)', glow: 'rgba(74,123,168,.22)', glowd: 'rgba(123,168,212,.34)' },
  '#2d8ceb': { a: '#2d8ceb', h: '#D4B05E', ad: '#E0BC6A', hd: '#E8C878', ring: 'rgba(45, 140, 235,.34)', glow: 'rgba(45, 140, 235,.22)', glowd: 'rgba(227,184,92,.34)' },
  '#e08a12': { a: '#C0700C', h: '#98570F', ad: 'var(--topaz-300)', hd: 'var(--topaz-200)', ring: 'rgba(224,138,18,.34)', glow: 'rgba(224,138,18,.30)', glowd: 'rgba(240,184,91,.34)' },
  '#2563c9': { a: '#2563C9', h: '#1E50A8', ad: '#7FB0FF', hd: '#A9CBFF', ring: 'rgba(46,128,232,.34)', glow: 'rgba(46,128,232,.34)' , glowd: 'rgba(127,176,255,.34)' },
  '#1e9e6a': { a: '#1E9E6A', h: '#177E54', ad: '#3FD08F', hd: '#6FE0AF', ring: 'rgba(30,158,106,.34)', glow: 'rgba(30,158,106,.30)', glowd: 'rgba(63,208,143,.34)' },
};
export const ACCENT_SWATCHES = [LIB_ACCENT_THEME, '#4A7BA8', '#2d8ceb', '#2563C9', '#1E9E6A'];

import type { LibraryEntry } from '@ui/features/mediaStudio/library/useCreatorLibrary';

export function mediaType(entry: LibraryEntry): MediaType {
  if (entry.isVideo) return 'video';
  if (entry.isImage) return 'image';
  if (AUDIO_EXTS.has((entry.ext || '').toLowerCase())) return 'audio';
  return 'other';
}

export function formatSize(bytes?: number): string {
  const n = Number(bytes || 0);
  if (n <= 0) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`;
}
export function sizeOf(e: LibraryEntry): number {
  return Number(e.size || e.sizeBytes || 0);
}
export function formatDate(mtime?: number, locale = 'vi-VN'): string {
  if (!mtime) return '—';
  const d = new Date(mtime);
  const isVietnamese = locale.toLowerCase().startsWith('vi');
  const day = d.toLocaleDateString(locale, { day: 'numeric', month: 'numeric' });
  const time = d.toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    ...(isVietnamese ? { hour12: false } : {}),
  });
  return `${day} ${time}`;
}
export function formatDuration(sec?: number): string {
  if (!sec || sec <= 0) return '';
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(ss)}` : `${m}:${pad(ss)}`;
}
export function openVerb(t: MediaType): string {
  return { image: 'Chỉnh sửa ảnh', video: 'Cắt video', audio: 'Mở trình phát', other: 'Mở tài liệu' }[t];
}
export function primaryIcon(t: MediaType): LibIconName {
  return { image: 'sliders-horizontal', video: 'scissors', audio: 'play', other: 'book-open' }[t] as LibIconName;
}
export function folderName(p?: string | null): string {
  if (!p) return 'Creator-Library';
  return p.split(/[\\/]/).filter(Boolean).pop() || 'Creator-Library';
}
/** Cho phép biến CSS tùy biến (--x) trong style mà không kẹt kiểu CSSProperties. */
export const cssVars = (o: Record<string, string | number>): CSSProperties => o as unknown as CSSProperties;
