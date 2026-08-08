import { toast } from "sonner";
import type { EditorCore } from "@v3/core";
import { AddMediaAssetCommand } from "@v3/commands/media";
import { InsertElementCommand } from "@v3/commands/timeline";
import { BatchCommand } from "@v3/commands";
import { DEFAULT_NEW_ELEMENT_DURATION } from "@v3/timeline/creation";
import { buildElementFromMedia } from "@v3/timeline/element-utils";
import type { MediaTime } from "@v3/wasm";
import { processMediaAssets } from "./processing";
import { isPsdFile, parsePsdLayers, type PsdLayerImport } from "./psd-import";
import type { CreateImageElement } from "@v3/timeline";

/**
 * Try to identify PSDs in a drop batch and split them out for layered import.
 * Returns the non-PSD files (passed through unchanged) plus an action that the
 * caller invokes after they've finished the standard media pipeline. The two
 * paths are kept separate because layered import builds Element commands; the
 * standard path only stages assets.
 */
export interface PsdRouteResult {
	nonPsdFiles: File[];
	layeredPsds: File[];
}

export function routePsdFiles({ files }: { files: File[] }): PsdRouteResult {
	const nonPsdFiles: File[] = [];
	const layeredPsds: File[] = [];
	for (const file of files) {
		if (isPsdFile({ file })) {
			layeredPsds.push(file);
		} else {
			nonPsdFiles.push(file);
		}
	}
	return { nonPsdFiles, layeredPsds };
}

/**
 * Import every PSD in `files` as layered clips at `startTime`. PSDs that turn
 * out to have just one visible layer are still imported; the single layer ends
 * up as one image clip — the user's intent ("show me the PSD on the timeline")
 * is preserved either way.
 */
export async function importLayeredPsds({
	files,
	editor,
	projectId,
	startTime,
}: {
	files: File[];
	editor: EditorCore;
	projectId: string;
	startTime: MediaTime;
}): Promise<void> {
	for (const file of files) {
		try {
			await importPsdAsLayeredElements({
				file,
				editor,
				projectId,
				startTime,
			});
		} catch (error) {
			const message =
				error instanceof Error ? error.message : "PSD layered import failed";
			toast.error(`Couldn't import ${file.name}`, { description: message });
		}
	}
}

/**
 * Import a PSD as a stack of layered image clips. Each visible leaf layer
 * becomes its own ImageElement positioned at the layer's PSD coordinates with
 * opacity + CSS blend mode preserved. Hidden layers and empty groups are
 * dropped. All commands run inside a single BatchCommand so undo restores the
 * timeline in one step.
 */
export async function importPsdAsLayeredElements({
	file,
	editor,
	projectId,
	startTime,
}: {
	file: File;
	editor: EditorCore;
	projectId: string;
	startTime: MediaTime;
}): Promise<{
	insertedLayers: number;
	canvasWidth: number;
	canvasHeight: number;
}> {
	const parsed = await parsePsdLayers({ file });
	if (parsed.layers.length === 0) {
		throw new Error(
			"PSD has no visible leaf layers — drop the flatten alternative or unhide layers in Photoshop.",
		);
	}

	const canvasSize =
		editor.project.getActiveOrNull()?.settings.canvasSize ?? {
			width: 1920,
			height: 1080,
		};
	const rendererWidth = canvasSize.width;
	const rendererHeight = canvasSize.height;
	const psdToCanvasScale = Math.min(
		rendererWidth / parsed.canvasWidth,
		rendererHeight / parsed.canvasHeight,
	);

	const commands: Array<AddMediaAssetCommand | InsertElementCommand> = [];

	for (const layer of parsed.layers) {
		const [asset] = await processMediaAssets({ files: [layer.file] });
		if (!asset) continue;
		const addCmd = new AddMediaAssetCommand({
			projectId,
			asset,
		});
		commands.push(addCmd);

		const assetId = addCmd.getAssetId();
		const baseElement = buildElementFromMedia({
			mediaId: assetId,
			mediaType: "image",
			name: buildLayerDisplayName({ layer }),
			duration: DEFAULT_NEW_ELEMENT_DURATION,
			startTime,
		}) as CreateImageElement;

		const transformedElement: CreateImageElement = {
			...baseElement,
			params: applyLayerLayoutToParams({
				params: baseElement.params,
				layer,
				canvasWidth: parsed.canvasWidth,
				canvasHeight: parsed.canvasHeight,
				rendererWidth,
				rendererHeight,
				psdToCanvasScale,
			}),
		};

		const insertCmd = new InsertElementCommand({
			element: transformedElement,
			placement: { mode: "auto", trackType: "video" },
		});
		commands.push(insertCmd);
	}

	if (commands.length === 0) {
		throw new Error("Could not extract any usable layers from the PSD.");
	}

	const batch = new BatchCommand(commands);
	editor.command.execute({ command: batch });

	toast.success(`Imported PSD as ${parsed.layers.length} layered clips`, {
		description: `${parsed.canvasWidth}×${parsed.canvasHeight} → scene at ${rendererWidth}×${rendererHeight}`,
	});

	return {
		insertedLayers: parsed.layers.length,
		canvasWidth: parsed.canvasWidth,
		canvasHeight: parsed.canvasHeight,
	};
}

function buildLayerDisplayName({ layer }: { layer: PsdLayerImport }): string {
	if (layer.groupPath.length === 0) return layer.name;
	return `${layer.groupPath.join(" / ")} / ${layer.name}`;
}

/**
 * Translate the PSD layer's pixel-space layout into V3's transform params.
 * V3 stores translation relative to the renderer center, scaled to fit the PSD
 * canvas into the renderer's aspect-fit window (the same convention `ImageNode`
 * uses for cover/contain).
 */
function applyLayerLayoutToParams({
	params,
	layer,
	canvasWidth,
	canvasHeight,
	rendererWidth,
	rendererHeight,
	psdToCanvasScale,
}: {
	params: Record<string, number | string | boolean>;
	layer: PsdLayerImport;
	canvasWidth: number;
	canvasHeight: number;
	rendererWidth: number;
	rendererHeight: number;
	psdToCanvasScale: number;
}): Record<string, number | string | boolean> {
	const layerCenterPsdX = layer.left + layer.width / 2;
	const layerCenterPsdY = layer.top + layer.height / 2;
	const psdCenterX = canvasWidth / 2;
	const psdCenterY = canvasHeight / 2;
	const dxPsd = layerCenterPsdX - psdCenterX;
	const dyPsd = layerCenterPsdY - psdCenterY;
	const positionX = dxPsd * psdToCanvasScale;
	const positionY = dyPsd * psdToCanvasScale;

	const layerContain = Math.min(
		rendererWidth / layer.width,
		rendererHeight / layer.height,
	);
	const scale = (psdToCanvasScale / layerContain) *
		(layer.width / canvasWidth) *
		(canvasWidth / layer.width);
	// The element renderer aspect-fits the source canvas to the renderer; for a
	// sub-canvas layer that fit oversizes the layer relative to the PSD context.
	// We compensate with a per-layer scale so the layer takes up the same screen
	// fraction it did in the PSD.
	const compensateScale =
		(layer.width * psdToCanvasScale) /
		(layer.width * layerContain);

	void scale;

	return {
		...params,
		"transform.positionX": positionX,
		"transform.positionY": positionY,
		"transform.scaleX": compensateScale,
		"transform.scaleY": compensateScale,
		opacity: layer.opacity,
		blendMode: layer.blendMode,
	};
}
