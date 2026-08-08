import React, {
  forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Stage, Layer as KonvaLayer, Rect, Image as KonvaImage, Transformer } from 'react-konva';
import type Konva from 'konva';
import { useCollageStore } from './useCollageStore';
import type { NodeApi } from './nodes/nodeCommon';
import { ImageLayerNode } from './nodes/ImageLayerNode';
import { TextLayerNode } from './nodes/TextLayerNode';
import { ShapeLayerNode } from './nodes/ShapeLayerNode';
import { TextEditOverlay } from './TextEditOverlay';
import { useHtmlImage } from './nodes/useHtmlImage';
import { CropOverlay } from './CropOverlay';
import { displayedBox, computeCropResult, type Box } from './cropGeometry';
import { cropImageToDataUrl } from './imageCrop';
import type { ImageLayer, TextLayer } from './types';

function toast(msg: string, kind?: string) {
  try {
    const r = (globalThis as { creator?: { ui?: { toast?: (m: string, k?: string) => unknown } } }).creator?.ui?.toast?.(msg, kind);
    if (r && typeof (r as Promise<unknown>).catch === 'function') (r as Promise<unknown>).catch(() => {});
  } catch { /* bỏ qua */ }
}

export interface CollageStageHandle {
  exportDataUrl(pixelRatio?: number): string | null;
}

function BgImage({ src, w, h }: { src: string; w: number; h: number }) {
  const img = useHtmlImage(src);
  if (!img) return null;
  return <KonvaImage image={img} x={0} y={0} width={w} height={h} listening={false} />;
}

