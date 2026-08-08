/**
 * Persist cluster — save project / media / sounds.
 */
import type { TProject } from "@v3/project/types";
import {
	coerceMediaTime,
	sanitizeSceneTracks,
	sanitizeTimelineViewState,
	sanitizeTProject,
} from "@v3/timeline/sanitize-media-time";
import { getProjectDurationFromScenes } from "@v3/timeline/scenes";
import type { MediaAsset } from "@v3/media/types";
import type { SavedSoundsData, SavedSound, SoundEffect } from "@v3/sounds/types";
import type { IndexedDBAdapter } from "./indexeddb-adapter";
import type { OPFSAdapter } from "./opfs-adapter";
import {
	StorageQuotaExceededError,
	isStorageQuotaExceededError,
} from "./quota";
import type {
	MediaAssetData,
	SerializedProject,
	SerializedScene,
} from "./types";
import { stripAudioBuffers } from "./normalizer";

export async function persistProject({
	projectsAdapter,
	project,
}: {
	projectsAdapter: IndexedDBAdapter<SerializedProject>;
	project: TProject;
}): Promise<void> {
	const sanitized = sanitizeTProject(project);
	const sanitizedScenes = sanitized.scenes.map((scene) => ({
		...scene,
		tracks: sanitizeSceneTracks(scene.tracks),
	}));
	const duration =
		coerceMediaTime(sanitized.metadata.duration) ||
		getProjectDurationFromScenes({ scenes: sanitizedScenes });
	const serializedScenes: SerializedScene[] = sanitizedScenes.map((scene) => ({
		id: scene.id,
		name: scene.name,
		isMain: scene.isMain,
		tracks: stripAudioBuffers({ tracks: scene.tracks }),
		bookmarks: scene.bookmarks,
		createdAt: scene.createdAt.toISOString(),
		updatedAt: scene.updatedAt.toISOString(),
	}));

	const serializedProject: SerializedProject = {
		metadata: {
			id: sanitized.metadata.id,
			name: sanitized.metadata.name,
			thumbnail: sanitized.metadata.thumbnail,
			duration,
			createdAt: sanitized.metadata.createdAt.toISOString(),
			updatedAt: sanitized.metadata.updatedAt.toISOString(),
		},
		scenes: serializedScenes,
		currentSceneId: sanitized.currentSceneId,
		settings: sanitized.settings,
		version: sanitized.version,
		timelineViewState: sanitizeTimelineViewState(sanitized.timelineViewState),
	};

	await projectsAdapter.set({
		key: sanitized.metadata.id,
		value: serializedProject,
	});
}

export async function persistMediaAsset({
	mediaMetadataAdapter,
	mediaAssetsAdapter,
	projectId,
	mediaAsset,
	isQuotaExceededError,
}: {
	mediaMetadataAdapter: IndexedDBAdapter<MediaAssetData>;
	mediaAssetsAdapter: OPFSAdapter;
	projectId: string;
	mediaAsset: MediaAsset;
	isQuotaExceededError: (args: { error: unknown }) => boolean;
}): Promise<void> {
	void projectId;

	const metadata: MediaAssetData = {
		id: mediaAsset.id,
		name: mediaAsset.name,
		type: mediaAsset.type,
		size: mediaAsset.file.size,
		lastModified: mediaAsset.file.lastModified,
		width: mediaAsset.width,
		height: mediaAsset.height,
		duration: mediaAsset.duration,
		thumbnailUrl: mediaAsset.thumbnailUrl,
		ephemeral: mediaAsset.ephemeral,
		sourceUrl: mediaAsset.url,
	};

	try {
		if (!mediaAsset.ephemeral) {
			await mediaAssetsAdapter.set({
				key: mediaAsset.id,
				value: mediaAsset.file,
			});
		}
		await mediaMetadataAdapter.set({
			key: mediaAsset.id,
			value: metadata,
		});
	} catch (error) {
		try {
			await mediaAssetsAdapter.remove(mediaAsset.id);
		} catch {
			// Ignore cleanup failures so the original storage error is preserved.
		}

		if (isQuotaExceededError({ error })) {
			throw new StorageQuotaExceededError({
				requiredBytes: mediaAsset.file.size,
			});
		}

		throw error;
	}
}

export async function persistSoundEffect({
	savedSoundsAdapter,
	loadSavedSounds,
	soundEffect,
}: {
	savedSoundsAdapter: IndexedDBAdapter<SavedSoundsData>;
	loadSavedSounds: () => Promise<SavedSoundsData>;
	soundEffect: SoundEffect;
}): Promise<void> {
	const currentData = await loadSavedSounds();

	if (currentData.sounds.some((sound) => sound.id === soundEffect.id)) {
		return;
	}

	const savedSound: SavedSound = {
		id: soundEffect.id,
		name: soundEffect.name,
		username: soundEffect.username,
		previewUrl: soundEffect.previewUrl,
		downloadUrl: soundEffect.downloadUrl,
		duration: soundEffect.duration,
		tags: soundEffect.tags,
		license: soundEffect.license,
		savedAt: new Date().toISOString(),
	};

	const updatedData: SavedSoundsData = {
		sounds: [...currentData.sounds, savedSound],
		lastModified: new Date().toISOString(),
	};

	await savedSoundsAdapter.set({
		key: "user-sounds",
		value: updatedData,
	});
}

export async function removePersistedSound({
	savedSoundsAdapter,
	loadSavedSounds,
	soundId,
}: {
	savedSoundsAdapter: IndexedDBAdapter<SavedSoundsData>;
	loadSavedSounds: () => Promise<SavedSoundsData>;
	soundId: number;
}): Promise<void> {
	const currentData = await loadSavedSounds();

	const updatedData: SavedSoundsData = {
		sounds: currentData.sounds.filter((sound) => sound.id !== soundId),
		lastModified: new Date().toISOString(),
	};

	await savedSoundsAdapter.set({
		key: "user-sounds",
		value: updatedData,
	});
}
