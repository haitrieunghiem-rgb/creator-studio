import { generateUUID } from "@v3/utils/id";
import { buildDefaultParamValues } from "@v3/params/registry";
import { effectsRegistry } from "./registry";
import type { ParamValues } from "@v3/params";
import type {
	Canvas2dPass,
	Effect,
	EffectDefinition,
	EffectPass,
} from "@v3/effects/types";
import { VISUAL_ELEMENT_TYPES } from "@v3/timeline";

export { effectsRegistry } from "./registry";
export { registerDefaultEffects } from "./definitions";

export function resolveEffectPasses({
	definition,
	effectParams,
	width,
	height,
}: {
	definition: EffectDefinition;
	effectParams: ParamValues;
	width: number;
	height: number;
}): EffectPass[] {
	if (!definition.renderer) return [];
	if (definition.renderer.buildPasses) {
		return definition.renderer.buildPasses({ effectParams, width, height });
	}
	return definition.renderer.passes.map((pass) => ({
		shader: pass.shader,
		uniforms: pass.uniforms({ effectParams, width, height }),
	}));
}

export function resolveCanvas2dPasses({
	definition,
	effectParams,
	width,
	height,
}: {
	definition: EffectDefinition;
	effectParams: ParamValues;
	width: number;
	height: number;
}): Canvas2dPass[] {
	if (!definition.canvas2d) return [];
	return definition.canvas2d.buildPasses({ effectParams, width, height });
}

export const EFFECT_TARGET_ELEMENT_TYPES = VISUAL_ELEMENT_TYPES;

export function buildDefaultEffectInstance({
	effectType,
}: {
	effectType: string;
}): Effect {
	const definition = effectsRegistry.get(effectType);
	const params: ParamValues = buildDefaultParamValues(definition.params);

	return {
		id: generateUUID(),
		type: effectType,
		params,
		enabled: true,
	};
}
