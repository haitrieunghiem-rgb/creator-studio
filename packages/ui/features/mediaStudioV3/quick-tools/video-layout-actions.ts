import {
	AddTrackCommand,
	BatchCommand,
	MoveElementCommand,
	UpdateElementsCommand,
} from "@v3/commands";
import type { EditorCore } from "@v3/core";
import type { VideoElement } from "@v3/timeline";
import { buildVideoLayoutPlan, type VideoLayoutPreset } from "./video-layout-model";

const REQUIRED_CLIPS: Record<VideoLayoutPreset, number> = {
	"split-fill": 2,
	"split-fit": 2,
	"split-reverse": 2,
	stack: 2,
	"pip-top-right": 2,
	"pip-bottom-right": 2,
	"grid-3": 3,
	"grid-4": 4,
};

export function applyVideoLayout({
	editor,
	preset,
}: {
	editor: EditorCore;
	preset: VideoLayoutPreset;
}): { ok: true } | { ok: false; reason: string } {
	const selected = editor.selection.getSelectedElements();
	const required = REQUIRED_CLIPS[preset];
	if (selected.length !== required) {
		return { ok: false, reason: `Bố cục này cần chọn đúng ${required} clip video trên timeline.` };
	}
	const rawEntries = editor.timeline.getElementsWithTracks({ elements: selected });
	if (
		rawEntries.length !== required ||
		rawEntries.some(({ track, element }) => track.type !== "video" || element.type !== "video")
	) {
		return { ok: false, reason: `Bố cục này cần chọn đúng ${required} clip video trên timeline.` };
	}
	const project = editor.project.getActiveOrNull();
	if (!project) return { ok: false, reason: "Chưa có project Studio đang mở." };
	const addTracks = Array.from({ length: required - 1 }, () => new AddTrackCommand({ type: "video" }));
	const plan = buildVideoLayoutPlan({
		preset,
		entries: rawEntries.map(({ track, element }) => ({
			trackId: track.id,
			element: element as VideoElement,
		})),
		mediaAssets: editor.media.getAssets(),
		canvasSize: project.settings.canvasSize,
		targetTrackIds: addTracks.map((command) => command.getTrackId()),
		gap: preset.startsWith("pip-") ? 0 : 12,
		borderWidth: preset.startsWith("pip-") ? 5 : 0,
	});
	if (!plan.ok) return plan;
	editor.command.execute({
		command: new BatchCommand([
			...addTracks,
			new MoveElementCommand({ moves: plan.moves }),
			new UpdateElementsCommand({ updates: plan.updates }),
		]),
	});
	return { ok: true };
}
