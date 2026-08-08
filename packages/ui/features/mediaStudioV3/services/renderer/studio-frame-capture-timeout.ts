export const STUDIO_PREVIEW_IDLE_TIMEOUT_MS = 10_000;
export const STUDIO_VIDEO_PREWARM_TIMEOUT_MS = 30_000;

export async function withStudioFrameCaptureTimeout<T>(
	operation: Promise<T>,
	timeoutMs: number,
	label: string,
): Promise<T> {
	let timeoutId: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<never>((_, reject) => {
		timeoutId = setTimeout(() => {
			reject(new Error(`${label} quá ${timeoutMs}ms`));
		}, timeoutMs);
	});
	try {
		return await Promise.race([operation, timeout]);
	} finally {
		if (timeoutId !== undefined) clearTimeout(timeoutId);
	}
}
