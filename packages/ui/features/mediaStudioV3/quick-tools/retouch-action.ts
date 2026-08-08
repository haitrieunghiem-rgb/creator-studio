import type { EditorCore } from "@v3/core";
import { isElementLocked } from "@v3/image-editing/layer-metadata";
import { buildImageReplacementPatch } from "@v3/image-editing/replacement";
import { readImageCropFromParams } from "@v3/image-editing/crop";
import { applyRetouchStroke, mapCanvasPointToSource, type RetouchMode } from "@v3/image-editing/retouch";
import { processMediaAssets } from "@v3/media/processing";
import { getVisibleElementsWithBounds } from "@v3/preview/element-bounds";
import type { QuickPoint } from "./quick-tool-model";

type RetouchResult = { ok: true } | { ok: false; reason: string };

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
	return new Promise((resolve, reject) => canvas.toBlob(
		(blob) => blob ? resolve(blob) : reject(new Error("Không tạo được ảnh retouch.")),
		"image/png",
	));
}

export async function applyImageRetouch({
	editor,
	mode,
	sourcePoint,
	targetPoints,
	brushSize,
	canvasSize,
}: {
	editor: EditorCore;
	mode: RetouchMode;
	sourcePoint: QuickPoint;
	targetPoints: QuickPoint[];
	brushSize: number;
	canvasSize: { width: number; height: number };
}): Promise<RetouchResult> {
	const selected = editor.selection.getSelectedElements();
	const entry = selected.length === 1
		? editor.timeline.getElementsWithTracks({ elements: selected })[0]
		: null;
	if (!entry || entry.element.type !== "image") {
		return { ok: false, reason: "Clone/Healing cần đúng một image layer đang được chọn." };
	}
	const element = entry.element;
	if (isElementLocked(element)) return { ok: false, reason: "Image layer đang bị khóa." };
	const project = editor.project.getActiveOrNull();
	const asset = editor.media.getAssets().find((item) => item.id === element.mediaId);
	if (!project || !asset?.width || !asset.height) return { ok: false, reason: "Không đọc được ảnh nguồn." };
	const scene = editor.scenes.getActiveSceneOrNull();
	const bounds = scene ? getVisibleElementsWithBounds({
		tracks: scene.tracks,
		currentTime: editor.playback.getCurrentTime(),
		canvasSize,
		mediaAssets: editor.media.getAssets(),
	}).find((item) => item.trackId === entry.track.id && item.elementId === entry.element.id)?.bounds : null;
	if (!bounds) return { ok: false, reason: "Image layer không hiện tại playhead." };

	const bitmap = await createImageBitmap(asset.file);
	try {
		const canvas = document.createElement("canvas");
		canvas.width = asset.width;
		canvas.height = asset.height;
		const context = canvas.getContext("2d", { willReadFrequently: true });
		if (!context) return { ok: false, reason: "Không mở được canvas retouch." };
		context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
		const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
		const crop = readImageCropFromParams({ params: element.params });
		const mapPoint = (point: QuickPoint) => mapCanvasPointToSource({
			point,
			bounds,
			crop,
			sourceSize: { width: asset.width!, height: asset.height! },
		});
		const sourceScaleX = (crop.right - crop.left) * asset.width / Math.max(1, Math.abs(bounds.width));
		const sourceScaleY = (crop.bottom - crop.top) * asset.height / Math.max(1, Math.abs(bounds.height));
		applyRetouchStroke({
			data: imageData.data,
			width: canvas.width,
			height: canvas.height,
			mode,
			sourceStart: mapPoint(sourcePoint),
			targetPoints: targetPoints.map(mapPoint),
			radius: Math.max(1, brushSize / 2 * (sourceScaleX + sourceScaleY) / 2),
		});
		context.putImageData(imageData, 0, 0);
		const blob = await canvasToBlob(canvas);
		const processed = (await processMediaAssets({
			files: [new File([blob], `${asset.name.replace(/\.[^.]+$/, "")}-${mode}.png`, { type: "image/png" })],
		}))[0];
		if (!processed || processed.type !== "image" || !processed.width || !processed.height) {
			return { ok: false, reason: "Không xử lý được ảnh retouch." };
		}
		const added = await editor.media.addMediaAsset({ projectId: project.metadata.id, asset: processed });
		if (!added) return { ok: false, reason: "Không lưu được bản retouch vào project." };
		const patch = buildImageReplacementPatch({
			params: element.params,
			oldSource: { width: asset.width, height: asset.height },
			newSource: { mediaId: added.id, width: processed.width, height: processed.height },
			canvasSize,
		});
		editor.timeline.updateElements({ updates: [{ trackId: entry.track.id, elementId: element.id, patch }] });
		return { ok: true };
	} finally {
		bitmap.close();
	}
}
