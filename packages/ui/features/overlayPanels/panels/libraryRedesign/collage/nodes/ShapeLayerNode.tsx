import React, { useRef } from 'react';
import { Group, Rect, Ellipse, Line, Star } from 'react-konva';
import type Konva from 'konva';
import type { ShapeLayer } from '../types';
import { buildNodeProps, type NodeApi } from './nodeCommon';

/* Mỗi hình vẽ trong hệ toạ độ local 0..width,0..height của Group.
   Group là node transform (scale/rotate) → top-left origin đồng nhất. */
export function ShapeLayerNode({ layer, api }: { layer: ShapeLayer; api: NodeApi }) {
  const ref = useRef<Konva.Group>(null);
  const { width: w, height: h, fill, stroke, strokeWidth, cornerRadius, shape } = layer;
  const common = { fill, stroke, strokeWidth };

  return (
    <Group ref={ref} {...buildNodeProps(layer, api, ref)}>
      {shape === 'rect' && <Rect x={0} y={0} width={w} height={h} cornerRadius={cornerRadius} {...common} />}
      {shape === 'ellipse' && <Ellipse x={w / 2} y={h / 2} radiusX={w / 2} radiusY={h / 2} {...common} />}
      {shape === 'triangle' && <Line points={[w / 2, 0, w, h, 0, h]} closed {...common} />}
      {shape === 'star' && (
        <Star
          x={w / 2}
          y={h / 2}
          numPoints={5}
          innerRadius={Math.min(w, h) / 4}
          outerRadius={Math.min(w, h) / 2}
          {...common}
        />
      )}
      {shape === 'line' && (
        <Line points={[0, h / 2, w, h / 2]} stroke={stroke} strokeWidth={Math.max(strokeWidth, 2)} lineCap="round" />
      )}
    </Group>
  );
}
