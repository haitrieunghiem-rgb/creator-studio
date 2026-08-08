import type { EditorCore } from "@v3/core";
import type { ElementBounds } from "@v3/preview/element-bounds";
import type { ParamValues } from "@v3/params";
import type {
	SceneTracks,
	TrackType,
	TimelineTrack,
	TimelineElement,
	RetimeConfig,
} from "@v3/timeline";
import { TimelineDragSource } from "@v3/timeline/drag-source";
import type {
	AnimationPath,
	AnimationInterpolation,
	ScalarCurveKeyframePatch,
} from "@v3/animation/types";
import type { ParamValue } from "@v3/params";
import type { InsertElementParams } from "@v3/commands/timeline/element/insert-element";
import type {
	PlannedElementMove,
	PlannedTrackCreation,
} from "@v3/timeline/group-move";
import type { MediaTime } from "@v3/wasm";
import {
	execAddClipEffect,
	execRemoveClipEffect,
	execRemoveMask,
	execDeleteFreeformPathMaskPoints,
	execInsertFreeformPathMaskPoint,
	execUpdateClipEffectParams,
	execToggleClipEffect,
	execToggleMaskInverted,
	execReorderClipEffects,
} from "./timelineManager/clip-effect-helpers";
import { execDuplicateElements } from "./timelineManager/clipboard";
import {
	execUpsertKeyframes,
	execRemoveKeyframes,
	execRetimeKeyframe,
	execUpdateKeyframeCurves,
	execUpsertEffectParamKeyframe,
	execRemoveEffectParamKeyframe,
} from "./timelineManager/playhead";
import {
	clearPreviewState,
	execCommitPreview,
	execDiscardPreview,
	execPreviewElements,
	getPreviewTracks,
	isPreviewActive,
	type PreviewOverlayState,
} from "./timelineManager/preview-ops";
import {
	execToggleElementsMuted,
	execToggleElementsVisibility,
} from "./timelineManager/selection";
import { getTrackById as lookupTrackById } from "./timelineManager/shared";
import {
	execAddTrack,
	execDeleteElements,
	execInsertElement,
	execMoveElements,
	execRemoveTrack,
	execSplitElements,
	execToggleSourceAudioSeparation,
	execToggleTrackMute,
	execToggleTrackVisibility,
	execUpdateElementRetime,
	execUpdateElementTrim,
	execUpdateElements,
	execUpdateTracks,
	getElementsWithTracks,
	getLastFrameTime,
	getTotalDuration,
} from "./timelineManager/track-ops";

export class TimelineManager {
	private listeners = new Set<() => void>();
	private _version = 0;
	private previewState: PreviewOverlayState = {
		previewOverlay: new Map<string, Partial<TimelineElement>>(),
		previewTracks: null,
	};
	public readonly dragSource = new TimelineDragSource();

	constructor(private editor: EditorCore) {}

	addTrack({ type, index }: { type: TrackType; index?: number }): string {
		return execAddTrack(this.editor, { type, index });
	}

	removeTrack({ trackId }: { trackId: string }): void {
		execRemoveTrack(this.editor, { trackId });
	}

	insertElement(params: InsertElementParams): void {
		execInsertElement(this.editor, params);
	}

	updateElementTrim(
		args: Parameters<typeof execUpdateElementTrim>[2],
	): void {
		execUpdateElementTrim(this.editor, this.updateElements.bind(this), args);
	}

	updateElementRetime(
		args: Parameters<typeof execUpdateElementRetime>[1],
	): void {
		execUpdateElementRetime(this.updateElements.bind(this), args);
	}

	moveElements(args: Parameters<typeof execMoveElements>[1]): void {
		execMoveElements(this.editor, args);
	}

	toggleTrackMute({ trackId }: { trackId: string }): void {
		execToggleTrackMute(this.editor, { trackId });
	}

	toggleTrackVisibility({ trackId }: { trackId: string }): void {
		execToggleTrackVisibility(this.editor, { trackId });
	}

	splitElements(
		args: Parameters<typeof execSplitElements>[1],
	): { trackId: string; elementId: string }[] {
		return execSplitElements(this.editor, args);
	}

	getTotalDuration(): MediaTime {
		return getTotalDuration(this.editor);
	}

	getLastFrameTime(): MediaTime {
		return getLastFrameTime(this.editor);
	}

	getTrackById({ trackId }: { trackId: string }): TimelineTrack | null {
		return lookupTrackById({ editor: this.editor, trackId });
	}

	getElementsWithTracks({
		elements,
	}: {
		elements: { trackId: string; elementId: string }[];
	}): Array<{ track: TimelineTrack; element: TimelineElement }> {
		return getElementsWithTracks({
			getTrackById: this.getTrackById.bind(this),
			elements,
		});
	}

