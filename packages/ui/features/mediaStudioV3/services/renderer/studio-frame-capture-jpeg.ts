const MAX_CAPTURE_EDGE = 1280;
const MAX_JPEG_BYTES = 2 * 1024 * 1024;
const JPEG_QUALITIES = [0.82, 0.68, 0.52] as const;

export function studioFrameCaptureSize(
	width: number,
	height: number,
): { width: number; height: number } {
	const scale = Math.min(1, MAX_CAPTURE_EDGE / Math.max(width, height));
	return {
		width: Math.max(1, Math.round(width * scale)),
		height: Math.max(1, Math.round(height * scale)),
	};
}

function encodeJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
	return new Promise((resolve, reject) => {
		canvas.toBlob((blob) => {
			if (blob) resolve(blob);
			else reject(new Error("Không encode được JPEG evidence"));
		}, "image/jpeg", quality);
	});
}

export async function encodeStudioFrameJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
	let lastSize = 0;
	for (const quality of JPEG_QUALITIES) {
		const blob = await encodeJpeg(canvas, quality);
		lastSize = blob.size;
		if (blob.size <= MAX_JPEG_BYTES) return blob;
	}
	throw new Error(
		`JPEG evidence vẫn vượt 2 MiB sau khi giảm quality (${lastSize} bytes)`,
	);
}
