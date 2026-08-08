/**
 * Project save helpers for ProjectManager.
 */
import type { EditorCore } from "@v3/core";
import type { TProject } from "@v3/project/types";
import { storageService } from "@v3/services/storage/service";
import { toast } from "sonner";
import { generateUUID } from "@v3/utils/id";
import { DEFAULT_BACKGROUND_COLOR } from "@v3/background/color";
import { DEFAULT_CANVAS_SIZE } from "@v3/canvas/sizes";
import { DEFAULT_FPS } from "@v3/fps/defaults";
import {
	buildDefaultScene,
	getProjectDurationFromScenes,
} from "@v3/timeline/scenes";
import { CURRENT_PROJECT_VERSION } from "@v3/services/storage/migrations";

export async function persistNewProject({
	editor,
	name,
	setActive,
	notify,
	updateMetadata,
}: {
	editor: EditorCore;
	name: string;
	setActive: (project: TProject) => void;
	notify: () => void;
	updateMetadata: (project: TProject) => void;
}): Promise<string> {
	const mainScene = buildDefaultScene({ name: "Cảnh chính", isMain: true });
	const newProject: TProject = {
		metadata: {
			id: generateUUID(),
			name,
			duration: getProjectDurationFromScenes({ scenes: [mainScene] }),
			createdAt: new Date(),
			updatedAt: new Date(),
		},
		scenes: [mainScene],
		currentSceneId: mainScene.id,
		settings: {
			fps: DEFAULT_FPS,
			canvasSize: DEFAULT_CANVAS_SIZE,
			canvasSizeMode: "preset",
			lastCustomCanvasSize: null,
			originalCanvasSize: null,
			background: {
				type: "color",
				color: DEFAULT_BACKGROUND_COLOR,
			},
		},
		version: CURRENT_PROJECT_VERSION,
	};

	setActive(newProject);
	notify();

	editor.media.clearAllAssets();
	editor.scenes.initializeScenes({
		scenes: newProject.scenes,
		currentSceneId: newProject.currentSceneId,
	});

	try {
		await storageService.saveProject({ project: newProject });
		updateMetadata(newProject);
		return newProject.metadata.id;
	} catch (error) {
		toast.error("Failed to save new project");
		throw error;
	}
}

export async function persistCurrentProject({
	editor,
	active,
	updateMetadata,
	lastSaveFailedAt,
	setLastSaveFailedAt,
}: {
	editor: EditorCore;
	active: TProject;
	updateMetadata: (project: TProject) => void;
	lastSaveFailedAt: number;
	setLastSaveFailedAt: (value: number) => void;
}): Promise<TProject> {
	const scenes = editor.scenes.getScenes();
	const updatedProject = {
		...active,
		scenes,
		metadata: {
			...active.metadata,
			duration: getProjectDurationFromScenes({ scenes }),
			updatedAt: new Date(),
		},
	};

	try {
		await storageService.saveProject({ project: updatedProject });
		updateMetadata(updatedProject);
		if (lastSaveFailedAt > 0) {
			setLastSaveFailedAt(0);
			toast.success("Đã lưu project thành công trở lại");
		}
		return updatedProject;
	} catch (error) {
		console.error("Failed to save project:", error);
		const now = Date.now();
		if (now - lastSaveFailedAt > 30_000) {
			setLastSaveFailedAt(now);
			const msg = error instanceof Error ? error.message : String(error);
			toast.error(
				`Không lưu được project: ${msg}. Việc làm của bạn có thể bị mất nếu đóng app.`,
				{
					duration: 8000,
				},
			);
		}
		throw error;
	}
}
