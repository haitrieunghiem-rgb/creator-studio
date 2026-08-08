/**
 * Barrel — public API giữ nguyên.
 * Data thuần (§11 miễn trừ) → registryData; core class → registryCore; lookup → registryLookup.
 */
export type { ElementParamDefinition } from "./registryCore";

export {
	buildDefaultParamValues,
	DefinitionRegistry,
} from "./registryCore";

export {
	getElementParams,
	getBuiltInElementParams,
	getElementParam,
	readElementParamValue,
	writeElementParamValue,
	buildElementParamValues,
} from "./registryLookup";

export { elementParamRegistry } from "./registryData";
