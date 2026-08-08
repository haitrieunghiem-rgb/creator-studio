import type { CanvasRenderer } from "../canvas-renderer";
import type { AnyBaseNode } from "../nodes/base-node";
import { BlurBackgroundNode } from "../nodes/blur-background-node";
import { EffectLayerNode } from "../nodes/effect-layer-node";
import { GraphicNode } from "../nodes/graphic-node";
import { ImageNode } from "../nodes/image-node";
import { StickerNode } from "../nodes/sticker-node";
import { TextNode } from "../nodes/text-node";
import { VideoNode } from "../nodes/video-node";
import { resolveBlurBackgroundNode } from "../resolveNodes/blur-background";
import { resolveEffectLayerNode } from "../resolveNodes/effect-layer";
import { resolveGraphicNode } from "../resolveNodes/graphic";
import { resolveImageNode } from "../resolveNodes/image";
import { resolveStickerNode } from "../resolveNodes/sticker";
import { resolveTextNode } from "../resolveNodes/text";
import { resolveVideoNode } from "../resolveNodes/video";
import type { ResolveContext } from "./types";

export async function resolveRenderTree({
	node,
	renderer,
	time,
}: {
	node: AnyBaseNode;
	renderer: CanvasRenderer;
	time: number;
}): Promise<void> {
	await resolveNode({
		node,
		context: {
			renderer,
			time,
		},
	});
}

async function resolveNode({
	node,
	context,
}: {
	node: AnyBaseNode;
	context: ResolveContext;
}): Promise<void> {
	if (node instanceof VideoNode) {
		node.resolved = await resolveVideoNode({ node, context });
	} else if (node instanceof ImageNode) {
		node.resolved = await resolveImageNode({ node, context });
	} else if (node instanceof StickerNode) {
		node.resolved = await resolveStickerNode({ node, context });
	} else if (node instanceof GraphicNode) {
		node.resolved = resolveGraphicNode({ node, context });
	} else if (node instanceof TextNode) {
		node.resolved = resolveTextNode({ node, context });
	} else if (node instanceof BlurBackgroundNode) {
		node.resolved = await resolveBlurBackgroundNode({ node, context });
	} else if (node instanceof EffectLayerNode) {
		node.resolved = resolveEffectLayerNode({ node, context });
	}

	await Promise.all(
		node.children.map((child) => resolveNode({ node: child, context })),
	);
}
