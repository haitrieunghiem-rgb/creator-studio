import {
	IndexedDBAdapter,
	deleteDatabase,
} from "@v3/services/storage/indexeddb-adapter";
import type { StorageMigration } from "./base";
import type { ProjectRecord } from "./transformers/types";
import { getProjectId, isRecord } from "./transformers/utils";

export interface StorageMigrationFailure {
	projectId: string;
	projectName: string | null;
	failedAtVersion: number;
	targetVersion: number;
	error: string;
}

export interface StorageMigrationResult {
	ok: boolean;
	migratedCount: number;
	totalProjects: number;
	failedProjects: string[];
	failures: StorageMigrationFailure[];
}

export interface MigrationProgress {
	isMigrating: boolean;
	fromVersion: number | null;
	toVersion: number | null;
	projectName: string | null;
}

let hasCleanedUpMetaDb = false;

const MIN_MIGRATION_DISPLAY_MS = 1000;

export async function runStorageMigrations({
	migrations,
	onProgress,
}: {
	migrations: StorageMigration[];
	onProgress?: (progress: MigrationProgress) => void;
}): Promise<StorageMigrationResult> {
	// One-time cleanup: delete the old global version database
	if (!hasCleanedUpMetaDb) {
		try {
			await deleteDatabase({ dbName: "video-editor-meta" });
		} catch {
			// Ignore errors - DB might not exist
		}
		hasCleanedUpMetaDb = true;
	}

	const projectsAdapter = new IndexedDBAdapter<ProjectRecord>({
		dbName: "video-editor-projects",
		storeName: "projects",
		version: 1,
	});

	const orderedMigrations = [...migrations].sort((a, b) => a.from - b.from);
	let migratedCount = 0;
	let migrationStartTime: number | null = null;
	const failures: StorageMigrationFailure[] = [];
	let totalProjects = 0;

	try {
		const projects = await projectsAdapter.getAll();
		totalProjects = projects.length;

		for (const project of projects) {
			if (typeof project !== "object" || project === null) {
				continue;
			}

			let projectRecord = project as ProjectRecord;
			const projectId = getProjectId({ project: projectRecord });
			if (!projectId) {
				continue;
			}

			let currentVersion = getProjectVersion({ project: projectRecord });
			const targetVersion = orderedMigrations.at(-1)?.to ?? currentVersion;

			if (currentVersion >= targetVersion) {
				continue;
			}

			// Track when we first showed the migration dialog
			if (migrationStartTime === null) {
				migrationStartTime = Date.now();
			}

			const projectName = getProjectName({ project: projectRecord });
			onProgress?.({
				isMigrating: true,
				fromVersion: currentVersion,
				toVersion: targetVersion,
				projectName,
			});

			// Per-project try/catch: a failure on one project must NOT abort the
			// entire migration sweep. We log details, tag the stored record as
			// migrationFailed so the project file is preserved (never deleted) for
			// future recovery, and continue to the next project.
			try {
				for (const migration of orderedMigrations) {
					if (migration.from !== currentVersion) {
						continue;
					}

					const result = await migration.run({
						projectId,
						project: projectRecord,
					});

					if (result.skipped) {
						break;
					}

					await projectsAdapter.set({
						key: projectId,
						value: result.project,
					});
					migratedCount++;
					currentVersion = migration.to;
					projectRecord = result.project;
				}
			} catch (error) {
				const errorMessage =
					error instanceof Error ? error.message : String(error);
				console.error(
					"[storage-migrations] Project migration failed; preserving record for recovery",
					{
						projectId,
						projectName,
						failedAtVersion: currentVersion,
						targetVersion,
						error,
					},
				);

				failures.push({
					projectId,
					projectName,
					failedAtVersion: currentVersion,
					targetVersion,
					error: errorMessage,
				});

				// Tag the in-memory record so caller/UI can detect partial state.
				// We attempt a best-effort persist of the tag without overwriting
				// any successful intermediate migration steps (projectRecord here
				// reflects the latest successful step).
				try {
					const taggedRecord: ProjectRecord = {
						...projectRecord,
						migrationFailed: true,
						migrationFailedAtVersion: currentVersion,
						migrationFailedReason: errorMessage,
					};
					await projectsAdapter.set({
						key: projectId,
						value: taggedRecord,
					});
				} catch (tagError) {
					// If we can't even write the tag, log but do not throw - we must
					// keep iterating remaining projects.
					console.error(
						"[storage-migrations] Failed to tag project as migrationFailed",
						{ projectId, tagError },
					);
				}

				// Continue to next project (do not rethrow).
				continue;
			}
		}

		// Ensure dialog is visible for minimum time so users can see it
		if (migrationStartTime !== null) {
			const elapsed = Date.now() - migrationStartTime;
			if (elapsed < MIN_MIGRATION_DISPLAY_MS) {
				await new Promise((resolve) =>
					setTimeout(resolve, MIN_MIGRATION_DISPLAY_MS - elapsed),
				);
			}
		}
	} finally {
		// Always fire the final "not migrating" progress event so the UI cannot
		// freeze on the migration dialog, even if getAll() or the min-display
		// delay throws.
		try {
			onProgress?.({
				isMigrating: false,
				fromVersion: null,
				toVersion: null,
				projectName: null,
			});
		} catch (progressError) {
			console.error(
				"[storage-migrations] onProgress finalizer threw",
				progressError,
			);
		}
	}

	return {
		ok: failures.length === 0,
		migratedCount,
		totalProjects,
		failedProjects: failures.map((f) => f.projectId),
		failures,
	};
}

function getProjectVersion({ project }: { project: ProjectRecord }): number {
	const versionValue = project.version;

	// v2 and up - has explicit version field
	if (typeof versionValue === "number") {
		return versionValue;
	}

	// v1 - has scenes array
	const scenesValue = project.scenes;
	if (Array.isArray(scenesValue) && scenesValue.length > 0) {
		return 1;
	}

	// v0 - no scenes
	return 0;
}

function getProjectName({
	project,
}: {
	project: ProjectRecord;
}): string | null {
	const metadata = project.metadata;
	if (isRecord(metadata) && typeof metadata.name === "string") {
		return metadata.name;
	}

	// v0 had name directly on project
	if (typeof project.name === "string") {
		return project.name;
	}

	return null;
}
