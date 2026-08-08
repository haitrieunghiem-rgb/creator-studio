import { create } from "zustand";
import type { ElementRef } from "@v3/timeline";

interface ImageEditorUiState {
	cropTarget: ElementRef | null;
	rulersVisible: boolean;
	setCropTarget: (target: ElementRef | null) => void;
	setRulersVisible: (visible: boolean) => void;
}

export const useImageEditorUiStore = create<ImageEditorUiState>()((set) => ({
	cropTarget: null,
	rulersVisible: false,
	setCropTarget: (cropTarget) => set({ cropTarget }),
	setRulersVisible: (rulersVisible) => set({ rulersVisible }),
}));
