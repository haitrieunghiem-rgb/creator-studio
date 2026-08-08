/**
 * Standalone command-dispatch helpers for clip-effect and mask operations.
 * Each function takes `editor` explicitly — no `this`.
 * The TimelineManager methods delegate to these to keep the class smaller.
 */
import type { EditorCore } from "@v3/core";
import type { ParamValues } from "@v3/params";
import type { ElementBounds } from "@v3/preview/element-bounds";
import {
	AddClipEffectCommand,
	DeleteFreeformPathMaskPointsCommand,
	InsertFreeformPathMaskPointCommand,
	RemoveClipEffectCommand,
	RemoveMaskCommand,
	ReorderClipEffectsCommand,
	ToggleClipEffectCommand,
	ToggleMaskInvertedCommand,
	UpdateClipEffectParamsCommand,
} from "@v3/commands/timeline";

export function execAddClipEffect(
	editor: EditorCore,
	{
		trackId,
		elementId,
		effectType,
	}: { trackId: string; elementId: string; effectType: string },
): string {
	const command = new AddClipEffectCommand({ trackId, elementId, effectType });
	editor.command.execute({ command });
	return command.getEffectId() ?? "";
}

export function execRemoveClipEffect(
	editor: EditorCore,
	{
		trackId,
		elementId,
		effectId,
	}: { trackId: string; elementId: string; effectId: string },
): void {
	const command = new RemoveClipEffectCommand({ trackId, elementId, effectId });
	editor.command.execute({ command });
}

export function execRemoveMask(
	editor: EditorCore,
	{
		trackId,
		elementId,
		maskId,
	}: { trackId: string; elementId: string; maskId: string },
): void {
	const command = new RemoveMaskCommand({ trackId, elementId, maskId });
	editor.command.execute({ command });
}

export function execDeleteFreeformPathMaskPoints(
	editor: EditorCore,
	{
		trackId,
		elementId,
		maskId,
		pointIds,
	}: {
		trackId: string;
		elementId: string;
		maskId: string;
		pointIds: string[];
	},
): void {
	if (pointIds.length === 0) {
		return;
	}
	const command = new DeleteFreeformPathMaskPointsCommand({
		trackId,
		elementId,
		maskId,
		pointIds,
	});
	editor.command.execute({ command });
}

export function execInsertFreeformPathMaskPoint(
	editor: EditorCore,
	{
		trackId,
		elementId,
		maskId,
		segmentIndex,
		canvasPoint,
		bounds,
	}: {
		trackId: string;
		elementId: string;
		maskId: string;
		segmentIndex: number;
		canvasPoint: { x: number; y: number };
		bounds: ElementBounds;
	},
): void {
	const command = new InsertFreeformPathMaskPointCommand({
		trackId,
		elementId,
		maskId,
		segmentIndex,
		canvasPoint,
		bounds,
	});
	editor.command.execute({ command });
}

export function execUpdateClipEffectParams(
	editor: EditorCore,
	{
		trackId,
		elementId,
		effectId,
		params,
		pushHistory = true,
	}: {
		trackId: string;
		elementId: string;
		effectId: string;
		params: Partial<ParamValues>;
		pushHistory?: boolean;
	},
): void {
	const command = new UpdateClipEffectParamsCommand({
		trackId,
		elementId,
		effectId,
		params,
	});
	if (pushHistory) {
		editor.command.execute({ command });
	} else {
		command.execute();
	}
}

export function execToggleClipEffect(
	editor: EditorCore,
	{
		trackId,
		elementId,
		effectId,
	}: { trackId: string; elementId: string; effectId: string },
): void {
	const command = new ToggleClipEffectCommand({ trackId, elementId, effectId });
	editor.command.execute({ command });
}

export function execToggleMaskInverted(
	editor: EditorCore,
	{
		trackId,
		elementId,
		maskId,
	}: { trackId: string; elementId: string; maskId: string },
): void {
	const command = new ToggleMaskInvertedCommand({ trackId, elementId, maskId });
	editor.command.execute({ command });
}

export function execReorderClipEffects(
	editor: EditorCore,
	{
		trackId,
		elementId,
		fromIndex,
		toIndex,
	}: {
		trackId: string;
		elementId: string;
		fromIndex: number;
		toIndex: number;
	},
): void {
	const command = new ReorderClipEffectsCommand({
		trackId,
		elementId,
		fromIndex,
		toIndex,
	});
	editor.command.execute({ command });
}
