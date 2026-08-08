/* ============================================================
   Ghép ảnh (Canva) — store zustand: layers + canvas + undo/redo.
   Update bất biến → snapshot history chỉ giữ tham chiếu (rẻ).
   - Hành động rời rạc (thêm/xoá/đổi màu…) tự đẩy history.
   - Tương tác liên tục (kéo/transform): gọi beginInteraction() 1 lần
     ở đầu, rồi updateLayer(transient) — không spam history.
   ============================================================ */
import { create } from 'zustand';
import { nanoid } from 'nanoid';
import i18n from '@core/i18n';
import type {
  CanvasConfig, CollageDoc, ImageLayer, Layer, ShapeKind, ShapeLayer, TextLayer,
} from './types';
import { DEFAULT_CANVAS, HISTORY_LIMIT } from './presets';

interface CollageState {
  canvas: CanvasConfig;
  layers: Layer[];
  selectedId: string | null;
  /** Layer ảnh đang ở chế độ cắt (null = không cắt). Trạng thái UI tạm, KHÔNG vào history. */
  cropId: string | null;
  past: CollageDoc[];
  future: CollageDoc[];

  reset(canvas: CanvasConfig, layers: Layer[]): void;
  select(id: string | null): void;
  setCropId(id: string | null): void;

  addImageLayer(input: { src: string; sourcePath?: string; name: string; naturalW: number; naturalH: number }): void;
  addTextLayer(): void;
  addShapeLayer(shape: ShapeKind): void;

  updateLayer(id: string, patch: Partial<Layer>, opts?: { transient?: boolean }): void;
  beginInteraction(): void;
  removeLayer(id: string): void;
  duplicateLayer(id: string): void;
  reorder(id: string, dir: 'up' | 'down' | 'top' | 'bottom'): void;
  setCanvas(patch: Partial<CanvasConfig>): void;

  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;
}

const snapshot = (s: CollageState): CollageDoc => ({ canvas: s.canvas, layers: s.layers });
const pushPast = (s: CollageState) => ({
  past: [...s.past, snapshot(s)].slice(-HISTORY_LIMIT),
  future: [] as CollageDoc[],
});

/** Đặt layer mới vào giữa canvas, giới hạn cỡ ban đầu vừa khung. */
function fitInitialBox(canvas: CanvasConfig, w: number, h: number, ratio = 0.6) {
  const maxW = canvas.width * ratio;
  const maxH = canvas.height * ratio;
  const scale = Math.min(maxW / w, maxH / h, 1);
  const width = Math.round(w * scale);
  const height = Math.round(h * scale);
  return { width, height, x: Math.round((canvas.width - width) / 2), y: Math.round((canvas.height - height) / 2) };
}

const baseLayer = (id: string, name: string, box: { x: number; y: number; width: number; height: number }) => ({
  id, name, x: box.x, y: box.y, width: box.width, height: box.height,
  rotation: 0, scaleX: 1, scaleY: 1, opacity: 1,
});

