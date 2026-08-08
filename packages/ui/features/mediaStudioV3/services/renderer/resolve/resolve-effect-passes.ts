import { resolveEffectParamsAtTime } from "@v3/animation/effect-param-channel";
import {
	effectsRegistry,
	resolveCanvas2dPasses,
	resolveEffectPasses,
} from "@v3/effects";
import type { Canvas2dPass, Effect, EffectPass } from "@v3/effects/types";
import type { VisualNodeParams } from "../nodes/visual-node";

export function resolveEffectPassGroups({
	effects,
	animations,
	localTime,
	width,
	height,
}: {
	effects: Effect[] | undefined;
	animations: VisualNodeParams["animations"];
	localTime: number;
	width: number;
	height: number;
}): EffectPass[][] {
	return (effects ?? [])
		.filter((effect) => effect.enabled)
		.map((effect) => {
			if (!effectsRegistry.has(effect.type)) {
				console.warn(`[resolve] Unknown effect type on clip: ${effect.type}`);
				return [];
			}
			const resolvedParams = resolveEffectParamsAtTime({
				effectId: effect.id,
				params: effect.params,
				animations,
				localTime,
			});
			const definition = effectsRegistry.get(effect.type);
			return resolveEffectPasses({
				definition,
				effectParams: resolvedParams,
				width,
				height,
			});
		})
		.filter((passes) => passes.length > 0);
}

export function resolveCanvas2dEffectPasses({
	effects,
	animations,
	localTime,
	width,
	height,
}: {
	effects: Effect[] | undefined;
	animations: VisualNodeParams["animations"];
	localTime: number;
	width: number;
	height: number;
}): Canvas2dPass[] {
	const out: Canvas2dPass[] = [];
	for (const effect of effects ?? []) {
		if (!effect.enabled) continue;
		const resolvedParams = resolveEffectParamsAtTime({
			effectId: effect.id,
			params: effect.params,
			animations,
			localTime,
		});
		const definition = effectsRegistry.get(effect.type);
		const passes = resolveCanvas2dPasses({
			definition,
			effectParams: resolvedParams,
			width,
			height,
		});
		for (const pass of passes) out.push(pass);
	}
	return out;
}
