import { drawCssBackground } from "@v3/gradients";
import { DEFAULT_GRAPHIC_SOURCE_SIZE } from "@v3/graphics";
import {
	applyCanvas2dPasses,
	hashCanvas2dPasses,
} from "@v3/effects/canvas2d-runner";
import type { AnyBaseNode } from "../nodes/base-node";
import type { CanvasRenderer } from "../canvas-renderer";
import { BlurBackgroundNode } from "../nodes/blur-background-node";
import { ColorNode } from "../nodes/color-node";
import { EffectLayerNode } from "../nodes/effect-layer-node";
import {
	GraphicNode,
	getGraphicRasterScale,
	type ResolvedGraphicNodeState,
} from "../nodes/graphic-node";
import { ImageNode } from "../nodes/image-node";
import { RootNode } from "../nodes/root-node";
import { StickerNode } from "../nodes/sticker-node";
import { renderTextToContext, TextNode } from "../nodes/text-node";
import { VideoNode } from "../nodes/video-node";
import type { ResolvedVisualSourceNodeState } from "../nodes/visual-node";
import { isFullImageCrop, normalizeImageCrop } from "@v3/image-editing/crop";
import { buildMaskArtifacts } from "./frameMaskArtifacts";
import {
	computeVisualTransform,
	fullCanvasTransform,
	identityKey,
} from "./frameTransforms";
import type {
	FrameItemDescriptor,
	TextureUploadDescriptor,
} from "./types";

/** WASM rejects empty GPU effect groups (polish có thể thêm canvas-only / unknown effects). */
export function sanitizeFrameItems(items: FrameItemDescriptor[]): FrameItemDescriptor[] {
	return items
		.map((item) => {
			if (item.type === "sceneEffect") {
				const groups = item.effect_pass_groups.filter((g) => g.length > 0);
				if (groups.length === 0) return null;
				return { ...item, effect_pass_groups: groups };
			}
			if (item.type === "layer") {
				const groups = item.effectPassGroups.filter((g) => g.length > 0);
				return { ...item, effectPassGroups: groups };
			}
			return item;
		})
		.filter((item): item is FrameItemDescriptor => item !== null);
}

