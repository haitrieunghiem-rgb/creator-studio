/**
 * Project CRUD helpers for ProjectManager.
 */
import type { EditorCore } from "@v3/core";
import type { TProject, TProjectMetadata } from "@v3/project/types";
import { storageService } from "@v3/services/storage/service";
import { toast } from "sonner";
import { executeDuplicateProjects } from "./duplicate";

export async function deleteProjectsFromStorage({
	ids,
	getActive,
	setActive,
	setSavedProjects,
	getSavedProjects,
	editor,
	notify,
}: {
	ids: string[];
	getActive: () => TProject | null;
	setActive: (project: TProject | null) => void;
	setSavedProjects: (projects: TProjectMetadata[]) => void;
	getSavedProjects: () => TProjectMetadata[];
	editor: EditorCore;
	notify: () => void;
}): Promise<void> {
	const uniqueIds = Array.from(new Set(ids));
	if (uniqueIds.length === 0) return;

	try {
		await Promise.all(
			uniqueIds.map((id) =>
				Promise.all([
					storageService.deleteProjectMedia({ projectId: id }),
					storageService.deleteProject({ id }),
				]),
			),
		);

		const idSet = new Set(uniqueIds);
		setSavedProjects(getSavedProjects().filter((project) => !idSet.has(project.id)));

		const active = getActive();
		const shouldClearActive = active && idSet.has(active.metadata.id);

		if (shouldClearActive) {
			setActive(null);
			editor.media.clearAllAssets();
			editor.scenes.clearScenes();
		}

		notify();
	} catch (error) {
		console.error("Failed to delete projects:", error);
	}
}

export function closeActiveProject({
	setActive,
	editor,
	notify,
}: {
	setActive: (project: TProject | null) => void;
	editor: EditorCore;
	notify: () => void;
}): void {
	setActive(null);
	notify();

	editor.media.clearAllAssets();
	editor.scenes.clearScenes();
}

export async function renameProjectInStorage({
	id,
	name,
	getActive,
	setActive,
	updateMetadata,
	notify,
}: {
	id: string;
	name: string;
	getActive: () => TProject | null;
	setActive: (project: TProject) => void;
	updateMetadata: (project: TProject) => void;
	notify: () => void;
}): Promise<void> {
	try {
		const active = getActive();
		const project = active?.metadata.id === id
			? active
			: (await storageService.loadProject({ id }))?.project;
		if (!project) {
			toast.error("Project not found", {
				description: "Please try again",
			});
			return;
		}

		const updatedProject: TProject = {
			...project,
			metadata: {
				...project.metadata,
				name,
				updatedAt: new Date(),
			},
		};

		await storageService.saveProject({ project: updatedProject });

		if (active?.metadata.id === id) {
			setActive(updatedProject);
			notify();
		}

		updateMetadata(updatedProject);
	} catch (error) {
		console.error("Failed to rename project:", error);
		toast.error("Failed to rename project", {
			description:
				error instanceof Error ? error.message : "Please try again",
		});
	}
}

export async function duplicateProjectsInStorage({
	ids,
	getSavedProjects,
	updateMetadata,
}: {
	ids: string[];
	getSavedProjects: () => TProjectMetadata[];
	updateMetadata: (project: TProject) => void;
}): Promise<string[]> {
	const uniqueIds = Array.from(new Set(ids));
	if (uniqueIds.length === 0) return [];

	try {
		const plans = await executeDuplicateProjects({
			uniqueIds,
			savedProjects: getSavedProjects(),
		});

		for (const { newProject } of plans) {
			updateMetadata(newProject);
		}

		return plans.map((plan) => plan.newProjectId);
	} catch (error) {
		console.error("Failed to duplicate projects:", error);
		toast.error("Failed to duplicate projects", {
			description:
				error instanceof Error ? error.message : "Please try again",
		});
		throw error;
	}
}
