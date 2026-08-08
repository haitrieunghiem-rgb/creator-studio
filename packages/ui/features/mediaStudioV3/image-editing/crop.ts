import type { ParamValues } from "@v3/params";

export type ImageCrop = {
	left: number;
	top: number;
	right: number;
	bottom: number;
};

export const FULL_IMAGE_CROP: ImageCrop = {
	left: 0,
	top: 0,
	right: 1,
	bottom: 1,
};

const MIN_CROP_SPAN = 0.01;

function finiteNumber(value: unknown, fallback: number): number {
	return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function clamp01(value: number): number {
	return Math.min(1, Math.max(0, value));
}

export function normalizeImageCrop(crop: ImageCrop): ImageCrop {
	const normalized = {
		left: clamp01(finiteNumber(crop.left, 0)),
		top: clamp01(finiteNumber(crop.top, 0)),
		right: clamp01(finiteNumber(crop.right, 1)),
		bottom: clamp01(finiteNumber(crop.bottom, 1)),
	};
	if (
		normalized.right - normalized.left < MIN_CROP_SPAN ||
		normalized.bottom - normalized.top < MIN_CROP_SPAN
	) {
		return { ...FULL_IMAGE_CROP };
	}
	return normalized;
}

export function readImageCropFromParams({ params }: { params: ParamValues }): ImageCrop {
	return normalizeImageCrop({
		left: finiteNumber(params["media.crop.left"], 0),
		top: finiteNumber(params["media.crop.top"], 0),
		right: finiteNumber(params["media.crop.right"], 1),
		bottom: finiteNumber(params["media.crop.bottom"], 1),
	});
}

export function buildImageCropParams(crop: ImageCrop): ParamValues {
	const value = normalizeImageCrop(crop);
	return {
		"media.crop.left": value.left,
		"media.crop.top": value.top,
		"media.crop.right": value.right,
		"media.crop.bottom": value.bottom,
	};
}

export function isFullImageCrop(crop: ImageCrop): boolean {
	return crop.left === 0 && crop.top === 0 && crop.right === 1 && crop.bottom === 1;
}

export function getCroppedSourceSize({
	sourceWidth,
	sourceHeight,
	crop,
}: {
	sourceWidth: number;
	sourceHeight: number;
	crop: ImageCrop;
}): { width: number; height: number } {
	const value = normalizeImageCrop(crop);
	return {
		width: sourceWidth * (value.right - value.left),
		height: sourceHeight * (value.bottom - value.top),
	};
}

export function buildCenteredImageCrop({
	sourceWidth,
	sourceHeight,
	aspectRatio,
}: {
	sourceWidth: number;
	sourceHeight: number;
	aspectRatio: number | null;
}): ImageCrop {
	if (
		aspectRatio === null ||
		!Number.isFinite(aspectRatio) ||
		aspectRatio <= 0 ||
		sourceWidth <= 0 ||
		sourceHeight <= 0
	) {
		return { ...FULL_IMAGE_CROP };
	}

	const sourceRatio = sourceWidth / sourceHeight;
	if (sourceRatio > aspectRatio) {
		const width = aspectRatio / sourceRatio;
		const left = (1 - width) / 2;
		return normalizeImageCrop({ left, top: 0, right: left + width, bottom: 1 });
	}

	const height = sourceRatio / aspectRatio;
	const top = (1 - height) / 2;
	return normalizeImageCrop({ left: 0, top, right: 1, bottom: top + height });
}
