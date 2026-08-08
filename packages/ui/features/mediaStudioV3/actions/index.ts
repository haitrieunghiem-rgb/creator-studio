export * from "./definitions";
export * from "./types";
export * from "./registry";

import { ACTIONS } from "./definitions";
import type { TActionWithOptionalArgs } from "./types";

const ACTIONS_REQUIRING_ARGS = new Set<string>([
	"remove-media-asset",
	"remove-media-assets",
]);

export function isActionWithOptionalArgs(value: unknown): value is TActionWithOptionalArgs {
	return (
		typeof value === "string" &&
		Object.prototype.hasOwnProperty.call(ACTIONS, value) &&
		!ACTIONS_REQUIRING_ARGS.has(value)
	);
}
