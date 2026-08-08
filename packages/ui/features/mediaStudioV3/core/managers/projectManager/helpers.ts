/**
 * Pure helper functions for ProjectManager.
 * Extracted from project-manager.ts — pure code movement, no logic changes.
 * No `this` references; all state is passed explicitly.
 */

import type { TProjectMetadata, TProjectSortKey, TProjectSortOption } from "@v3/project/types";

// ---------------------------------------------------------------------------
// Duplicate helpers
// ---------------------------------------------------------------------------

/**
 * Parses a project name that may have a leading "(N) " prefix.
 * Returns the base name (without prefix) and the number (or null if no prefix).
 *
 * Examples:
 *   "My Project"      → { baseName: "My Project", number: null }
 *   "(2) My Project"  → { baseName: "My Project", number: 2 }
 */
export function getDuplicateBaseName({ name }: { name: string }): {
	baseName: string;
	number: number | null;
} {
	const match = name.match(/^\((\d+)\)\s+(.+)$/);
	const number = match ? Number.parseInt(match[1]!, 10) : null;
	const baseName = match ? match[2]! : name;
	return { baseName, number };
}

// ---------------------------------------------------------------------------
// Filter + sort helpers
// ---------------------------------------------------------------------------

/**
 * Filters a list of project metadata by a case-insensitive search query,
 * then sorts by the given sort option ("key-asc" / "key-desc").
 *
 * Pure function — no side effects.
 */
export function filterAndSortProjects({
	projects,
	searchQuery,
	sortOption,
}: {
	projects: TProjectMetadata[];
	searchQuery: string;
	sortOption: TProjectSortOption;
}): TProjectMetadata[] {
	const filteredProjects = projects.filter((project) =>
		project.name.toLowerCase().includes(searchQuery.toLowerCase()),
	);

	const [key, order] = sortOption.split("-") as [TProjectSortKey, "asc" | "desc"];

	return [...filteredProjects].sort((a, b) => {
		const aValue = a[key];
		const bValue = b[key];

		if (order === "asc") {
			if (aValue < bValue) return -1;
			if (aValue > bValue) return 1;
			return 0;
		}
		if (aValue > bValue) return -1;
		if (aValue < bValue) return 1;
		return 0;
	});
}
