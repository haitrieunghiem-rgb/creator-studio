/**
 * Pure helpers for keyframe operations.
 * Extracted from TimelineManager to keep the class file smaller.
 * No `this` usage — all state is passed as explicit arguments.
 */
import type { AnimationPath } from "@v3/animation/types";
import type { ParamValue } from "@v3/params";
import type { TimelineElement } from "@v3/timeline";
import type { MediaTime } from "@v3/wasm";
import {
	getElementLocalTime,
	resolveAnimationPathValueAtTime,
} from "@v3/animation";
import { resolveAnimationTarget } from "@v3/timeline/animation-targets";

/**
 * Pre-samples the animated value at the given playhead time for each
 * (element, propertyPath) pair. Used by removeKeyframes so that deleting
 * all keyframes on a property preserves "what you see is what you get".
 *
 * @param keyframes  - list of keyframes about to be removed
 * @param playheadTime - current playback position
 * @param getElement - look up a TimelineElement by (trackId, elementId)
 * @returns a Map keyed by `"${elementId}:${propertyPath}"` → sampled value or null
 */
export function buildValueAtPlayheadMap(
	keyframes: Array<{
		trackId: string;
		elementId: string;
		propertyPath: AnimationPath;
	}>,
	playheadTime: MediaTime,
	getElement: (ref: {
		trackId: string;
		elementId: string;
	}) => TimelineElement | undefined,
): Map<string, ParamValue | null> {
	const valueAtPlayheadMap = new Map<string, ParamValue | null>();

	for (const { trackId, elementId, propertyPath } of keyframes) {
		const key = `${elementId}:${propertyPath}`;
		if (valueAtPlayheadMap.has(key)) {
			continue;
		}

		const element = getElement({ trackId, elementId });
		if (!element) {
			valueAtPlayheadMap.set(key, null);
			continue;
		}

		const localTime = getElementLocalTime({
			timelineTime: playheadTime,
			elementStartTime: element.startTime,
			elementDuration: element.duration,
		});

		const target = resolveAnimationTarget({ element, path: propertyPath });
		const baseValue = target?.getBaseValue() ?? null;
		if (baseValue === null) {
			valueAtPlayheadMap.set(key, null);
			continue;
		}

		const value = resolveAnimationPathValueAtTime({
			animations: element.animations,
			propertyPath,
			localTime,
			fallbackValue: baseValue,
		});
		valueAtPlayheadMap.set(key, value);
	}

	return valueAtPlayheadMap;
}
