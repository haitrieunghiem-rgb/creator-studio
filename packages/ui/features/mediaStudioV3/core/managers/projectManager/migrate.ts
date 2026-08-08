/**
 * Storage migration runner for ProjectManager.
 */
import {
	migrations,
	runStorageMigrations,
	type MigrationProgress,
} from "@v3/services/storage/migrations";
import type { MigrationState } from "./types";

export async function runProjectStorageMigrations({
	onProgress,
}: {
	onProgress: (progress: MigrationProgress) => void;
}): Promise<void> {
	await runStorageMigrations({
		migrations,
		onProgress,
	});
}

export function createIdleMigrationState(): MigrationState {
	return {
		isMigrating: false,
		fromVersion: null,
		toVersion: null,
		projectName: null,
	};
}
