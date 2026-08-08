/**
 * Exported types for ProjectManager.
 * Extracted from project-manager.ts — pure code movement, no logic changes.
 */

export interface MigrationState {
	isMigrating: boolean;
	fromVersion: number | null;
	toVersion: number | null;
	projectName: string | null;
}
