/** Sentinel khi Studio chưa có project UUID thật trong IndexedDB. */
export const STUDIO_DEFAULT_PROJECT_SENTINEL = "creator-studio-default";

export function isStudioDefaultProjectSentinel(id: string | null | undefined): boolean {
	return !id || id === STUDIO_DEFAULT_PROJECT_SENTINEL;
}
