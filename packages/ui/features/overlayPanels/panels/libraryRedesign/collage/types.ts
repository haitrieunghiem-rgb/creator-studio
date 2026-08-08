/* ============================================================
   Ghép ảnh (Canva) — mô hình dữ liệu lớp (layer) + canvas
   Mỗi layer là 1 object phẳng, bất biến (immutable update) để
   undo/redo chỉ cần giữ tham chiếu snapshot, không deep-clone.
   ============================================================ */

export type LayerType = 'image' | 'text' | 'shape';
export type ShapeKind = 'rect' | 'ellipse' | 'triangle' | 'star' | 'line';

export interface BaseLayer {
  id: string;
  type: LayerType;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
}

export interface ImageLayer extends BaseLayer {
  type: 'image';
  /** dataURL đang hiển thị (có thể là bản đã tách nền). */
  src: string;
  /** dataURL gốc trước khi tách nền — để hoàn tác tách nền. */
  originalSrc: string;
  /** Đường dẫn ảnh trong/đã-approve thư viện — dùng làm "neo" khi lưu. */
  sourcePath?: string;
  bgRemoved?: boolean;
}

export interface TextLayer extends BaseLayer {
  type: 'text';
  text: string;
  fontSize: number;
  fontFamily: string;
  /** 'normal' | 'bold' | 'italic' | 'bold italic' */
  fontStyle: string;
  align: 'left' | 'center' | 'right';
  fill: string;
  lineHeight: number;
}

export interface ShapeLayer extends BaseLayer {
  type: 'shape';
  shape: ShapeKind;
  fill: string;
  stroke: string;
  strokeWidth: number;
  cornerRadius: number;
}

export type Layer = ImageLayer | TextLayer | ShapeLayer;

export interface CanvasConfig {
  width: number;
  height: number;
  /** Màu nền artboard (hỗ trợ 'transparent'). */
  background: string;
  /** Ảnh nền tuỳ chọn (dataURL), phủ kín artboard. */
  backgroundImage?: string;
}

export interface CollageDoc {
  canvas: CanvasConfig;
  layers: Layer[];
}

/** Entry ảnh ban đầu nạp vào collage (từ thư viện). */
export interface CollageSeedImage {
  path: string;
  name: string;
}
