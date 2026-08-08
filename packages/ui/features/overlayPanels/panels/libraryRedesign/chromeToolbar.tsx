import React, { useState, useLayoutEffect, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

/* Portal toolbar lên slot titlebar của host — unified macOS chrome. */
export function useChromeToolbarSlot(): HTMLElement | null {
  const find = () => document.querySelector<HTMLElement>('[data-kg-chrome-toolbar]');
  const [slot, setSlot] = useState<HTMLElement | null>(() =>
    typeof document !== 'undefined' ? find() : null,
  );
  useLayoutEffect(() => {
    setSlot(find());
    const obs = new MutationObserver(() => setSlot(find()));
    obs.observe(document.documentElement, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);
  return slot;
}

export function LibraryChromeToolbar({
  slot,
  theme,
  chromeStyle,
  children,
}: {
  slot: HTMLElement;
  theme: 'dark' | 'light';
  chromeStyle: CSSProperties;
  children: React.ReactNode;
}) {
  return createPortal(
    <div
      className="creator-library kg-lib-chrome-toolbar-root"
      data-theme={theme}
      style={{
        ...chromeStyle,
        display: 'flex',
        alignItems: 'center',
        width: '100%',
        height: '100%',
        minWidth: 0,
        minHeight: 0,
        boxSizing: 'border-box',
      }}
    >
      {children}
    </div>,
    slot,
  );
}
