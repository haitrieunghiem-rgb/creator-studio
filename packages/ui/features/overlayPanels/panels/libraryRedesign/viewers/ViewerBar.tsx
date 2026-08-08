import React from 'react';
import { createPortal } from 'react-dom';
import { usePanelTitlebarSlots } from '@ui/components/panelTitlebarContext';
import type { LibraryEntry } from '@ui/features/mediaStudio/library/useCreatorLibrary';

/** Thanh công cụ viewer (Cắt video / Âm thanh / Tài liệu / Ghép video).
 *  Tên file + nút điều khiển được portal lên titlebar (thanh 3 nút traffic),
 *  bỏ thanh riêng 2 tầng. Không có slot chrome (panel cũ) → render inline như trước. */
export function ViewerBar({ file, children }: {
  file: LibraryEntry;
  children?: React.ReactNode;
}) {
  const { center, right } = usePanelTitlebarSlots();
  const inner = (
    <div className="vbar">
      <div className="vbar-left">
        <div className="vbar-file">{file.name}</div>
      </div>
      <div className="vbar-right">{children}</div>
    </div>
  );
  if (center && right) {
    return (
      <>
        {createPortal(
          <div className="creator-library kg-lib-chrome-toolbar-root vbar-in-chrome" data-theme="dark">
            <div className="vbar">
              <div className="vbar-left">
                <div className="vbar-file">{file.name}</div>
              </div>
            </div>
          </div>,
          center,
        )}
        {createPortal(
          <div className="creator-library kg-lib-chrome-actions-root" data-theme="dark">
            <div className="vbar-right">{children}</div>
          </div>,
          right,
        )}
      </>
    );
  }
  if (center) {
    return createPortal(
      <div className="creator-library kg-lib-chrome-toolbar-root vbar-in-chrome" data-theme="dark">
        {inner}
      </div>,
      center,
    );
  }
  return inner;
}
