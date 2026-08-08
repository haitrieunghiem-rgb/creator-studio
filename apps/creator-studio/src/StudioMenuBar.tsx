import { useEffect, useRef, useState } from 'react';
import { invokeAction, type TActionWithOptionalArgs } from '@v3/actions';
import { ShortcutsDialog } from '@v3/actions/components/shortcuts-dialog';
import type { Tab } from '@v3/components/editor/panels/assets/assets-panel-store';
import type { StudioLuminaRightPanel } from '@v3/components/editor/StudioLuminaRightSidebar';

type MenuId = 'Tệp' | 'Sửa' | 'Clip' | 'Timeline' | 'Cửa sổ';

type MenuItem = {
  label: string;
  shortcut?: string;
  onSelect: () => void;
};

function runAction(action: TActionWithOptionalArgs): () => void {
  return () => invokeAction(action);
}

export function StudioMenuBar({
  onOpenAssets,
  onOpenInspector,
  onToggleDirector,
}: {
  onOpenAssets: (tab: Tab) => void;
  onOpenInspector: (panel: StudioLuminaRightPanel) => void;
  onToggleDirector?: () => void;
}) {
  const rootRef = useRef<HTMLElement>(null);
  const [openMenu, setOpenMenu] = useState<MenuId | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    if (!openMenu) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpenMenu(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [openMenu]);

  const openExport = () => {
    document.querySelector<HTMLButtonElement>('.studio-export-titlebar-btn')?.click();
  };
  const menus: Record<MenuId, MenuItem[]> = {
    Tệp: [
      { label: 'Mở tư liệu', onSelect: () => onOpenAssets('media') },
      { label: 'Xuất…', shortcut: 'Ctrl+E', onSelect: openExport },
    ],
    Sửa: [
      { label: 'Hoàn tác', shortcut: 'Ctrl+Z', onSelect: runAction('undo') },
      { label: 'Làm lại', shortcut: 'Ctrl+Shift+Z', onSelect: runAction('redo') },
      { label: 'Sao chép clip', shortcut: 'Ctrl+C', onSelect: runAction('copy-selected') },
      { label: 'Dán clip', shortcut: 'Ctrl+V', onSelect: runAction('paste-copied') },
      { label: 'Xoá clip đã chọn', shortcut: 'Delete', onSelect: runAction('delete-selected') },
    ],
    Clip: [
      { label: 'Cắt tại playhead', shortcut: 'S', onSelect: runAction('split') },
      { label: 'Nhân đôi clip', shortcut: 'Ctrl+D', onSelect: runAction('duplicate-selected') },
      { label: 'Tách/khôi phục audio nguồn', onSelect: runAction('toggle-source-audio') },
    ],
    Timeline: [
      { label: 'Về đầu timeline', shortcut: 'Home', onSelect: runAction('goto-start') },
      { label: 'Tới cuối timeline', shortcut: 'End', onSelect: runAction('goto-end') },
      { label: 'Bật/tắt Snap', shortcut: 'N', onSelect: runAction('toggle-snapping') },
      { label: 'Bật/tắt Ripple', onSelect: runAction('toggle-ripple-editing') },
      { label: 'Thêm/bỏ marker tại playhead', shortcut: 'B', onSelect: runAction('toggle-bookmark') },
    ],
    'Cửa sổ': [
      { label: 'Tư liệu', onSelect: () => onOpenAssets('media') },
      { label: 'Mở hiệu ứng', onSelect: () => onOpenAssets('effects') },
      { label: 'Mở tiêu đề', onSelect: () => onOpenAssets('text') },
      { label: 'Lớp', onSelect: () => onOpenInspector('layers') },
      { label: 'Inspector', onSelect: () => onOpenInspector('inspector') },
      { label: 'Màu', onSelect: () => onOpenInspector('color') },
      { label: 'Âm thanh', onSelect: () => onOpenInspector('audio') },
      { label: 'AI Director', onSelect: () => onToggleDirector?.() },
      { label: 'Phím tắt Studio…', onSelect: () => setShortcutsOpen(true) },
    ],
  };

  return (
    <>
      <nav ref={rootRef} className="creator-studio-context__menus" aria-label="Menu Studio">
        {(Object.keys(menus) as MenuId[]).map((menu) => (
          <div className="creator-studio-menu" key={menu}>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={openMenu === menu}
              data-active={openMenu === menu ? 'true' : undefined}
              onClick={() => setOpenMenu((current) => current === menu ? null : menu)}
            >
              {menu}
            </button>
            {openMenu === menu ? (
              <div className="creator-studio-menu__popover" role="menu" aria-label={menu}>
                {menus[menu].map((item) => (
                  <button
                    type="button"
                    role="menuitem"
                    key={item.label}
                    onClick={() => {
                      setOpenMenu(null);
                      item.onSelect();
                    }}
                  >
                    <span>{item.label}</span>
                    {item.shortcut ? <kbd>{item.shortcut}</kbd> : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </nav>
      <ShortcutsDialog isOpen={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </>
  );
}
