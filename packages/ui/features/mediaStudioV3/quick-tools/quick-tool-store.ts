import { create } from "zustand";
import type { QuickDrawTool, QuickPoint } from "./quick-tool-model";

interface QuickToolState {
	activeTool: QuickDrawTool | null;
	panelOpen: boolean;
	panelHostAvailable: boolean;
	brushColor: string;
	brushSize: number;
	cloneSource: QuickPoint | null;
	setActiveTool: (tool: QuickDrawTool | null) => void;
	setPanelOpen: (open: boolean) => void;
	setPanelHostAvailable: (available: boolean) => void;
	setBrushColor: (color: string) => void;
	setBrushSize: (size: number) => void;
	setCloneSource: (point: QuickPoint | null) => void;
}

export const useQuickToolStore = create<QuickToolState>()((set) => ({
	activeTool: null,
	panelOpen: false,
	panelHostAvailable: false,
	brushColor: "#ef4444",
	brushSize: 24,
	cloneSource: null,
	setActiveTool: (activeTool) => set({ activeTool }),
	setPanelOpen: (panelOpen) => set({ panelOpen }),
	setPanelHostAvailable: (panelHostAvailable) => set({ panelHostAvailable }),
	setBrushColor: (brushColor) => set({ brushColor }),
	setBrushSize: (brushSize) => set({ brushSize: Math.min(200, Math.max(1, brushSize)) }),
	setCloneSource: (cloneSource) => set({ cloneSource }),
}));
