import React, { useState, useLayoutEffect, useEffect, useRef, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

/** Popover cố định trên viewport — tránh bị titlebar / #root che khi toolbar portal. */
export function LibAnchoredPopover({
  open,
  onClose,
  anchorRef,
  theme,
  align = 'right',
  className,
  style,
  children,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLElement | null>;
  theme: 'dark' | 'light';
  align?: 'left' | 'right';
  className?: string;
  style?: CSSProperties;
  children: React.ReactNode;
}) {
  const [pos, setPos] = useState<{ top: number; left?: number; right?: number } | null>(null);
  useLayoutEffect(() => {
    if (!open || !anchorRef.current) {
      setPos(null);
      return;
    }
    const update = () => {
      const el = anchorRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setPos(
        align === 'right'
          ? { top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) }
          : { top: r.bottom + 6, left: r.left },
      );
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, anchorRef, align]);

  // Luật lớp nổi: Esc thoát (DESIGN.md §8 / DESIGN_V2).
  // onClose qua REF — dep theo identity sẽ gỡ+gắn lại listener MỖI render; keydown khác
  // (vd Esc → LibraryView setSelected) re-render giữa dispatch → listener bị gỡ ngay
  // trong lúc event đang chạy → DOM bỏ qua → Esc "không ăn" (bug 12/06).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open || !pos) return null;
  return createPortal(
    <div className="creator-library lib-pop-portal" data-theme={theme}>
      <div className="pop-scrim" onClick={onClose} />
      <div
        className={'pop-menu lib-pop-menu-fixed' + (className ? ` ${className}` : '')}
        style={{ position: 'fixed', top: pos.top, right: pos.right, left: pos.left, zIndex: 10000, ...style }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
