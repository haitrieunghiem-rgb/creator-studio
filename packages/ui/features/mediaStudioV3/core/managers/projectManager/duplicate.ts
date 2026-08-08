/**
 * Duplication logic for ProjectManager.
 * Extracted from project-manager.ts — pure code movement, no logic changes.
 *
 * The class method delegates I/O + plan-building here, then calls
 * updateMetadata() on each returned newProject itself (needs `this`).
 */

import type { TProject, TProjectMetadata } from "@v3/project/types";
import { storageService } from "@v3/services/storage/service";
import { toast } from "sonner";
import { generateUUID } from "@v3/utils/id";
import { getDuplicateBaseName } from "./helpers";

export interface DuplicationPlan {
	newProjectId: string;
	newProject: TProject;
	sourceProjectId: string;
}

/**
 * Loads the requested projects, builds duplication plans (with sequential
 * copy-numbers relative to `savedProjects`), persists the new projects +
 * their media assets, and returns the plans so the caller can update state.
 *
 * Throws (and shows a toast) on any error — matches original behaviour.
 */
export async function executeDuplicateProjects({
	uniqueIds,
	savedProjects,
}: {
	uniqueIds: string[];
	savedProjects: TProjectMetadata[];
}): Promise<DuplicationPlan[]> {
	const loadResults = await Promise.all(
		uniqueIds.map(async (projectId) => {
			const result = await storageService.loadProject({ id: projectId });
			return { projectId, project: result?.project ?? null };
		}),
	);

	const missingProjectIds = loadResults
		.filter((result) => !result.project)
		.map((result) => result.projectId);

	if (missingProjectIds.length > 0) {
		toast.error(
			missingProjectIds.length === 1 ? "Project not found" : "Projects not found",
			{
				description:
					missingProjectIds.length === 1
						? "Please try again"
						: "Some projects could not be found",
			},
		);
		throw new Error(`Projects not found: ${missingProjectIds.join(", ")}`);
	}

	const projectsToDuplicate = loadResults.flatMap((result) =>
		result.project ? [result.project] : [],
	);

	// Build per-baseName max-number map from existing saved projects
	const maxNumberByBaseName = new Map<string, number>();
	for (const project of savedProjects) {
		const { baseName, number } = getDuplicateBaseName({ name: project.name });
		if (number === null) continue;
		const currentMax = maxNumberByBaseName.get(baseName);
		if (currentMax === undefined || number > currentMax) {
			maxNumberByBaseName.set(baseName, number);
		}
	}

	const nextNumberByBaseName = new Map<string, number>();
	for (const [baseName, maxNumber] of maxNumberByBaseName) {
		nextNumberByBaseName.set(baseName, maxNumber + 1);
	}

	const duplicationPlans: DuplicationPlan[] = projectsToDuplicate.map((project) => {
		const { baseName } = getDuplicateBaseName({ name: project.metadata.name });
		const nextNumber = nextNumberByBaseName.get(baseName) ?? 1;
		nextNumberByBaseName.set(baseName, nextNumber + 1);

		const newProjectId = generateUUID();
		const newProject: TProject = {
			...project,
			metadata: {
				...project.metadata,
				id: newProjectId,
				name: `(${nextNumber}) ${baseName}`,
				createdAt: new Date(),
				updatedAt: new Date(),
			},
		};

		return { newProjectId, newProject, sourceProjectId: project.metadata.id };
	});

	// Persist new projects
	await Promise.all(
		duplicationPlans.map(({ newProject }) =>
			storageService.saveProject({ project: newProject }),
		),
	);

	// Copy media assets
	await Promise.all(
		duplicationPlans.map(async ({ sourceProjectId, newProjectId }) => {
			const sourceMediaAssets = await storageService.loadAllMediaAssets({
				projectId: sourceProjectId,
			});
			await Promise.all(
				sourceMediaAssets.map((mediaAsset) =>
					storageService.saveMediaAsset({ projectId: newProjectId, mediaAsset }),
				),
			);
		}),
	);

	return duplicationPlans;
}
