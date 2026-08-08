export type StillImageFormat = "png" | "jpeg" | "webp";

export type StillImageExportOptions = {
	format: StillImageFormat;
	quality?: number;
	scale?: 1 | 2 | 3;
	transparentBackground?: boolean;
};

export function getStillImageMimeType(format: StillImageFormat): string {
	if (format === "jpeg") return "image/jpeg";
	if (format === "webp") return "image/webp";
	return "image/png";
}

export function getStillImageExtension(format: StillImageFormat): string {
	return format === "jpeg" ? ".jpg" : `.${format}`;
}
