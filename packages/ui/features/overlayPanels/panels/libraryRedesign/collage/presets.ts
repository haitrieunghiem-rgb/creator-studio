/* ============================================================
   Ghép ảnh (Canva) — preset khung, font, bảng màu, mặc định layer
   ============================================================ */
import type { ShapeKind } from './types';

export interface CanvasPreset {
  key: string;
  width: number;
  height: number;
}

export const CANVAS_PRESETS: CanvasPreset[] = [
  { key: 'square', width: 1080, height: 1080 },
  { key: 'portrait', width: 1080, height: 1350 },
  { key: 'story', width: 1080, height: 1920 },
  { key: 'landscape', width: 1920, height: 1080 },
  { key: 'fbcover', width: 1200, height: 628 },
];

export const DEFAULT_CANVAS: CanvasPreset = CANVAS_PRESETS[0];

/** Font có sẵn trong renderer Creator + một số font hệ thống an toàn. */
export const FONT_FAMILIES: string[] = [
  'Hanken Grotesk',
  'Be Vietnam Pro',
  'Arial',
  'Georgia',
  'Times New Roman',
  'Courier New',
  'Verdana',
];

/** Bảng màu tông hoa anh đào + oải hương + vàng (theo DESIGN.md) + cơ bản. */
export const COLOR_SWATCHES: string[] = [
  '#FFFFFF', '#0A0A0B', '#4A7BA8', '#2d8ceb', '#B98AC9',
  '#E8A0BF', '#7BA8D9', '#6FCF97', '#EB5757', '#F2C94C',
  '#2D2D33', '#8C8C96', '#F4F2EE', '#1F6F54', '#C45D9A',
];

export const SHAPE_KINDS: { kind: ShapeKind }[] = [
  { kind: 'rect' },
  { kind: 'ellipse' },
  { kind: 'triangle' },
  { kind: 'star' },
  { kind: 'line' },
];

export const HISTORY_LIMIT = 60;

/** Cỡ tối đa cạnh dài khi đưa ảnh vào canvas (giữ nhẹ stage). */
export const MAX_IMAGE_EDGE = 1600;
