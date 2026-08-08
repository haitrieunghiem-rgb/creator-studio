import type { FrameRate } from "opencut-wasm";

export const DEFAULT_FPS: FrameRate = { numerator: 30, denominator: 1 };

export function capPreviewFrameRate(rate: FrameRate): FrameRate {
	return rate.numerator / rate.denominator > 30 ? DEFAULT_FPS : rate;
}
