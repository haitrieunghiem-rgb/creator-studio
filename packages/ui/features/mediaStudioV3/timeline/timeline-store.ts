/**
 * UI state for the timeline
 * For core logic, use EditorCore instead.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type TimelineChromeApi = {
	zoomLevel: number;
	minZoom: number;
	setZoomLevel: (opts: { zoom: number }) => void;
};

interface TimelineStore {
	snappingEnabled: boolean;
	toggleSnapping: () => void;
	rippleEditingEnabled: boolean;
	toggleRippleEditing: () => void;
	expandedElementIds: Set<string>;
	toggleElementExpanded: (elementId: string) => void;
	/** true = hàng transport (phát/timecode), false = hàng công cụ timeline */
	showPreviewBar: boolean;
	togglePreviewBar: () => void;
	timelineChrome: TimelineChromeApi | null;
	setTimelineChrome: (api: TimelineChromeApi | null) => void;
}

export const useTimelineStore = create<TimelineStore>()(
	persist(
		(set) => ({
			snappingEnabled: true,

			toggleSnapping: () => {
				set((state) => ({ snappingEnabled: !state.snappingEnabled }));
			},

			rippleEditingEnabled: false,

			toggleRippleEditing: () => {
				set((state) => ({
					rippleEditingEnabled: !state.rippleEditingEnabled,
				}));
			},

			expandedElementIds: new Set<string>(),

			toggleElementExpanded: (elementId) => {
				set((state) => {
					const next = new Set(state.expandedElementIds);
					if (next.has(elementId)) {
						next.delete(elementId);
					} else {
						next.add(elementId);
					}
					return { expandedElementIds: next };
				});
			},

			showPreviewBar: true,
			togglePreviewBar: () => set((s) => ({ showPreviewBar: !s.showPreviewBar })),
			timelineChrome: null,
			setTimelineChrome: (api) =>
				set((s) => {
					const prev = s.timelineChrome;
					if (
						prev === api ||
						(prev &&
							api &&
							prev.zoomLevel === api.zoomLevel &&
							prev.minZoom === api.minZoom &&
							prev.setZoomLevel === api.setZoomLevel)
					) {
						return s;
					}
					return { timelineChrome: api };
				}),
		}),
		{
			name: "timeline-store-v2",
			partialize: (state) => ({
				snappingEnabled: state.snappingEnabled,
				rippleEditingEnabled: state.rippleEditingEnabled,
				showPreviewBar: state.showPreviewBar,
			}),
		},
	),
);
