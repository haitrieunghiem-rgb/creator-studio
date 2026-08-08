import type { Transform } from "@v3/rendering";
import type { ParamValue } from "@v3/params";
import {
	addMediaTime,
	mediaTimeFromSeconds,
	mediaTimeToSeconds,
	type MediaTime,
	ZERO_MEDIA_TIME,
} from "@v3/wasm";
import type { QuickPoint } from "./quick-tool-model";

export interface QuickMotionKeyframe {
	propertyPath: "transform.positionX" | "transform.positionY" | "transform.scaleX" | "transform.scaleY";
	time: MediaTime;
	value: ParamValue;
	interpolation: "linear";
}

function pair({
	propertyPath,
	start,
	end,
	startTime,
	durationSec,
}: {
	propertyPath: QuickMotionKeyframe["propertyPath"];
	start: number;
	end: number;
	startTime: MediaTime;
	durationSec: number;
}): QuickMotionKeyframe[] {
	return [
		{ propertyPath, time: startTime, value: start, interpolation: "linear" },
		{
			propertyPath,
			time: addMediaTime({ a: startTime, b: mediaTimeFromSeconds({ seconds: durationSec }) }),
			value: end,
			interpolation: "linear",
		},
	];
}

export function buildMotionPathKeyframes({
	baseTransform,
	delta,
	localStartTime,
	availableDuration,
}: {
	baseTransform: Transform;
	delta: QuickPoint;
	localStartTime: MediaTime;
	availableDuration: MediaTime;
}): QuickMotionKeyframe[] {
	const durationSec = Math.min(3, mediaTimeToSeconds({ time: availableDuration }));
	if (durationSec < 0.2 || Math.hypot(delta.x, delta.y) < 4) return [];
	return [
		...pair({ propertyPath: "transform.positionX", start: baseTransform.position.x, end: baseTransform.position.x + delta.x, startTime: localStartTime, durationSec }),
		...pair({ propertyPath: "transform.positionY", start: baseTransform.position.y, end: baseTransform.position.y + delta.y, startTime: localStartTime, durationSec }),
	];
}

export function buildPanKeyframes({
	baseTransform,
	direction,
	canvasSize,
	duration,
}: {
	baseTransform: Transform;
	direction: "left-to-right" | "right-to-left";
	canvasSize: { width: number; height: number };
	duration: MediaTime;
}): QuickMotionKeyframe[] {
	const durationSec = mediaTimeToSeconds({ time: duration });
	if (durationSec < 0.2) return [];
	const travel = canvasSize.width * 0.1;
	const left = baseTransform.position.x - travel / 2;
	const right = baseTransform.position.x + travel / 2;
	const start = direction === "left-to-right" ? left : right;
	const end = direction === "left-to-right" ? right : left;
	return [
		...pair({ propertyPath: "transform.positionX", start, end, startTime: ZERO_MEDIA_TIME, durationSec }),
		...pair({ propertyPath: "transform.scaleX", start: baseTransform.scaleX * 1.08, end: baseTransform.scaleX * 1.08, startTime: ZERO_MEDIA_TIME, durationSec }),
		...pair({ propertyPath: "transform.scaleY", start: baseTransform.scaleY * 1.08, end: baseTransform.scaleY * 1.08, startTime: ZERO_MEDIA_TIME, durationSec }),
	];
}
