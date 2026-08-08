/* Handler chung cho mọi node Konva trong collage.
   Mô hình resize = scaleX/scaleY (KHÔNG bake vào width/height) → đồng nhất
   image/text/shape, Transformer chỉ chỉnh scale/rotation/x/y. */
import type Konva from 'konva';
import type { Layer } from '../types';

export interface NodeApi {
  onSelect(id: string): void;
  beginInteraction(): void;
  /** Cập nhật transient (không tự đẩy history — beginInteraction đã đẩy). */
  update(id: string, patch: Partial<Layer>): void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyNode = Konva.Node & { x(): number; y(): number; scaleX(): number; scaleY(): number; rotation(): number };

export function buildNodeProps(
  layer: Layer,
  api: NodeApi,
  ref: React.RefObject<AnyNode | null>,
) {
  return {
    id: layer.id,
    name: 'collage-node',
    x: layer.x,
    y: layer.y,
    scaleX: layer.scaleX,
    scaleY: layer.scaleY,
    rotation: layer.rotation,
    opacity: layer.opacity,
    draggable: true,
    onMouseDown: () => api.onSelect(layer.id),
    onTap: () => api.onSelect(layer.id),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    onDragStart: () => api.beginInteraction(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    onDragEnd: (e: any) => api.update(layer.id, { x: e.target.x(), y: e.target.y() }),
    onTransformStart: () => api.beginInteraction(),
    onTransformEnd: () => {
      const n = ref.current;
      if (!n) return;
      api.update(layer.id, { x: n.x(), y: n.y(), scaleX: n.scaleX(), scaleY: n.scaleY(), rotation: n.rotation() });
    },
  };
}
