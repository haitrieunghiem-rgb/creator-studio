export function presentPreviewFrame({
	source,
	target,
	cssWidth,
	cssHeight,
	devicePixelRatio,
}: {
	source: HTMLCanvasElement;
	target: HTMLCanvasElement;
	cssWidth: number;
	cssHeight: number;
	devicePixelRatio: number;
}): void {
	const width = Math.max(
		1,
		Math.min(source.width, Math.round(cssWidth * devicePixelRatio)),
	);
	const height = Math.max(
		1,
		Math.min(source.height, Math.round(cssHeight * devicePixelRatio)),
	);
	if (target.width !== width) target.width = width;
	if (target.height !== height) target.height = height;

	const context = target.getContext("2d");
	if (!context) throw new Error("Không tạo được canvas trình bày Preview");
	context.clearRect(0, 0, width, height);
	context.imageSmoothingEnabled = true;
	context.imageSmoothingQuality = "high";
	context.drawImage(source, 0, 0, width, height);
}
