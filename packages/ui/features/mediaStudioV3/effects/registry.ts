import { DefinitionRegistry } from "@v3/params/registry";
import type { EffectDefinition } from "@v3/effects/types";

export class EffectsRegistry extends DefinitionRegistry<string, EffectDefinition> {
	constructor() {
		super("effect");
	}
}

export const effectsRegistry = new EffectsRegistry();
