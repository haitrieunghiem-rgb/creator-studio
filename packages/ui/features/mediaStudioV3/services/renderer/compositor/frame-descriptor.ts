/** Barrel — public API giữ nguyên; logic tách collectNodes / frameTransforms / frameMaskArtifacts. */
import { incrementCounter } from "@v3/diagnostics/render-perf";
import type { AnyBaseNode } from "../nodes/base-node";
import { RootNode } from "../nodes/root-node";
import type { CanvasRenderer } from "../canvas-renderer";
import { collectNode, sanitizeFrameItems } from "./collectNodes";
import type {
	FrameDescriptor,
	FrameItemDescriptor,
	TextureUploadDescriptor,
} from "./types";

export async function buildFrameDescriptor({
	node,
	renderer,
}: {
	node: AnyBaseNode;
	renderer: CanvasRenderer;
}): Promise<{
	frame: FrameDescriptor;
	textures: TextureUploadDescriptor[];
}> {
	const items: FrameItemDescriptor[] = [];
	const textures = new Map<string, TextureUploadDescriptor>();

	await collectNode({
		node,
		renderer,
		path: "root",
		items,
		textures,
	});

	incrementCounter({ name: "frameItems", by: items.length });
	incrementCounter({ name: "frameTextures", by: textures.size });

	const sanitizedItems = sanitizeFrameItems(items);

	return {
		frame: {
			width: renderer.width,
			height: renderer.height,
			clear: {
				color: node instanceof RootNode
					? node.params.clearColor ?? [0, 0, 0, 1]
					: [0, 0, 0, 1],
			},
			items: sanitizedItems,
		},
		textures: [...textures.values()],
	};
}
