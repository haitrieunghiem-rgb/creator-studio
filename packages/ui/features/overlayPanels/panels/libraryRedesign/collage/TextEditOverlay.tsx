import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type Konva from 'konva';
import type { TextLayer } from './types';

/** Textarea HTML phủ đúng vị trí node chữ trên stage để sửa trực tiếp. */
export function TextEditOverlay({
  layer, stage, container, onCommit, onCancel,
}: {
  layer: TextLayer;
  stage: Konva.Stage | null;
  container: HTMLDivElement | null;
  onCommit: (text: string) => void;
  onCancel: () => void;
}) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = useState(layer.text);
  const [style, setStyle] = useState<React.CSSProperties>({ display: 'none' });

  useLayoutEffect(() => {
    if (!stage || !container) return;
    const node = stage.findOne<Konva.Text>(`#${layer.id}`);
    if (!node) return;
    const abs = node.getAbsolutePosition();
    const rectC = container.getBoundingClientRect();
    const rectS = stage.container().getBoundingClientRect();
    const sx = stage.scaleX();
    const dx = rectS.left - rectC.left;
    const dy = rectS.top - rectC.top;
    setStyle({
      position: 'absolute',
      left: dx + abs.x,
      top: dy + abs.y,
      width: layer.width * sx * layer.scaleX,
      fontSize: layer.fontSize * sx * layer.scaleY,
      fontFamily: layer.fontFamily,
      fontStyle: layer.fontStyle.includes('italic') ? 'italic' : 'normal',
      fontWeight: layer.fontStyle.includes('bold') ? 700 : 400,
      lineHeight: String(layer.lineHeight),
      color: layer.fill,
      textAlign: layer.align,
      transform: `rotate(${layer.rotation}deg)`,
      transformOrigin: 'top left',
    });
  }, [layer, stage, container]);

  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.focus();
    ta.select();
  }, []);

  const commit = () => onCommit(value.trim() ? value : layer.text);

  return (
    <textarea
      ref={taRef}
      className="collage-text-edit"
      style={style}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
        else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); commit(); }
        e.stopPropagation();
      }}
    />
  );
}
