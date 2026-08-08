import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

let nextFloatingLayer = 60;

type Props = {
  kind: 'ai' | 'workflow' | 'workbench';
  title: string;
  subtitle?: string;
  status?: ReactNode;
  minimalHeader?: boolean;
  children: ReactNode;
  onClose: () => void;
};

export function StudioFloatingWindow({
  kind,
  title,
  subtitle,
  status,
  minimalHeader = false,
  children,
  onClose,
}: Props) {
  const [minimized, setMinimized] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [layer, setLayer] = useState(() => ++nextFloatingLayer);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const windowRef = useRef<HTMLElement>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    left: number;
    top: number;
    width: number;
  } | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    windowRef.current?.focus();
  }, []);

  useEffect(() => {
    const closeTopmost = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const layers = [...document.querySelectorAll<HTMLElement>('[data-floating-layer]')]
        .map((element) => Number(element.dataset.floatingLayer ?? 0));
      if (layer === Math.max(...layers)) onCloseRef.current();
    };
    window.addEventListener('keydown', closeTopmost);
    return () => window.removeEventListener('keydown', closeTopmost);
  }, [layer]);

  useEffect(() => {
    if (kind === 'workflow') return undefined;
    const move = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      setPosition({
        left: Math.min(
          Math.max(0, drag.left + event.clientX - drag.startX),
          Math.max(0, window.innerWidth - drag.width),
        ),
        top: Math.min(
          Math.max(40, drag.top + event.clientY - drag.startY),
          Math.max(40, window.innerHeight - 44),
        ),
      });
    };
    const stop = () => { dragRef.current = null; };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
  }, [kind]);

  const bringToFront = () => setLayer(++nextFloatingLayer);
  const startDragging = (event: ReactPointerEvent<HTMLElement>) => {
    if (kind === 'workflow' || maximized || event.button !== 0) return;
    if ((event.target as HTMLElement).closest('button')) return;
    const bounds = windowRef.current?.getBoundingClientRect();
    if (!bounds) return;
    event.preventDefault();
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      left: bounds.left,
      top: bounds.top,
      width: bounds.width,
    };
  };
  const host = document.querySelector('.creator-app-shell.workspace-studio') ?? document.body;

  return createPortal(
    <div className="media-studio-v3-root studio-floating-portal">
    <section
      ref={windowRef}
      className={`studio-floating-window studio-floating-window--${kind}`}
      data-studio-floating-window={kind}
      data-floating-layer={layer}
      data-minimized={minimized ? 'true' : undefined}
      data-maximized={maximized ? 'true' : undefined}
      data-minimal-header={minimalHeader ? 'true' : undefined}
      style={{
        zIndex: layer,
        ...position && !maximized ? {
          left: position.left,
          top: position.top,
          ...(kind === 'workbench' ? { transform: 'none' } : {}),
        } : {},
      }}
      role="dialog"
      aria-label={title}
      aria-modal="false"
      tabIndex={-1}
      onPointerDown={bringToFront}
      onFocusCapture={bringToFront}
    >
      <header
        className="studio-floating-window__header"
        data-drag-handle={kind !== 'workflow' ? '' : undefined}
        onPointerDown={startDragging}
      >
        <div className="studio-floating-window__traffic-group" aria-label={`Điều khiển ${title}`}>
          <button
            type="button"
            className="studio-floating-window__traffic studio-floating-window__traffic--close"
            aria-label={`Đóng ${title}`}
            onClick={onClose}
          />
          <button
            type="button"
            className="studio-floating-window__traffic studio-floating-window__traffic--minimize"
            aria-label={`${minimized ? 'Khôi phục' : 'Thu nhỏ'} ${title}`}
            onClick={() => {
              setMaximized(false);
              setMinimized((value) => !value);
            }}
          />
          <button
            type="button"
            className="studio-floating-window__traffic studio-floating-window__traffic--maximize"
            aria-label={`${maximized ? 'Khôi phục' : 'Phóng lớn'} ${title}`}
            onClick={() => {
              setMinimized(false);
              setMaximized((value) => !value);
            }}
          />
        </div>
        {minimalHeader ? null : (
          <div className="studio-floating-window__identity">
            <span>
              <strong>{title}</strong>
              {subtitle ? <small>{subtitle}</small> : null}
            </span>
          </div>
        )}
        {!minimalHeader && status ? <div className="studio-floating-window__status">{status}</div> : null}
      </header>
      {!minimized ? <div className="studio-floating-window__body">{children}</div> : null}
    </section>,
    </div>,
    host,
  );
}