export const CollageStage = forwardRef<CollageStageHandle>((_props, ref) => {
  const { t } = useTranslation();
  const canvas = useCollageStore((s) => s.canvas);
  const layers = useCollageStore((s) => s.layers);
  const selectedId = useCollageStore((s) => s.selectedId);
  const cropId = useCollageStore((s) => s.cropId);
  const setCropId = useCollageStore((s) => s.setCropId);
  const select = useCollageStore((s) => s.select);
  const beginInteraction = useCollageStore((s) => s.beginInteraction);
  const updateLayer = useCollageStore((s) => s.updateLayer);

  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const trRef = useRef<Konva.Transformer>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [cropBox, setCropBox] = useState<Box | null>(null);
  const [cropping, setCropping] = useState(false);

  const cropLayer = layers.find((l) => l.id === cropId && l.type === 'image') as ImageLayer | undefined;

  // Khởi tạo khung cắt = trọn hộp ảnh khi vào chế độ cắt; dọn khi thoát.
  useEffect(() => {
    const l = useCollageStore.getState().layers.find((x) => x.id === cropId && x.type === 'image') as ImageLayer | undefined;
    setCropBox(l ? displayedBox(l) : null);
  }, [cropId]);

  const applyCrop = useCallback(async () => {
    if (!cropLayer || !cropBox || cropping) return;
    setCropping(true);
    try {
      const { frac } = computeCropResult(cropLayer, cropBox);
      const url = await cropImageToDataUrl(cropLayer.src, frac, {
        load: t('libraryPanel.collage.imageLoadFailed'),
        canvas: t('libraryPanel.collage.cropFailed'),
      });
      updateLayer(cropLayer.id, {
        src: url, originalSrc: url, bgRemoved: false,
        x: Math.round(cropBox.x), y: Math.round(cropBox.y),
        width: Math.round(cropBox.width), height: Math.round(cropBox.height),
        scaleX: 1, scaleY: 1, rotation: 0,
      });
      setCropId(null);
    } catch (e) {
      toast((e as Error)?.message || t('libraryPanel.collage.cropFailed'), 'error');
    } finally {
      setCropping(false);
    }
  }, [cropLayer, cropBox, cropping, updateLayer, setCropId, t]);

  // Phím trong chế độ cắt: Enter = cắt, Esc = huỷ.
  useEffect(() => {
    if (!cropId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); setCropId(null); }
      else if (e.key === 'Enter') { e.preventDefault(); void applyCrop(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cropId, applyCrop, setCropId]);

  // Đo container để fit khung artboard.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pad = 48;
  const fit = size.w && size.h
    ? Math.min((size.w - pad) / canvas.width, (size.h - pad) / canvas.height, 1)
    : 0.1;
  const offX = (size.w - canvas.width * fit) / 2;
  const offY = (size.h - canvas.height * fit) / 2;

  const api: NodeApi = {
    onSelect: (id) => select(id),
    beginInteraction,
    update: (id, patch) => updateLayer(id, patch, { transient: true }),
  };

  // Gắn Transformer vào node đang chọn.
  useEffect(() => {
    const tr = trRef.current;
    const stage = stageRef.current;
    if (!tr || !stage) return;
    try {
      if (!selectedId || editingId || cropId) { tr.nodes([]); tr.getLayer()?.batchDraw(); return; }
      const node = stage.findOne(`#${selectedId}`);
      tr.nodes(node ? [node] : []);
      tr.getLayer()?.batchDraw();
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[collage] transformer attach lỗi:', err);
      try { tr.nodes([]); } catch { /* bỏ qua */ }
    }
  }, [selectedId, layers, editingId, fit, cropId]);

  // Vẽ lại khi font tải xong (web font / font tùy chỉnh) để Konva.Text đo lại đúng.
  useEffect(() => {
    const fonts = (document as unknown as { fonts?: { ready?: Promise<unknown>; addEventListener?: (t: string, cb: () => void) => void; removeEventListener?: (t: string, cb: () => void) => void } }).fonts;
    if (!fonts) return;
    let alive = true;
    const redraw = () => { if (alive) stageRef.current?.batchDraw(); };
    void fonts.ready?.then(redraw);
    fonts.addEventListener?.('loadingdone', redraw);
    return () => { alive = false; fonts.removeEventListener?.('loadingdone', redraw); };
  }, []);

  const onStageMouseDown = useCallback((e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const t = e.target;
    if (t === stageRef.current || t.name() === 'artboard-bg') select(null);
  }, [select]);

  useImperativeHandle(ref, () => ({
    exportDataUrl(pixelRatio = 1) {
      const stage = stageRef.current;
      if (!stage) return null;
      const tr = trRef.current;
      tr?.nodes([]);
      // Ẩn mọi node chỉ-dành-cho-editor (viền artboard, khung cắt, mảng tối) để xuất sạch.
      const editorOnly = stage.find('.editor-only');
      editorOnly.forEach((n) => n.hide());
      const prev = { w: stage.width(), h: stage.height(), sx: stage.scaleX(), sy: stage.scaleY(), x: stage.x(), y: stage.y() };
      stage.width(canvas.width); stage.height(canvas.height);
      stage.scale({ x: 1, y: 1 }); stage.position({ x: 0, y: 0 });
      stage.draw();
      let url: string | null = null;
      try {
        url = stage.toDataURL({ pixelRatio, mimeType: 'image/png' });
      } catch { url = null; }
      editorOnly.forEach((n) => n.show());
      stage.width(prev.w); stage.height(prev.h);
      stage.scale({ x: prev.sx, y: prev.sy }); stage.position({ x: prev.x, y: prev.y });
      stage.draw();
      if (selectedId) {
        const node = stage.findOne(`#${selectedId}`);
        if (node) tr?.nodes([node]);
      }
      stage.batchDraw();
      return url;
    },
  }), [canvas.width, canvas.height, selectedId]);

  const editingLayer = layers.find((l) => l.id === editingId && l.type === 'text') as TextLayer | undefined;

  return (
    <div ref={wrapRef} className="collage-stage-wrap">
      <Stage
        ref={stageRef}
        width={size.w}
        height={size.h}
        scaleX={fit}
        scaleY={fit}
        x={offX}
        y={offY}
        onMouseDown={onStageMouseDown}
        onTouchStart={onStageMouseDown}
      >
        <KonvaLayer>
          {/* Artboard + bóng đổ (shadow chỉ vẽ khi có fill → nền trong suốt export sạch alpha). */}
          <Rect
            name="artboard-bg"
            x={0}
            y={0}
            width={canvas.width}
            height={canvas.height}
            fill={canvas.background === 'transparent' ? undefined : canvas.background}
            shadowColor="#000"
            shadowBlur={28}
            shadowOpacity={0.28}
            shadowOffsetY={6}
          />
          {canvas.backgroundImage && <BgImage src={canvas.backgroundImage} w={canvas.width} h={canvas.height} />}
          {/* Nền trong suốt mất bóng+màu → vẽ viền nét đứt để vẫn thấy mép trang (không xuất ra ảnh). */}
          {canvas.background === 'transparent' && (
            <Rect
              name="editor-only"
              x={0}
              y={0}
              width={canvas.width}
              height={canvas.height}
              stroke="#8C8C96"
              strokeWidth={1}
              strokeScaleEnabled={false}
              dash={[8, 6]}
              listening={false}
            />
          )}

          {layers.map((l) => {
            if (l.type === 'image') return <ImageLayerNode key={l.id} layer={l} api={api} />;
            if (l.type === 'text') return <TextLayerNode key={l.id} layer={l} api={api} onEdit={setEditingId} editing={editingId === l.id} />;
            return <ShapeLayerNode key={l.id} layer={l} api={api} />;
          })}

          {cropLayer && cropBox && (
            <CropOverlay imgBox={displayedBox(cropLayer)} crop={cropBox} onChange={setCropBox} />
          )}

          <Transformer
            ref={trRef}
            rotateEnabled
            keepRatio={false}
            anchorSize={10}
            borderStroke="#4A7BA8"
            anchorStroke="#4A7BA8"
            anchorCornerRadius={3}
            boundBoxFunc={(oldBox, newBox) => (newBox.width < 12 || newBox.height < 12 ? oldBox : newBox)}
          />
        </KonvaLayer>
      </Stage>

      {editingLayer && (
        <TextEditOverlay
          layer={editingLayer}
          stage={stageRef.current}
          container={wrapRef.current}
          onCommit={(text) => { updateLayer(editingLayer.id, { text }); setEditingId(null); }}
          onCancel={() => setEditingId(null)}
        />
      )}

      {cropId && (
        <div className="collage-crop-bar">
          <span className="collage-crop-hint">{t('libraryPanel.collage.cropHint')}</span>
          <button type="button" className="collage-tbtn ghost" disabled={cropping} onClick={() => setCropId(null)}>{t('libraryPanel.collage.cancel')}</button>
          <button type="button" className="collage-tbtn primary" disabled={cropping} onClick={() => void applyCrop()}>
            {t(cropping ? 'libraryPanel.collage.cropping' : 'libraryPanel.collage.crop')}
          </button>
        </div>
      )}
    </div>
  );
});

CollageStage.displayName = 'CollageStage';
