import { useCallback, useState } from 'react';
import type { ContextMenuItem, ContextMenuState } from './ContextMenu';

export function useContextMenu() {
  const [state, setState] = useState<ContextMenuState | null>(null);
  const open = useCallback((x: number, y: number, items: ContextMenuItem[]) => {
    setState({ x, y, items });
  }, []);
  const close = useCallback(() => setState(null), []);
  return { state, open, close };
}
