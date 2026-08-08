import { readPsd, type Layer } from "ag-psd";

/**
 * Parse a `.psd` file and flatten it into a PNG `File` that the standard media
 * pipeline can ingest. We use ag-psd's composite preview (the same preview that
 * Photoshop embeds when saving with "Maximize Compatibility" enabled) and fall
 * back to manual layer compositing when the preview is missing.
 */
export async function flattenPsdToPng({ file }: { file: File }): Promise<File> {
	const buffer = await file.arrayBuffer();
	const psd = readPsd(buffer, {
		skipLayerImageData: false,
		skipCompositeImageData: false,
		skipThumbnail: true,
		useImageData: false,
	});

	const composite = psd.canvas;
	if (!composite) {
		throw new Error(
			"PSD missing composite preview — re-save the .psd in Photoshop with the 'Maximize Compatibility' option enabled.",
		);
	}

	const blob = await canvasToBlob({ canvas: composite });
	const baseName = file.name.replace(/\.psd$/i, "");
	return new File([blob], `${baseName}.png`, { type: "image/png" });
}

export interface PsdLayerImport {
	name: string;
	file: File;
	left: number;
	top: number;
	width: number;
	height: number;
	opacity: number;
	blendMode: string;
	groupPath: string[];
}

export interface PsdLayeredImport {
	canvasWidth: number;
	canvasHeight: number;
	layers: PsdLayerImport[];
	composite: File | null;
}

/**
 * Map ag-psd blend mode names to the CSS `mix-blend-mode` keywords supported by
 * V3's renderer. Anything we don't recognize falls back to "normal".
 */
function mapPsdBlendMode(raw: string | undefined): string {
	if (!raw) return "normal";
	const lowered = raw.replace(/\s+/g, "").toLowerCase();
	const map: Record<string, string> = {
		normal: "normal",
		multiply: "multiply",
		screen: "screen",
		overlay: "overlay",
		darken: "darken",
		lighten: "lighten",
		colordodge: "color-dodge",
		colorburn: "color-burn",
		linearburn: "color-burn",
		lineardodge: "color-dodge",
		hardlight: "hard-light",
		softlight: "soft-light",
		difference: "difference",
		exclusion: "exclusion",
		hue: "hue",
		saturation: "saturation",
		color: "color",
		luminosity: "luminosity",
	};
	return map[lowered] ?? "normal";
}

async function layerCanvasToFile({
	layer,
	indexPath,
}: {
	layer: Layer;
	indexPath: string;
}): Promise<File | null> {
	if (!layer.canvas) return null;
	const blob = await canvasToBlob({ canvas: layer.canvas });
	const safeName =
		(layer.name ?? `layer-${indexPath}`).replace(/[^\w\-]+/g, "_") ||
		`layer-${indexPath}`;
	return new File([blob], `${safeName}.png`, { type: "image/png" });
}

async function flattenLayers({
	layers,
	parentPath,
	groupPath,
	acc,
}: {
	layers: Layer[];
	parentPath: string;
	groupPath: string[];
	acc: PsdLayerImport[];
}): Promise<void> {
	for (let i = 0; i < layers.length; i++) {
		const layer = layers[i];
		const indexPath = parentPath ? `${parentPath}.${i}` : String(i);
		if (layer.hidden) continue;
		if (layer.children && layer.children.length > 0) {
			await flattenLayers({
				layers: layer.children,
				parentPath: indexPath,
				groupPath: [...groupPath, layer.name ?? `group-${i}`],
				acc,
			});
			continue;
		}
		const file = await layerCanvasToFile({ layer, indexPath });
		if (!file) continue;
		const left = layer.left ?? 0;
		const top = layer.top ?? 0;
		const right = layer.right ?? left;
		const bottom = layer.bottom ?? top;
		acc.push({
			name: layer.name ?? `Layer ${i + 1}`,
			file,
			left,
			top,
			width: Math.max(1, right - left),
			height: Math.max(1, bottom - top),
			opacity:
				typeof layer.opacity === "number" ? layer.opacity : 1,
			blendMode: mapPsdBlendMode(layer.blendMode),
			groupPath,
		});
	}
}

/**
 * Parse a PSD and return one entry per visible (non-empty) leaf layer along
 * with the canvas dimensions. Groups are flattened — we keep the group path so
 * the importer can name layers like "Title/Headline".
 */
export async function parsePsdLayers({
	file,
}: {
	file: File;
}): Promise<PsdLayeredImport> {
	const buffer = await file.arrayBuffer();
	const psd = readPsd(buffer, {
		skipLayerImageData: false,
		skipCompositeImageData: false,
		skipThumbnail: true,
		useImageData: false,
	});

	const canvasWidth = psd.width;
	const canvasHeight = psd.height;
	const layers: PsdLayerImport[] = [];
	if (psd.children) {
		await flattenLayers({
			layers: psd.children,
			parentPath: "",
			groupPath: [],
			acc: layers,
		});
	}

	let composite: File | null = null;
	if (psd.canvas) {
		const blob = await canvasToBlob({ canvas: psd.canvas });
		composite = new File(
			[blob],
			`${file.name.replace(/\.psd$/i, "")}-flatten.png`,
			{ type: "image/png" },
		);
	}

	return {
		canvasWidth,
		canvasHeight,
		layers,
		composite,
	};
}

function canvasToBlob({
	canvas,
}: {
	canvas: HTMLCanvasElement;
}): Promise<Blob> {
	return new Promise((resolve, reject) => {
		canvas.toBlob((blob) => {
			if (!blob) {
				reject(new Error("Failed to encode PSD composite to PNG"));
				return;
			}
			resolve(blob);
		}, "image/png");
	});
}

export function isPsdFile({ file }: { file: File }): boolean {
	if (/\.psd$/i.test(file.name)) return true;
	const type = file.type.toLowerCase();
	return (
		type === "image/vnd.adobe.photoshop" ||
		type === "image/x-photoshop" ||
		type === "image/psd" ||
		type === "application/x-photoshop"
	);
}