	deleteElements(args: Parameters<typeof execDeleteElements>[1]): void {
		execDeleteElements(this.editor, args);
	}

	toggleSourceAudioSeparation(
		args: Parameters<typeof execToggleSourceAudioSeparation>[1],
	): void {
		execToggleSourceAudioSeparation(this.editor, args);
	}

	updateElements(args: Parameters<typeof execUpdateElements>[1]): void {
		execUpdateElements(this.editor, args);
	}

	addClipEffect(
		args: Parameters<typeof execAddClipEffect>[1],
	): string {
		return execAddClipEffect(this.editor, args);
	}

	removeClipEffect(args: Parameters<typeof execRemoveClipEffect>[1]): void {
		execRemoveClipEffect(this.editor, args);
	}

	removeMask(args: Parameters<typeof execRemoveMask>[1]): void {
		execRemoveMask(this.editor, args);
	}

	deleteFreeformPathMaskPoints(
		args: Parameters<typeof execDeleteFreeformPathMaskPoints>[1],
	): void {
		execDeleteFreeformPathMaskPoints(this.editor, args);
	}

	insertFreeformPathMaskPoint(
		args: Parameters<typeof execInsertFreeformPathMaskPoint>[1],
	): void {
		execInsertFreeformPathMaskPoint(this.editor, args);
	}

	updateClipEffectParams(
		args: Parameters<typeof execUpdateClipEffectParams>[1],
	): void {
		execUpdateClipEffectParams(this.editor, args);
	}

	toggleClipEffect(args: Parameters<typeof execToggleClipEffect>[1]): void {
		execToggleClipEffect(this.editor, args);
	}

	toggleMaskInverted(args: Parameters<typeof execToggleMaskInverted>[1]): void {
		execToggleMaskInverted(this.editor, args);
	}

	reorderClipEffects(args: Parameters<typeof execReorderClipEffects>[1]): void {
		execReorderClipEffects(this.editor, args);
	}

	upsertKeyframes(args: Parameters<typeof execUpsertKeyframes>[1]): void {
		execUpsertKeyframes(this.editor, args);
	}

	removeKeyframes(args: Parameters<typeof execRemoveKeyframes>[1]): void {
		execRemoveKeyframes(this.editor, args);
	}

	retimeKeyframe(args: Parameters<typeof execRetimeKeyframe>[1]): void {
		execRetimeKeyframe(this.editor, args);
	}

	updateKeyframeCurves(
		args: Parameters<typeof execUpdateKeyframeCurves>[1],
	): void {
		execUpdateKeyframeCurves(this.editor, args);
	}

	upsertEffectParamKeyframe(
		args: Parameters<typeof execUpsertEffectParamKeyframe>[1],
	): void {
		execUpsertEffectParamKeyframe(this.editor, args);
	}

	removeEffectParamKeyframe(
		args: Parameters<typeof execRemoveEffectParamKeyframe>[1],
	): void {
		execRemoveEffectParamKeyframe(this.editor, args);
	}

	isPreviewActive(): boolean {
		return isPreviewActive(this.previewState);
	}

	previewElements(
		args: Parameters<typeof execPreviewElements>[3],
	): void {
		execPreviewElements(
			this.editor,
			this.previewState,
			this.notify.bind(this),
			args,
		);
	}

	commitPreview(): void {
		execCommitPreview(
			this.editor,
			this.previewState,
			this.updateTracks.bind(this),
		);
	}

	discardPreview(): void {
		execDiscardPreview(this.previewState, this.notify.bind(this));
	}

	duplicateElements(
		args: Parameters<typeof execDuplicateElements>[1],
	): { trackId: string; elementId: string }[] {
		return execDuplicateElements(this.editor, args);
	}

	toggleElementsVisibility(
		args: Parameters<typeof execToggleElementsVisibility>[2],
	): void {
		execToggleElementsVisibility(
			this.updateElements.bind(this),
			this.editor,
			args,
		);
	}

	toggleElementsMuted(
		args: Parameters<typeof execToggleElementsMuted>[2],
	): void {
		execToggleElementsMuted(this.updateElements.bind(this), this.editor, args);
	}

	getPreviewTracks(): SceneTracks | null {
		return getPreviewTracks(this.editor, this.previewState);
	}

	subscribe(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	getVersion(): number {
		return this._version;
	}

	updateTracks(newTracks: SceneTracks): void {
		execUpdateTracks(this.editor, {
			newTracks,
			clearPreview: () => clearPreviewState(this.previewState),
			notify: this.notify.bind(this),
		});
	}

	private notify(): void {
		++this._version;
		this.editor.bumpGlobalVersion();
		this.listeners.forEach((fn) => {
			fn();
		});
	}
}
