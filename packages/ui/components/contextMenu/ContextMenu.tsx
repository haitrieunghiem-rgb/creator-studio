import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Icon as KIcon, type IconName } from '@ui/icons';

export type ContextMenuIconTone = 'accent' | 'info' | 'success' | 'warning' | 'danger';

export type ContextMenuItem =
  | {
      label: string;
      icon?: IconName;
      iconTone?: ContextMenuIconTone;
      shortcut?: string;
      disabled?: boolean;
      danger?: boolean;
      onClick: () => void;
    }
  | { separator: true };

export type ContextMenuState = {
  x: number;
  y: number;
  items: ContextMenuItem[];
};

interface Props {
  state: ContextMenuState | null;
  onClose: () => void;
}

export default function ContextMenu({ state, onClose }: Props) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!state) return;
    const handleClick = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) onClose();
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    const t = window.setTimeout(() => {
      document.addEventListener('pointerdown', handleClick);
    }, 0);
    return () => {
      clearTimeout(t);
      document.removeEventListener('pointerdown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [state, onClose]);

  if (!state) return null;

  const menuWidth = 220;
  const estimatedHeight = state.items.length * 36 + 16;
  const maxX = window.innerWidth - menuWidth - 8;
  const maxY = window.innerHeight - estimatedHeight - 8;
  const x = Math.min(state.x, Math.max(8, maxX));
  const y = Math.min(state.y, Math.max(8, maxY));

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      className="kb-popup kb-context-menu kg-script-ctx-menu fixed z-[99999]"
      style={{ left: x, top: y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {state.items.map((item, i) => {
        if ('separator' in item) {
          return <div key={i} className="kb-context-menu-divider" role="separator" />;
        }
        return (
          <button
            key={i}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (item.disabled) return;
              item.onClick();
              onClose();
            }}
            className={`kb-focus kb-menu-neutral-focus kb-context-menu-item ${item.danger ? 'kb-context-menu-item--danger' : ''}`}
          >
            {item.icon && (
              <span
                className="kb-context-menu-item__icon"
              >
                <KIcon name={item.icon} size={18} />
              </span>
            )}
            <span className="kb-context-menu-item__label">{item.label}</span>
            {item.shortcut && (
              <span className="kb-context-menu-item__shortcut">{item.shortcut}</span>
            )}
          </button>
        );
      })}
    </div>,
    document.body,
  );
}
