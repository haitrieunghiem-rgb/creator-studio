import React, { useRef } from 'react';
import { Text as KonvaText } from 'react-konva';
import type Konva from 'konva';
import type { TextLayer } from '../types';
import { buildNodeProps, type NodeApi } from './nodeCommon';

export function TextLayerNode({
  layer, api, onEdit, editing,
}: {
  layer: TextLayer;
  api: NodeApi;
  onEdit: (id: string) => void;
  editing?: boolean;
}) {
  const ref = useRef<Konva.Text>(null);
  return (
    <KonvaText
      ref={ref}
      {...buildNodeProps(layer, api, ref)}
      visible={!editing}
      text={layer.text}
      width={layer.width}
      fontSize={layer.fontSize}
      fontFamily={layer.fontFamily}
      fontStyle={layer.fontStyle}
      align={layer.align}
      fill={layer.fill}
      lineHeight={layer.lineHeight}
      onDblClick={() => onEdit(layer.id)}
      onDblTap={() => onEdit(layer.id)}
    />
  );
}