export const useCollageStore = create<CollageState>((set, get) => ({
  canvas: { width: DEFAULT_CANVAS.width, height: DEFAULT_CANVAS.height, background: '#FFFFFF' },
  layers: [],
  selectedId: null,
  cropId: null,
  past: [],
  future: [],

  reset(canvas, layers) {
    set({ canvas, layers, selectedId: null, cropId: null, past: [], future: [] });
  },

  select(id) { set({ selectedId: id }); },
  setCropId(id) { set({ cropId: id }); },

  addImageLayer({ src, sourcePath, name, naturalW, naturalH }) {
    const box = fitInitialBox(get().canvas, naturalW, naturalH);
    const id = nanoid(8);
    const layer: ImageLayer = {
      ...baseLayer(id, name || i18n.t('libraryPanel.collage.defaultImage'), box),
      type: 'image', src, originalSrc: src, sourcePath, bgRemoved: false,
    };
    set((s) => ({ ...pushPast(s), layers: [...s.layers, layer], selectedId: id }));
  },

  addTextLayer() {
    const { canvas } = get();
    const id = nanoid(8);
    const width = Math.round(canvas.width * 0.6);
    const layer: TextLayer = {
      ...baseLayer(id, i18n.t('libraryPanel.collage.defaultText'), { x: Math.round((canvas.width - width) / 2), y: Math.round(canvas.height * 0.42), width, height: Math.round(canvas.height * 0.12) }),
      type: 'text', text: i18n.t('libraryPanel.collage.enterText'), fontSize: Math.round(canvas.height * 0.07),
      fontFamily: 'Hanken Grotesk', fontStyle: 'bold', align: 'center', fill: '#0A0A0B', lineHeight: 1.2,
    };
    set((s) => ({ ...pushPast(s), layers: [...s.layers, layer], selectedId: id }));
  },

  addShapeLayer(shape) {
    const { canvas } = get();
    const id = nanoid(8);
    const size = Math.round(Math.min(canvas.width, canvas.height) * 0.3);
    const box = { x: Math.round((canvas.width - size) / 2), y: Math.round((canvas.height - size) / 2), width: size, height: shape === 'line' ? 8 : size };
    const layer: ShapeLayer = {
      ...baseLayer(id, i18n.t('libraryPanel.collage.defaultShape'), box),
      type: 'shape', shape, fill: shape === 'line' ? '#0A0A0B' : '#4A7BA8',
      stroke: '#0A0A0B', strokeWidth: shape === 'line' ? 8 : 0, cornerRadius: 16,
    };
    set((s) => ({ ...pushPast(s), layers: [...s.layers, layer], selectedId: id }));
  },

  updateLayer(id, patch, opts) {
    set((s) => {
      const layers = s.layers.map((l) => (l.id === id ? ({ ...l, ...patch } as Layer) : l));
      return opts?.transient ? { layers } : { ...pushPast(s), layers };
    });
  },

  beginInteraction() {
    set((s) => pushPast(s));
  },

  removeLayer(id) {
    set((s) => ({
      ...pushPast(s),
      layers: s.layers.filter((l) => l.id !== id),
      selectedId: s.selectedId === id ? null : s.selectedId,
      cropId: s.cropId === id ? null : s.cropId,
    }));
  },

  duplicateLayer(id) {
    const src = get().layers.find((l) => l.id === id);
    if (!src) return;
    const nid = nanoid(8);
    const copy = { ...src, id: nid, x: src.x + 24, y: src.y + 24, name: `${src.name} (${i18n.t('libraryPanel.collage.copySuffix')})` } as Layer;
    set((s) => ({ ...pushPast(s), layers: [...s.layers, copy], selectedId: nid }));
  },

  reorder(id, dir) {
    set((s) => {
      const idx = s.layers.findIndex((l) => l.id === id);
      if (idx < 0) return s;
      const arr = s.layers.slice();
      const [item] = arr.splice(idx, 1);
      if (dir === 'top') arr.push(item);
      else if (dir === 'bottom') arr.unshift(item);
      else if (dir === 'up') arr.splice(Math.min(idx + 1, arr.length), 0, item);
      else arr.splice(Math.max(idx - 1, 0), 0, item);
      return { ...pushPast(s), layers: arr };
    });
  },

  setCanvas(patch) {
    set((s) => ({ ...pushPast(s), canvas: { ...s.canvas, ...patch } }));
  },

  undo() {
    set((s) => {
      if (!s.past.length) return s;
      const prev = s.past[s.past.length - 1];
      return {
        past: s.past.slice(0, -1),
        future: [snapshot(s), ...s.future].slice(0, HISTORY_LIMIT),
        canvas: prev.canvas,
        layers: prev.layers,
        selectedId: prev.layers.some((l) => l.id === s.selectedId) ? s.selectedId : null,
      };
    });
  },

  redo() {
    set((s) => {
      if (!s.future.length) return s;
      const next = s.future[0];
      return {
        future: s.future.slice(1),
        past: [...s.past, snapshot(s)].slice(-HISTORY_LIMIT),
        canvas: next.canvas,
        layers: next.layers,
        selectedId: next.layers.some((l) => l.id === s.selectedId) ? s.selectedId : null,
      };
    });
  },

  canUndo() { return get().past.length > 0; },
  canRedo() { return get().future.length > 0; },
}));
