/**
 * Lõi compositing THUẦN cho effect "Tách phông nền" — tách khỏi MediaPipe để
 * test xác định được (cho mask giả → kiểm pixel ra). KHÔNG import gì browser/AI.
 *
 * `fg[i]` = P(foreground) ∈ [0,1] của pixel i. Dựng alpha mềm bằng smoothstep
 * quanh `center` với nửa-bề-rộng `softHalf`, rồi ghép theo `mode`.
 */
export type RemoveBgMode = "transparent" | "blur" | "color";

export interface CompositeRemoveBgParams {
	/** Buffer RGBA của khung (bị SỬA TẠI CHỖ). */
	data: Uint8ClampedArray;
	/** Bản đồ foreground 0..1, độ dài width*height. */
	fg: Float32Array;
	width: number;
	height: number;
	mode: RemoveBgMode;
	/** Tâm ngưỡng tách ∈ [0,1]. */
	center: number;
	/** Nửa bề rộng dải mềm viền (>0). */
	softHalf: number;
	/** Đảo vùng giữ (giữ nền thay vì chủ thể). */
	invert: boolean;
	/** Màu nền cho mode "color". */
	bgColor: { r: number; g: number; b: number };
	/** Bản RGBA đã làm mờ (mode "blur"); null → bỏ qua ghép mờ. */
	blurData: Uint8ClampedArray | null;
}

export function smoothstep({
	edge0,
	edge1,
	x,
}: {
	edge0: number;
	edge1: number;
	x: number;
}): number {
	if (edge1 <= edge0) return x < edge0 ? 0 : 1;
	let t = (x - edge0) / (edge1 - edge0);
	if (t < 0) t = 0;
	else if (t > 1) t = 1;
	return t * t * (3 - 2 * t);
}

/** alpha giữ-chủ-thể của 1 pixel theo confidence + ngưỡng + đảo. */
export function foregroundAlpha({
	confidence,
	center,
	softHalf,
	invert,
}: {
	confidence: number;
	center: number;
	softHalf: number;
	invert: boolean;
}): number {
	const a = smoothstep({
		edge0: center - softHalf,
		edge1: center + softHalf,
		x: confidence,
	});
	return invert ? 1 - a : a;
}

export function compositeRemoveBg(params: CompositeRemoveBgParams): void {
	const {
		data,
		fg,
		width,
		height,
		mode,
		center,
		softHalf,
		invert,
		bgColor,
		blurData,
	} = params;
	const count = Math.min(width * height, fg.length);
	for (let i = 0; i < count; i++) {
		const a = foregroundAlpha({
			confidence: fg[i],
			center,
			softHalf,
			invert,
		});
		const o = i * 4;
		if (mode === "transparent") {
			data[o + 3] = Math.round(data[o + 3] * a);
			continue;
		}
		const inv = 1 - a;
		if (mode === "color") {
			data[o] = Math.round(data[o] * a + bgColor.r * inv);
			data[o + 1] = Math.round(data[o + 1] * a + bgColor.g * inv);
			data[o + 2] = Math.round(data[o + 2] * a + bgColor.b * inv);
			data[o + 3] = 255;
			continue;
		}
		// mode === "blur"
		if (blurData) {
			data[o] = Math.round(data[o] * a + blurData[o] * inv);
			data[o + 1] = Math.round(data[o + 1] * a + blurData[o + 1] * inv);
			data[o + 2] = Math.round(data[o + 2] * a + blurData[o + 2] * inv);
		}
	}
}
