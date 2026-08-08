/**
 * /transition slash command — state machine cho Transition Agent.
 *
 * Wizard chọn kiểu chuyển cảnh để apply vào element đang select:
 *   - slideIn / slideOut (4 axis: left/right/up/down)
 *   - zoomIn / zoomOut
 *   - dipColor (đen / trắng / custom)
 *   - fadeIn / fadeOut
 *
 * Pattern giống effectAgentStore — phase machine.
 */
import { create } from 'zustand';

export type TransitionAgentPhase =
    | { kind: 'idle' }
    | { kind: 'listing' }
    | { kind: 'configuring'; presetId: string; presetName: string }
    | { kind: 'applying'; presetName: string }
    | { kind: 'success'; presetName: string }
    | { kind: 'error'; message: string };

interface TransitionAgentState {
    phase: TransitionAgentPhase;
}

interface TransitionAgentActions {
    start(): void;
    pickPreset(presetId: string, presetName: string): void;
    setApplying(presetName: string): void;
    setSuccess(presetName: string): void;
    setError(message: string): void;
    backToList(): void;
    reset(): void;
}

const initial: TransitionAgentState = { phase: { kind: 'idle' } };

export const useTransitionAgentStore = create<TransitionAgentState & TransitionAgentActions>((set) => ({
    ...initial,
    start: () => set({ phase: { kind: 'listing' } }),
    pickPreset: (presetId, presetName) =>
        set({ phase: { kind: 'configuring', presetId, presetName } }),
    setApplying: (presetName) => set({ phase: { kind: 'applying', presetName } }),
    setSuccess: (presetName) => set({ phase: { kind: 'success', presetName } }),
    setError: (message) => set({ phase: { kind: 'error', message } }),
    backToList: () => set({ phase: { kind: 'listing' } }),
    reset: () => set(initial),
}));
