import React, { useRef } from 'react';
import { Image as KonvaImage } from 'react-konva';
import type Konva from 'konva';
import type { ImageLayer } from '../types';
import { buildNodeProps, type NodeApi } from './nodeCommon';
import { useHtmlImage } from './useHtmlImage';

export function ImageLayerNode({ layer, api }: { layer: ImageLayer; api: NodeApi }) {
  const ref = useRef<Konva.Image>(null);
  const img = useHtmlImage(layer.src);
  return (
    <KonvaImage
      ref={ref}
      {...buildNodeProps(layer, api, ref)}
      image={img ?? undefined}
      width={layer.width}
      height={layer.height}
    />
  );
}
