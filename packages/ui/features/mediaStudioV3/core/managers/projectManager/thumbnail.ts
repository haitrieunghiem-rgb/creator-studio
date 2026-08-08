/**
 * Thumbnail generation helper for ProjectManager.
 * Extracted from project-manager.ts — pure code movement, no logic changes.
 */

import type { TProject } from "@v3/project/types";
import { buildScene } from "@v3/services/renderer/scene-builder";
import { CanvasRenderer } from "@v3/services/renderer/canvas-renderer";
import type { TScene } from "@v3/timeline/types";
import type { MediaAsset } from "@v3/media/types";

/**
 * Renders a thumbnail from the active scene's current state.
 * Returns the PNG data URL string (canvas.toDataURL never returns empty).
 *
 * The caller is responsible for persisting the result via updateThumbnail().
 */
export async function renderThumbnailFromScene({
	project,
	activeScene,
	mediaAssets,
	duration,
}: {
	project: TProject;
	activeScene: TScene;
	mediaAssets: MediaAsset[];
	duration: number;
}): Promise<string> {
	const tracks = activeScene.tracks;
	const { canvasSize, background } = project.settings;

	const scene = buildScene({
		tracks,
		mediaAssets,
		duration: duration || 1,
		canvasSize,
		background,
	});

	const renderer = new CanvasRenderer({
		width: canvasSize.width,
		height: canvasSize.height,
		fps: project.settings.fps,
	});

	const tempCanvas = document.createElement("canvas");
	tempCanvas.width = canvasSize.width;
	tempCanvas.height = canvasSize.height;

	await renderer.renderToCanvas({
		node: scene,
		time: 0,
		targetCanvas: tempCanvas,
	});

	return tempCanvas.toDataURL("image/png");
}
