import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { PanelTitlebarContext, type PanelTitlebarSlots } from './panelTitlebarContext';

const EMPTY_SLOTS: PanelTitlebarSlots = { center: null, right: null };

function findDomTitlebarSlots(): PanelTitlebarSlots {
  if (typeof document === 'undefined') return EMPTY_SLOTS;
  return {
    center: document.querySelector<HTMLElement>('[data-kg-chrome-toolbar]'),
    right: document.querySelector<HTMLElement>('[data-kg-chrome-actions]'),
  };
}

/**
 * Slot titlebar: React context hoặc DOM slot do shell cung cấp.
 */
export function usePanelTitlebarSlots(): PanelTitlebarSlots {
  const ctx = useContext(PanelTitlebarContext);
  const [domSlots, setDomSlots] = useState<PanelTitlebarSlots>(EMPTY_SLOTS);
  const domSlotsRef = useRef<PanelTitlebarSlots>(EMPTY_SLOTS);

  useLayoutEffect(() => {
    if (ctx.center || ctx.right) return;
    const update = () => {
      const next = findDomTitlebarSlots();
      if (domSlotsRef.current.center === next.center && domSlotsRef.current.right === next.right) return;
      domSlotsRef.current = next;
      setDomSlots(next);
    };
    update();
    const obs = new MutationObserver(update);
    obs.observe(document.documentElement, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, [ctx.center, ctx.right]);

  if (ctx.center || ctx.right) return ctx;
  return domSlots;
}

/** Tiện ích: chỉ slot giữa. */
export function usePanelTitlebarSlot(): HTMLElement | null {
  return usePanelTitlebarSlots().center;
}