export async function collectNode({
	node,
	renderer,
	path,
	items,
	textures,
}: {
	node: AnyBaseNode;
	renderer: CanvasRenderer;
	path: string;
	items: FrameItemDescriptor[];
	textures: Map<string, TextureUploadDescriptor>;
}): Promise<void> {
	if (node instanceof RootNode) {
		for (let index = 0; index < node.children.length; index++) {
			await collectNode({
				node: node.children[index],
				renderer,
				path: `${path}:${index}`,
				items,
				textures,
			});
		}
		return;
	}

	if (node instanceof ColorNode) {
		const textureId = `${path}:color`;
		const { width, height } = renderer;
		textures.set(textureId, {
			kind: "rendered",
			id: textureId,
			contentHash: `color:${node.params.color}:${width}x${height}`,
			width,
			height,
			draw: (ctx) => {
				if (/gradient\(/i.test(node.params.color)) {
					drawCssBackground({ ctx, width, height, css: node.params.color });
				} else {
					ctx.fillStyle = node.params.color;
					ctx.fillRect(0, 0, width, height);
				}
			},
		});
		items.push({
			type: "layer",
			textureId,
			transform: fullCanvasTransform(renderer),
			opacity: 1,
			blendMode: "normal",
			effectPassGroups: [],
			mask: null,
		});
		return;
	}

	if (node instanceof EffectLayerNode) {
		if (!node.resolved || node.resolved.passes.length === 0) {
			return;
		}
		items.push({
			type: "sceneEffect",
			effect_pass_groups: [node.resolved.passes],
		});
		return;
	}

	if (node instanceof BlurBackgroundNode) {
		if (!node.resolved) {
			return;
		}
		const textureId = `${path}:blur-background`;
		const { width, height } = renderer;
		const { backdropSource, passes } = node.resolved;
		// Backdrop pixels come from a decoded video/image frame whose identity
		// already changes when it changes. Hashing the source reference is
		// enough to let us skip redraws on frozen frames.
		const contentHash = `blur:${identityKey(backdropSource.source)}:${backdropSource.width}x${backdropSource.height}:${width}x${height}`;
		textures.set(textureId, {
			kind: "rendered",
			id: textureId,
			contentHash,
			width,
			height,
			draw: (ctx) => {
				const coverScale = Math.max(
					width / backdropSource.width,
					height / backdropSource.height,
				);
				const scaledWidth = backdropSource.width * coverScale;
				const scaledHeight = backdropSource.height * coverScale;
				const offsetX = (width - scaledWidth) / 2;
				const offsetY = (height - scaledHeight) / 2;
				ctx.drawImage(
					backdropSource.source,
					offsetX,
					offsetY,
					scaledWidth,
					scaledHeight,
				);
			},
		});
		items.push({
			type: "layer",
			textureId,
			transform: fullCanvasTransform(renderer),
			opacity: 1,
			blendMode: "normal",
			effectPassGroups: [passes],
			mask: null,
		});
		return;
	}

	if (
		node instanceof VideoNode ||
		node instanceof ImageNode ||
		node instanceof StickerNode ||
		node instanceof GraphicNode
	) {
		await collectVisualSourceNode({
			node,
			renderer,
			path,
			items,
			textures,
		});
		return;
	}

	if (node instanceof TextNode) {
		collectTextNode({
			node,
			renderer,
			path,
			items,
			textures,
		});
	}
}

async function collectVisualSourceNode({
	node,
	renderer,
	path,
	items,
	textures,
}: {
	node: VideoNode | ImageNode | StickerNode | GraphicNode;
	renderer: CanvasRenderer;
	path: string;
	items: FrameItemDescriptor[];
	textures: Map<string, TextureUploadDescriptor>;
}) {
	if (!node.resolved) {
		return;
	}

	let source: CanvasImageSource | null;
	let sourceWidth: number;
	let sourceHeight: number;
	if (node instanceof GraphicNode) {
		const logicalTransform = computeVisualTransform({
			renderer,
			resolved: node.resolved,
			sourceWidth: DEFAULT_GRAPHIC_SOURCE_SIZE,
			sourceHeight: DEFAULT_GRAPHIC_SOURCE_SIZE,
			contentFit: node.params.contentFit ?? "contain",
		});
		const rasterScale = getGraphicRasterScale({
			renderedWidth: logicalTransform.width,
			renderedHeight: logicalTransform.height,
		});
		source = node.getSource({
			resolvedParams: node.resolved.resolvedParams,
			rasterScale,
		});
		sourceWidth = DEFAULT_GRAPHIC_SOURCE_SIZE * rasterScale;
		sourceHeight = DEFAULT_GRAPHIC_SOURCE_SIZE * rasterScale;
	} else {
		source = node.resolved.source;
		sourceWidth = (node.resolved as ResolvedVisualSourceNodeState).sourceWidth;
		sourceHeight = (node.resolved as ResolvedVisualSourceNodeState).sourceHeight;
	}
	if (!source) {
		return;
	}

	const textureId = `${path}:source`;
	const canvas2dPasses = node.resolved.canvas2dPasses;
	const crop = node instanceof ImageNode && node.params.crop
		? normalizeImageCrop(node.params.crop)
		: null;
	const hasCrop = crop !== null && !isFullImageCrop(crop);
	const sourceRect = hasCrop && crop
		? {
				x: Math.round(sourceWidth * crop.left),
				y: Math.round(sourceHeight * crop.top),
				right: Math.round(sourceWidth * crop.right),
				bottom: Math.round(sourceHeight * crop.bottom),
			}
		: null;
	const textureWidth = sourceRect ? Math.max(1, sourceRect.right - sourceRect.x) : sourceWidth;
	const textureHeight = sourceRect ? Math.max(1, sourceRect.bottom - sourceRect.y) : sourceHeight;
	if (canvas2dPasses.length > 0 || sourceRect) {
		const passHash = hashCanvas2dPasses({ passes: canvas2dPasses });
		textures.set(textureId, {
			kind: "rendered",
			id: textureId,
			contentHash: `c2d:${identityKey(source)}:${sourceWidth}x${sourceHeight}:crop:${sourceRect ? `${sourceRect.x},${sourceRect.y},${textureWidth},${textureHeight}` : "full"}:${passHash}`,
			width: textureWidth,
			height: textureHeight,
			draw: (ctx) => {
				if (sourceRect) {
					ctx.drawImage(
						source,
						sourceRect.x,
						sourceRect.y,
						textureWidth,
						textureHeight,
						0,
						0,
						textureWidth,
						textureHeight,
					);
				} else {
					ctx.drawImage(source, 0, 0, sourceWidth, sourceHeight);
				}
				if (canvas2dPasses.length > 0) {
					applyCanvas2dPasses({
						ctx,
						width: textureWidth,
						height: textureHeight,
						passes: canvas2dPasses,
					});
				}
			},
		});
	} else {
		textures.set(textureId, {
			kind: "external",
			id: textureId,
			source,
			width: sourceWidth,
			height: sourceHeight,
		});
	}
	sourceWidth = textureWidth;
	sourceHeight = textureHeight;

	const transform = computeVisualTransform({
		renderer,
		resolved: node.resolved,
		sourceWidth,
		sourceHeight,
		contentFit: node.params.contentFit ?? "contain",
	});
	const { mask, strokeLayer } = buildMaskArtifacts({
		node,
		renderer,
		path,
		transform,
		textures,
	});

	items.push({
		type: "layer",
		textureId,
		transform,
		opacity: node.resolved.opacity,
		blendMode: node.params.blendMode ?? "normal",
		effectPassGroups: node.resolved.effectPasses,
		mask,
	});
	if (strokeLayer) {
		items.push(strokeLayer);
	}
}

function collectTextNode({
	node,
	renderer,
	path,
	items,
	textures,
}: {
	node: TextNode;
	renderer: CanvasRenderer;
	path: string;
	items: FrameItemDescriptor[];
	textures: Map<string, TextureUploadDescriptor>;
}) {
	if (!node.resolved) {
		return;
	}

	const textureId = `${path}:text`;
	const { width, height } = renderer;
	// Text output is fully determined by node.params + node.resolved. Both are
	// plain data we can stringify cheaply; the resolved measured layout is the
	// expensive part of text setup, so stringifying it here is orders of
	// magnitude cheaper than re-rasterizing when nothing changed.
	const canvas2dPasses = node.resolved.canvas2dPasses;
	const passHash =
		canvas2dPasses.length > 0
			? `|c2d:${hashCanvas2dPasses({ passes: canvas2dPasses })}`
			: "";
	const contentHash = `text:${width}x${height}:${JSON.stringify({
		params: node.params,
		resolved: node.resolved,
	})}${passHash}`;
	textures.set(textureId, {
		kind: "rendered",
		id: textureId,
		contentHash,
		width,
		height,
		draw: (ctx) => {
			renderTextToContext({ node, ctx });
			if (canvas2dPasses.length > 0) {
				applyCanvas2dPasses({ ctx, width, height, passes: canvas2dPasses });
			}
		},
	});
	items.push({
		type: "layer",
		textureId,
		transform: fullCanvasTransform(renderer),
		opacity: node.resolved.opacity,
		blendMode: node.params.blendMode ?? "normal",
		effectPassGroups: node.resolved.effectPasses,
		mask: null,
	});
}
