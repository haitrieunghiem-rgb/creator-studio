/**
 * Load cluster — project / media / sounds deserialization.
 */
import type { TProject, TProjectMetadata } from "@v3/project/types";
import {
	coerceMediaTime,
	sanitizeSceneTracks,
	sanitizeTProject,
} from "@v3/timeline/sanitize-media-time";
import { getProjectDurationFromScenes } from "@v3/timeline/scenes";
import type { MediaAsset } from "@v3/media/types";
import type { SavedSoundsData } from "@v3/sounds/types";
import type { IndexedDBAdapter } from "./indexeddb-adapter";
import type { OPFSAdapter } from "./opfs-adapter";
import type { MediaAssetData, SerializedProject } from "./types";
import { normalizeBookmarks, normalizeProjectFps } from "./normalizer";

export function deserializeProject({
	serializedProject,
	id,
}: {
	serializedProject: SerializedProject;
	id: string;
}): { project: TProject } | null {
	if (
		typeof serializedProject !== "object" ||
		serializedProject === null ||
		typeof serializedProject.metadata !== "object" ||
		serializedProject.metadata === null
	) {
		console.warn(
			"[storage] Skipping malformed project entry (missing metadata):",
			{ id, entry: serializedProject },
		);
		return null;
	}

	const scenes =
		serializedProject.scenes?.map((scene) => ({
			id: scene.id,
			name: scene.name,
			isMain: scene.isMain,
			tracks: sanitizeSceneTracks(scene.tracks),
			bookmarks: normalizeBookmarks({ raw: scene.bookmarks }),
			createdAt: new Date(scene.createdAt),
			updatedAt: new Date(scene.updatedAt),
		})) ?? [];

	const durationFromMeta = coerceMediaTime(serializedProject.metadata.duration);
	const durationFromScenes = getProjectDurationFromScenes({ scenes });

	const project: TProject = sanitizeTProject({
		metadata: {
			id: serializedProject.metadata.id,
			name: serializedProject.metadata.name,
			thumbnail: serializedProject.metadata.thumbnail,
			duration: durationFromMeta > 0 ? durationFromMeta : durationFromScenes,
			createdAt: new Date(serializedProject.metadata.createdAt),
			updatedAt: new Date(serializedProject.metadata.updatedAt),
		},
		scenes,
		currentSceneId: serializedProject.currentSceneId || "",
		settings: {
			...serializedProject.settings,
			fps: normalizeProjectFps(serializedProject.settings?.fps),
		},
		version: serializedProject.version,
		timelineViewState: serializedProject.timelineViewState,
	});

	return { project };
}

export function deserializeProjectMetadata(
	serializedProject: SerializedProject,
): TProjectMetadata | null {
	if (
		typeof serializedProject !== "object" ||
		serializedProject === null ||
		typeof serializedProject.metadata !== "object" ||
		serializedProject.metadata === null
	) {
		console.warn(
			"[storage] Skipping malformed project entry (missing metadata):",
			serializedProject,
		);
		return null;
	}

	return {
		id: serializedProject.metadata.id,
		name: serializedProject.metadata.name,
		thumbnail: serializedProject.metadata.thumbnail,
		duration: coerceMediaTime(
			serializedProject.metadata.duration ??
				getProjectDurationFromScenes({
					scenes: (serializedProject.scenes ?? []).map((scene) => ({
						...scene,
						tracks: sanitizeSceneTracks(scene.tracks),
						bookmarks: normalizeBookmarks({ raw: scene.bookmarks }),
						createdAt: new Date(scene.createdAt),
						updatedAt: new Date(scene.updatedAt),
					})),
				}),
		),
		createdAt: new Date(serializedProject.metadata.createdAt),
		updatedAt: new Date(serializedProject.metadata.updatedAt),
	};
}

export async function loadMediaAssetFromAdapters({
	mediaMetadataAdapter,
	mediaAssetsAdapter,
	id,
}: {
	mediaMetadataAdapter: IndexedDBAdapter<MediaAssetData>;
	mediaAssetsAdapter: OPFSAdapter;
	id: string;
}): Promise<MediaAsset | null> {
	const [file, metadata] = await Promise.all([
		mediaAssetsAdapter.get(id),
		mediaMetadataAdapter.get(id),
	]);

	if (!metadata) return null;

	if (!file) {
		if (!metadata.sourceUrl) return null;
		const mime =
			metadata.type === "video"
				? "video/mp4"
				: metadata.type === "audio"
					? "audio/mpeg"
					: "application/octet-stream";
		return {
			id: metadata.id,
			name: metadata.name,
			type: metadata.type,
			file: new File([], metadata.name, { type: mime }),
			url: metadata.sourceUrl,
			width: metadata.width,
			height: metadata.height,
			duration: metadata.duration,
			thumbnailUrl: metadata.thumbnailUrl,
			ephemeral: metadata.ephemeral,
		};
	}

	let url: string;
	if (metadata.sourceUrl && (metadata.ephemeral || file.size === 0)) {
		url = metadata.sourceUrl;
	} else if (metadata.type === "image" && (!file.type || file.type === "")) {
		try {
			const text = await file.text();
			if (text.trim().startsWith("<svg")) {
				const svgBlob = new Blob([text], { type: "image/svg+xml" });
				url = URL.createObjectURL(svgBlob);
			} else {
				url = URL.createObjectURL(file);
			}
		} catch {
			url = URL.createObjectURL(file);
		}
	} else {
		url = URL.createObjectURL(file);
	}

	return {
		id: metadata.id,
		name: metadata.name,
		type: metadata.type,
		file,
		url,
		width: metadata.width,
		height: metadata.height,
		duration: metadata.duration,
		thumbnailUrl: metadata.thumbnailUrl,
		ephemeral: metadata.ephemeral,
	};
}

export async function loadSavedSoundsData(
	savedSoundsAdapter: IndexedDBAdapter<SavedSoundsData>,
): Promise<SavedSoundsData> {
	try {
		const savedSoundsData = await savedSoundsAdapter.get("user-sounds");
		return (
			savedSoundsData || {
				sounds: [],
				lastModified: new Date().toISOString(),
			}
		);
	} catch (error) {
		console.error("Failed to load saved sounds:", error);
		return { sounds: [], lastModified: new Date().toISOString() };
	}
}
