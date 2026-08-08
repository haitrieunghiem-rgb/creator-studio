import { effectsRegistry } from "../registry";
import { blurEffectDefinition } from "./blur";
import { colorEffectDefinitions } from "./color";
import { stylizeEffectDefinitions } from "./stylize";
import { lutEffectDefinitions } from "./luts";
import { glitchEffectDefinitions } from "./glitch";
import { lightEffectDefinitions } from "./light";
import { distortEffectDefinitions } from "./distort";
import { artisticEffectDefinitions } from "./artistic";
import { removeBgEffectDefinition } from "./removeBg";
import { advancedColorEffectDefinitions } from "./color-advanced";

const defaultEffects = [
	removeBgEffectDefinition,
	blurEffectDefinition,
	...colorEffectDefinitions,
	...advancedColorEffectDefinitions,
	...stylizeEffectDefinitions,
	...lutEffectDefinitions,
	...glitchEffectDefinitions,
	...lightEffectDefinitions,
	...distortEffectDefinitions,
	...artisticEffectDefinitions,
];

export function registerDefaultEffects(): void {
	for (const definition of defaultEffects) {
		if (effectsRegistry.has(definition.type)) {
			continue;
		}
		effectsRegistry.register({
			key: definition.type,
			definition,
		});
	}
}
