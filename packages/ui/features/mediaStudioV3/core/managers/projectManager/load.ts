/**
 * Project load helpers for ProjectManager.
 */
import type { EditorCore } from "@v3/core";
import type { TProject, TProjectMetadata } from "@v3/project/types";
import { storageService } from "@v3/services/storage/service";
import { loadFonts } from "@v3/fonts/google-fonts";
import { getElementFontFamilies } from "@v3/timeline/element-utils";
import { DEFAULT_STUDIO_FONT_FAMILY } from "@v3/text/typography";
export async function resolveDefaultProjectId({
	onMetadataLoaded,
}: {
	onMetadataLoaded: (metadata: TProjectMetadata[]) => void;
}): Promise<{ id: string; alreadyActive: boolean } | "create-new"> {
	try {
		const metadata = await storageService.loadAllProjectsMetadata();
		onMetadataLoaded(metadata);

		if (metadata.length > 0) {
			const sorted = [...metadata].sort(
				(a, b) =>
					new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
			);
			return { id: sorted[0]!.id, alreadyActive: false };
		}
	} catch (error) {
		console.error("Failed to load projects for default resolve:", error);
	}

	return "create-new";
}

export async function loadProjectFromStorage({
	editor,
	id,
	setActive,
	notify,
	updateThumbnailFromTimeline,
	saveCurrentProject,
}: {
	editor: EditorCore;
	id: string;
	setActive: (project: TProject) => void;
	notify: () => void;
	updateThumbnailFromTimeline: () => Promise<boolean>;
	saveCurrentProject: () => Promise<void>;
}): Promise<void> {
	const result = await storageService.loadProject({ id });
	if (!result) {
		throw new Error(`Project with id ${id} not found`);
	}

	const project = result.project;

	editor.media.clearAllAssets();
	editor.scenes.clearScenes();
	setActive(project);
	editor.scenes.initializeScenes({
		scenes: project.scenes ?? [],
		currentSceneId: project.currentSceneId,
	});
	notify();

	await editor.media.loadProjectMedia({ projectId: id });

	const fontFamilies = [
		...new Set(
			(project.scenes ?? []).flatMap((scene) =>
				getElementFontFamilies({ tracks: scene.tracks }),
			),
		),
	];
	if (project.metadata.id.startsWith("auto-edit-")) {
		fontFamilies.push(DEFAULT_STUDIO_FONT_FAMILY);
	}
	await loadFonts({ families: [...new Set(fontFamilies)] });

	const skipThumb =
		project.metadata.id.startsWith("auto-edit-") ||
		editor.media.getAssets().some(
			(a) =>
				a.type === "video" &&
				(!a.file?.size || a.url?.startsWith("creator-library:")),
		);
	if (!project.metadata.thumbnail && !skipThumb) {
		try {
			const didUpdateThumbnail = await Promise.race([
				updateThumbnailFromTimeline(),
				new Promise<boolean>((_, reject) => {
					setTimeout(
						() => reject(new Error("thumbnail generation timeout")),
						8000,
					);
				}),
			]);
			if (didUpdateThumbnail) {
				await saveCurrentProject();
			}
		} catch (error) {
			console.error("Failed to generate project thumbnail:", error);
		}
	}
}

export async function loadAllProjectsMetadata({
	onLoaded,
	onError,
}: {
	onLoaded: (metadata: TProjectMetadata[]) => void;
	onError: (error: unknown) => void;
}): Promise<void> {
	try {
		const metadata = await storageService.loadAllProjectsMetadata();
		onLoaded(metadata);
	} catch (error) {
		onError(error);
	}
}

export function reinitializeScenesFromActive({
	editor,
	active,
}: {
	editor: EditorCore;
	active: TProject;
}): void {
	editor.scenes.initializeScenes({
		scenes: active.scenes ?? [],
		currentSceneId: active.currentSceneId,
	});
}
