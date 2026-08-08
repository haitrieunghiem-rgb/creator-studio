import { getElementLocalTime } from "@v3/animation";
import { resolveOpacityAtTime } from "@v3/animation/values";
import { resolveTransformAtTime } from "@v3/rendering/animation-values";
import { getMediaBaseFitScale } from "@v3/rendering";
import type { VisualNodeParams } from "../nodes/visual-node";
import type { ResolvedVisualNodeState } from "../nodes/visual-node";
import type { ResolveContext } from "./types";
import {
	resolveCanvas2dEffectPasses,
	resolveEffectPassGroups,
} from "./resolve-effect-passes";

export function resolveVisualState({
	params,
	context,
	sourceWidth,
	sourceHeight,
}: {
	params: VisualNodeParams;
	context: ResolveContext;
	sourceWidth: number;
	sourceHeight: number;
}): ResolvedVisualNodeState | null {
	const clipTime = context.time - params.timeOffset;
	if (clipTime < 0 || clipTime >= params.duration) {
		return null;
	}

	const localTime = getElementLocalTime({
		timelineTime: context.time,
		elementStartTime: params.timeOffset,
		elementDuration: params.duration,
	});
	const transform = resolveTransformAtTime({
		baseTransform: params.transform,
		animations: params.animations,
		localTime,
	});
	const opacity = resolveOpacityAtTime({
		baseOpacity: params.opacity,
		animations: params.animations,
		localTime,
	});
	const baseFitScale = getMediaBaseFitScale({
		fit: params.contentFit ?? "contain",
		canvasWidth: context.renderer.width,
		canvasHeight: context.renderer.height,
		sourceWidth,
		sourceHeight,
	});
	const effectWidth = Math.round(
		Math.abs(sourceWidth * baseFitScale * transform.scaleX),
	);
	const effectHeight = Math.round(
		Math.abs(sourceHeight * baseFitScale * transform.scaleY),
	);

	return {
		localTime,
		transform,
		opacity,
		effectPasses: resolveEffectPassGroups({
			effects: params.effects,
			animations: params.animations,
			localTime,
			width: effectWidth,
			height: effectHeight,
		}),
		canvas2dPasses: resolveCanvas2dEffectPasses({
			effects: params.effects,
			animations: params.animations,
			localTime,
			width: effectWidth,
			height: effectHeight,
		}),
	};
}
