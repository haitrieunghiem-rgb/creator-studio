/**
 * Keyframe operations (playhead-aware sampling on delete).
 */
import type { EditorCore } from "@v3/core";
import type {
	AnimationPath,
	AnimationInterpolation,
	ScalarCurveKeyframePatch,
} from "@v3/animation/types";
import type { ParamValue } from "@v3/params";
import { BatchCommand } from "@v3/commands";
import {
	UpsertKeyframeCommand,
	RemoveKeyframeCommand,
	RetimeKeyframeCommand,
	UpdateScalarKeyframeCurveCommand,
	UpsertEffectParamKeyframeCommand,
	RemoveEffectParamKeyframeCommand,
} from "@v3/commands/timeline";
import type { MediaTime } from "@v3/wasm";
import { buildValueAtPlayheadMap } from "./keyframe-helpers";
import { getElementByRef } from "./shared";

export function execUpsertKeyframes(
	editor: EditorCore,
	{
		keyframes,
	}: {
		keyframes: Array<{
			trackId: string;
			elementId: string;
			propertyPath: AnimationPath;
			time: MediaTime;
			value: ParamValue;
			interpolation?: AnimationInterpolation;
			keyframeId?: string;
		}>;
	},
): void {
	if (keyframes.length === 0) {
		return;
	}

	const commands = keyframes.map(
		({
			trackId,
			elementId,
			propertyPath,
			time,
			value,
			interpolation,
			keyframeId,
		}) =>
			new UpsertKeyframeCommand({
				trackId,
				elementId,
				propertyPath,
				time,
				value,
				interpolation,
				keyframeId,
			}),
	);
	const command =
		commands.length === 1 ? commands[0] : new BatchCommand(commands);
	editor.command.execute({ command });
}

export function execRemoveKeyframes(
	editor: EditorCore,
	{
		keyframes,
	}: {
		keyframes: Array<{
			trackId: string;
			elementId: string;
			propertyPath: AnimationPath;
			keyframeId: string;
		}>;
	},
): void {
	if (keyframes.length === 0) {
		return;
	}

	const playheadTime = editor.playback.getCurrentTime();
	const valueAtPlayheadMap = buildValueAtPlayheadMap(
		keyframes,
		playheadTime,
		(ref) => getElementByRef({ editor, ...ref }),
	);

	const commands = keyframes.map(
		({ trackId, elementId, propertyPath, keyframeId }) =>
			new RemoveKeyframeCommand({
				trackId,
				elementId,
				propertyPath,
				keyframeId,
				valueAtPlayhead:
					valueAtPlayheadMap.get(`${elementId}:${propertyPath}`) ?? null,
			}),
	);
	const command =
		commands.length === 1 ? commands[0] : new BatchCommand(commands);
	editor.command.execute({ command });
}

export function execRetimeKeyframe(
	editor: EditorCore,
	{
		trackId,
		elementId,
		propertyPath,
		keyframeId,
		time,
	}: {
		trackId: string;
		elementId: string;
		propertyPath: AnimationPath;
		keyframeId: string;
		time: MediaTime;
	},
): void {
	const command = new RetimeKeyframeCommand({
		trackId,
		elementId,
		propertyPath,
		keyframeId,
		nextTime: time,
	});
	editor.command.execute({ command });
}

export function execUpdateKeyframeCurves(
	editor: EditorCore,
	{
		keyframes,
	}: {
		keyframes: Array<{
			trackId: string;
			elementId: string;
			propertyPath: AnimationPath;
			componentKey: string;
			keyframeId: string;
			patch: ScalarCurveKeyframePatch;
		}>;
	},
): void {
	if (keyframes.length === 0) {
		return;
	}

	const commands = keyframes.map(
		({ trackId, elementId, propertyPath, componentKey, keyframeId, patch }) =>
			new UpdateScalarKeyframeCurveCommand({
				trackId,
				elementId,
				propertyPath,
				componentKey,
				keyframeId,
				patch,
			}),
	);
	const command =
		commands.length === 1 ? commands[0] : new BatchCommand(commands);
	editor.command.execute({ command });
}

export function execUpsertEffectParamKeyframe(
	editor: EditorCore,
	{
		trackId,
		elementId,
		effectId,
		paramKey,
		time,
		value,
		interpolation,
		keyframeId,
	}: {
		trackId: string;
		elementId: string;
		effectId: string;
		paramKey: string;
		time: MediaTime;
		value: number;
		interpolation?: "linear" | "hold";
		keyframeId?: string;
	},
): void {
	const command = new UpsertEffectParamKeyframeCommand({
		trackId,
		elementId,
		effectId,
		paramKey,
		time,
		value,
		interpolation,
		keyframeId,
	});
	editor.command.execute({ command });
}

export function execRemoveEffectParamKeyframe(
	editor: EditorCore,
	{
		trackId,
		elementId,
		effectId,
		paramKey,
		keyframeId,
	}: {
		trackId: string;
		elementId: string;
		effectId: string;
		paramKey: string;
		keyframeId: string;
	},
): void {
	const command = new RemoveEffectParamKeyframeCommand({
		trackId,
		elementId,
		effectId,
		paramKey,
		keyframeId,
	});
	editor.command.execute({ command });
}
