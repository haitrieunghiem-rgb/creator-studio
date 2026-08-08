import type { ParamValues } from "@v3/params";
import { buildTransformFromParams, getMediaBaseFitScale, readMediaFitFromParams } from "@v3/rendering";
import {
	buildCenteredImageCrop,
	buildImageCropParams,
	getCroppedSourceSize,
	normalizeImageCrop,
	readImageCropFromParams,
	type ImageCrop,
} from "./crop";

function cropAtCenter({
	template,
	center,
	zoom,
}: {
	template: ImageCrop;
	center: { x: number; y: number };
	zoom: number;
}): ImageCrop {
	const width = (template.right - template.left) / zoom;
	const height = (template.bottom - template.top) / zoom;
	const left = Math.min(1 - width, Math.max(0, center.x - width / 2));
	const top = Math.min(1 - height, Math.max(0, center.y - height / 2));
	return normalizeImageCrop({ left, top, right: left + width, bottom: top + height });
}

export function buildImageReplacementPatch({
	params,
	oldSource,
	newSource,
	canvasSize,
}: {
	params: ParamValues;
	oldSource: { width: number; height: number };
	newSource: { mediaId: string; width: number; height: number };
	canvasSize: { width: number; height: number };
}): { mediaId: string; params: ParamValues } {
	const oldCrop = readImageCropFromParams({ params });
	const oldSize = getCroppedSourceSize({
		sourceWidth: oldSource.width,
		sourceHeight: oldSource.height,
		crop: oldCrop,
	});
	const targetAspect = oldSize.width / oldSize.height;
	const oldTemplate = buildCenteredImageCrop({
		sourceWidth: oldSource.width,
		sourceHeight: oldSource.height,
		aspectRatio: targetAspect,
	});
	const oldCropWidth = oldCrop.right - oldCrop.left;
	const oldCropHeight = oldCrop.bottom - oldCrop.top;
	const zoom = Math.max(
		1,
		(oldTemplate.right - oldTemplate.left) / oldCropWidth,
		(oldTemplate.bottom - oldTemplate.top) / oldCropHeight,
	);
	const nextTemplate = buildCenteredImageCrop({
		sourceWidth: newSource.width,
		sourceHeight: newSource.height,
		aspectRatio: targetAspect,
	});
	const nextCrop = cropAtCenter({
		template: nextTemplate,
		center: {
			x: (oldCrop.left + oldCrop.right) / 2,
			y: (oldCrop.top + oldCrop.bottom) / 2,
		},
		zoom,
	});
	const nextSize = getCroppedSourceSize({
		sourceWidth: newSource.width,
		sourceHeight: newSource.height,
		crop: nextCrop,
	});
	const fit = readMediaFitFromParams({ params });
	const oldBaseScale = getMediaBaseFitScale({
		fit,
		canvasWidth: canvasSize.width,
		canvasHeight: canvasSize.height,
		sourceWidth: oldSize.width,
		sourceHeight: oldSize.height,
	});
	const nextBaseScale = getMediaBaseFitScale({
		fit,
		canvasWidth: canvasSize.width,
		canvasHeight: canvasSize.height,
		sourceWidth: nextSize.width,
		sourceHeight: nextSize.height,
	});
	const transform = buildTransformFromParams({ params });
	const renderedWidth = oldSize.width * oldBaseScale * transform.scaleX;
	const renderedHeight = oldSize.height * oldBaseScale * transform.scaleY;

	return {
		mediaId: newSource.mediaId,
		params: {
			...buildImageCropParams(nextCrop),
			"transform.scaleX": renderedWidth / (nextSize.width * nextBaseScale),
			"transform.scaleY": renderedHeight / (nextSize.height * nextBaseScale),
		},
	};
}
