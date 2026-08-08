/* ============================================================
   Ghép ảnh (Canva) — lớp phủ CẮT: khung kéo cắt + làm tối vùng ngoài.
   Nằm trong <Layer> Konva, đặt TRÊN ảnh đang chọn. Mọi node mang
   name="editor-only" để bị ẩn khi xuất ảnh (xem CollageStage.exportDataUrl).
   ============================================================ */
import React, { useEffect, useRef } from 'react';
import { Rect, Transformer } from 'react-konva';
import type Konva from 'konva';
import type { Box } from './cropGeometry';
import { clampCropToImage } from './cropGeometry';

const DIM = 'rgba(10,10,11,0.55)';

export function CropOverlay({ imgBox, crop, onChange }: {
  imgBox: Box;
  crop: Box;
  onChange: (b: Box) => void;
}) {
  const rectRef = useRef<Konva.Rect>(null);
  const trRef = useRef<Konva.Transformer>(null);

  useEffect(() => {
    const tr = trRef.current;
    const node = rectRef.current;
    if (tr && node) {
      tr.nodes([node]);
      tr.getLayer()?.batchDraw();
    }
  }, []);

  // 4 mảng tối quanh khung cắt (chỉ phủ trong hộp ảnh).
  const right = crop.x + crop.width;
  const bottom = crop.y + crop.height;
  const imgRight = imgBox.x + imgBox.width;
  const imgBottom = imgBox.y + imgBox.height;
  const dims: Box[] = [
    { x: imgBox.x, y: imgBox.y, width: imgBox.width, height: Math.max(0, crop.y - imgBox.y) }, // trên
    { x: imgBox.x, y: bottom, width: imgBox.width, height: Math.max(0, imgBottom - bottom) }, // dưới
    { x: imgBox.x, y: crop.y, width: Math.max(0, crop.x - imgBox.x), height: crop.height }, // trái
    { x: right, y: crop.y, width: Math.max(0, imgRight - right), height: crop.height }, // phải
  ];

  const commit = () => {
    const n = rectRef.current;
    if (!n) return;
    const raw: Box = {
      x: n.x(),
      y: n.y(),
      width: Math.max(1, n.width() * n.scaleX()),
      height: Math.max(1, n.height() * n.scaleY()),
    };
    n.scaleX(1);
    n.scaleY(1);
    const clamped = clampCropToImage(raw, imgBox);
    n.setAttrs(clamped);
    onChange(clamped);
  };

  return (
    <>
      {dims.map((d, i) => (d.width > 0 && d.height > 0 ? (
        <Rect key={i} name="editor-only" x={d.x} y={d.y} width={d.width} height={d.height} fill={DIM} listening={false} />
      ) : null))}
      <Rect
        ref={rectRef}
        name="editor-only"
        x={crop.x}
        y={crop.y}
        width={crop.width}
        height={crop.height}
        stroke="#FFFFFF"
        strokeWidth={2}
        strokeScaleEnabled={false}
        dash={[6, 4]}
        draggable
        onDragEnd={commit}
        onTransformEnd={commit}
      />
      <Transformer
        ref={trRef}
        name="editor-only"
        rotateEnabled={false}
        keepRatio={false}
        anchorSize={10}
        borderStroke="#FFFFFF"
        anchorStroke="#FFFFFF"
        anchorFill="#4A7BA8"
        anchorCornerRadius={2}
        boundBoxFunc={(oldBox, newBox) => (newBox.width < 12 || newBox.height < 12 ? oldBox : newBox)}
      />
    </>
  );
}
