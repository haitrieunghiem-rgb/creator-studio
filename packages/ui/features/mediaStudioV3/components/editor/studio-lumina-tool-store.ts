import { create } from 'zustand';

export type StudioLuminaTool = 'select' | 'slip' | 'pen' | 'hand';

type StudioLuminaToolState = {
  activeTool: StudioLuminaTool;
  setActiveTool: (activeTool: StudioLuminaTool) => void;
};

export const useStudioLuminaToolStore = create<StudioLuminaToolState>()((set) => ({
  activeTool: 'select',
  setActiveTool: (activeTool) => set({ activeTool }),
}));
