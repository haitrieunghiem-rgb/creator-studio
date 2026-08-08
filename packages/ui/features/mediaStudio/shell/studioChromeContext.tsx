import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

type StudioChromeSlots = {
  centerSlot: HTMLElement | null;
  leftSlot: HTMLElement | null;
  rightSlot: HTMLElement | null;
  registerCenter: (el: HTMLElement | null) => void;
  registerLeft: (el: HTMLElement | null) => void;
  registerRight: (el: HTMLElement | null) => void;
};

const StudioChromeContext = createContext<StudioChromeSlots | null>(null);

export function StudioChromeProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [centerSlot, setCenterSlot] = useState<HTMLElement | null>(null);
  const [leftSlot, setLeftSlot] = useState<HTMLElement | null>(null);
  const [rightSlot, setRightSlot] = useState<HTMLElement | null>(null);
  const registerCenter = useCallback((el: HTMLElement | null) => setCenterSlot(el), []);
  const registerLeft = useCallback((el: HTMLElement | null) => setLeftSlot(el), []);
  const registerRight = useCallback((el: HTMLElement | null) => setRightSlot(el), []);
  const value = useMemo(
    () => ({ centerSlot, leftSlot, rightSlot, registerCenter, registerLeft, registerRight }),
    [centerSlot, leftSlot, rightSlot, registerCenter, registerLeft, registerRight],
  );
  return (
    <StudioChromeContext.Provider value={value}>
      {children}
    </StudioChromeContext.Provider>
  );
}

export function useStudioChromeSlots(): StudioChromeSlots | null {
  return useContext(StudioChromeContext);
}
