import { useCallback, useRef, useState } from 'react';
import type { LibraryConfirmState } from './LibraryConfirmDialog';

export function useLibraryConfirm() {
  const [confirmState, setConfirmState] = useState<LibraryConfirmState>(null);
  const resolverRef = useRef<((ok: boolean) => void) | null>(null);

  const askConfirm = useCallback((opts: NonNullable<LibraryConfirmState>): Promise<boolean> => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setConfirmState(opts);
    });
  }, []);

  const closeConfirm = useCallback((ok: boolean) => {
    resolverRef.current?.(ok);
    resolverRef.current = null;
    setConfirmState(null);
  }, []);

  return { confirmState, askConfirm, closeConfirm };
}
