import { convertFileSrc } from '@tauri-apps/api/core';
import type { MediaAsset as StudioMediaAsset } from '@v3/media/types';
import type { TProject } from '@v3/project/types';
import { edlToV3Project, type EdlMediaEntry } from '@v3/services/edlToV3Project';
import { getMimeType } from '@v3/services/mediaFileResolver';
import { storageService } from '@v3/services/storage/service';
import { videoCache } from '@v3/services/video-cache/service';
import type { AudioElement, OverlayTrack, VideoTrack } from '@v3/timeline/types';
import type { CreatorProject, MediaAsset } from './contracts';
import { directorPlanToEdl } from './directorPlanToEdl';
import { addDirectorAssetsToV3 } from './directorAssetsToV3';
import {
  probeAudioMetadata,
  probeVideoMetadata,
  type AudioMetadata,
  type AudioMetadataByAssetId,
  type VideoMetadata,
  type VideoMetadataByAssetId,
} from './mediaMetadata';
import { getCreatorStudioProjectId } from './studioProjectId';
import { applyProductionRecipeToProject } from './productionRecipe';
import { creatorHost } from './creatorHost';
import { creatorStudioProjectName, syncStoredStudioProjectName } from './studioProjectName';

const importFlights = new Map<string, Promise<string>>();

type MediaBinding = {
  entry: EdlMediaEntry;
  asset: MediaAsset;
  url: string;
  metadata?: VideoMetadata;
};

function normalizedPath(path: string): string {
  return path.replaceAll('/', '\\').toLowerCase();
}

function remapVideoTrack(track: VideoTrack, mediaIds: Map<string, string>): VideoTrack {
  return {
    ...track,
    elements: track.elements.map((element) => ({
      ...element,
      mediaId: mediaIds.get(element.mediaId) ?? element.mediaId,
    })),
  };
}

function remapOverlayTrack(track: OverlayTrack, mediaIds: Map<string, string>): OverlayTrack {
  return track.type === 'video' ? remapVideoTrack(track, mediaIds) : track;
}

function remapAudioElement(element: AudioElement, mediaIds: Map<string, string>): AudioElement {
  return element.sourceType === 'upload'
    ? { ...element, mediaId: mediaIds.get(element.mediaId) ?? element.mediaId }
    : element;
}

function remapProjectMedia(project: TProject, mediaIds: Map<string, string>): TProject {
  return {
    ...project,
    scenes: project.scenes.map((scene) => ({
      ...scene,
      tracks: {
        main: remapVideoTrack(scene.tracks.main, mediaIds),
        overlay: scene.tracks.overlay.map((track) => remapOverlayTrack(track, mediaIds)),
        audio: scene.tracks.audio.map((track) => ({
          ...track,
          elements: track.elements.map((element) => remapAudioElement(element, mediaIds)),
        })),
      },
    })),
  };
}

function catalogAsset(entry: EdlMediaEntry, assetsByPath: Map<string, MediaAsset>): MediaAsset {
  const asset = assetsByPath.get(normalizedPath(entry.filePath));
  if (!asset) throw new Error(`Media của timeline không còn trong catalog: ${entry.filePath}`);
  return asset;
}

async function assertReadable({ asset, url }: MediaBinding): Promise<void> {
  if (asset.sizeBytes <= 0) throw new Error(`Media rỗng: ${asset.path}`);
  try {
    const response = await fetch(url, { headers: { Range: 'bytes=0-0' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    await response.body?.cancel();
  } catch (reason) {
    const detail = reason instanceof Error ? reason.message : String(reason);
    throw new Error(`Không đọc được media đã chọn: ${asset.path} (${detail})`);
  }
}

async function ensureVideoAssetsReady(mediaAssets: StudioMediaAsset[]): Promise<void> {
  for (const mediaAsset of mediaAssets) {
    if (mediaAsset.type !== 'video' || !mediaAsset.url) continue;
    await videoCache.ensureReadyAt({
      mediaId: mediaAsset.id,
      file: mediaAsset.file,
      url: mediaAsset.url,
      time: 0,
    });
  }
}

type ReferencedMediaMetadata = {
  audio: AudioMetadataByAssetId;
  video: VideoMetadataByAssetId;
};

async function probeReferencedMedia(project: CreatorProject): Promise<ReferencedMediaMetadata> {
  const referencedIds = new Set(
    project.directorPlan?.scenes.flatMap((scene) => scene.assetUses.map((use) => use.assetId)) ?? [],
  );
  const videos = project.assets.filter(
    (asset) => referencedIds.has(asset.id) && asset.kind === 'video',
  );
  const audioAssets = project.assets.filter(
    (asset) => referencedIds.has(asset.id) && asset.kind === 'audio',
  );
  const metadata = new Map<string, VideoMetadata>();
  for (const asset of videos) {
    metadata.set(asset.id, await probeVideoMetadata({
      name: asset.name,
      url: convertFileSrc(asset.path),
    }));
  }
  const audioMetadata = new Map<string, AudioMetadata>();
  for (const asset of audioAssets) {
    audioMetadata.set(asset.id, await probeAudioMetadata({
      name: asset.name,
      url: convertFileSrc(asset.path),
    }));
  }
  return { audio: audioMetadata, video: metadata };
}

async function importDirectorPlan(project: CreatorProject, studioProjectId: string): Promise<string> {
  const studioName = creatorStudioProjectName(
    project,
    project.directorPlan?.projectTitle || project.name,
  );
  const metadata = await probeReferencedMedia(project);
  const metadataByAssetId = metadata.video;
  const converted = edlToV3Project(
    directorPlanToEdl(project, metadataByAssetId, metadata.audio),
    studioName,
  );
  const assetsByPath = new Map(
    project.assets.map((asset) => [normalizedPath(asset.path), asset]),
  );
  const bindings: MediaBinding[] = converted.mediaEntries.map((entry) => {
    const asset = catalogAsset(entry, assetsByPath);
    return {
      entry,
      asset,
      url: convertFileSrc(asset.path),
      metadata: metadataByAssetId.get(asset.id),
    };
  });
  for (const binding of bindings) await assertReadable(binding);

  const mediaIds = new Map<string, string>();
  for (const { entry, asset } of bindings) {
    mediaIds.set(entry.mediaId, asset.id);
  }
  const mediaAssets: StudioMediaAsset[] = project.assets.flatMap((asset) => {
    if (asset.kind !== 'video' && asset.kind !== 'audio' && asset.kind !== 'image') return [];
    const assetMetadata = metadataByAssetId.get(asset.id);
    const duration = assetMetadata?.durationSec ?? metadata.audio.get(asset.id)?.durationSec;
    const entry: EdlMediaEntry = {
      mediaId: asset.id,
      filePath: asset.path,
      kind: asset.kind,
      name: asset.name,
    };
    return {
      id: asset.id,
      name: asset.name,
      type: asset.kind,
      file: new File([], asset.name, {
        type: getMimeType(entry),
        lastModified: project.updatedAtMs,
      }),
      url: convertFileSrc(asset.path),
      duration,
      width: assetMetadata?.width,
      height: assetMetadata?.height,
      hasAudio: assetMetadata?.hasAudio,
      ephemeral: true,
    };
  });
  await Promise.all(mediaAssets.map((mediaAsset) => storageService.saveMediaAsset({
    projectId: studioProjectId,
    mediaAsset,
  })));
  const referencedVideoAssets = mediaAssets.filter((asset) => metadataByAssetId.has(asset.id));
  const existing = await storageService.loadProject({ id: studioProjectId });
  if (existing) {
    await ensureVideoAssetsReady(referencedVideoAssets);
    await syncStoredStudioProjectName(existing.project, studioName);
    return studioProjectId;
  }

  const now = new Date();
  const timeline = applyProductionRecipeToProject(addDirectorAssetsToV3({
    timeline: remapProjectMedia(converted.project, mediaIds),
    project,
    sourceUrl: convertFileSrc,
    audioMetadataByAssetId: metadata.audio,
  }), project.directorPlan!.productionRecipe);
  timeline.metadata = {
    ...timeline.metadata,
    id: studioProjectId,
    name: studioName,
    createdAt: now,
    updatedAt: now,
  };

  await ensureVideoAssetsReady(referencedVideoAssets);
  await storageService.saveProject({ project: timeline });
  return studioProjectId;
}

export async function loadDirectorPlanIntoV3(project: CreatorProject): Promise<string> {
  await creatorHost.verifySourceBindings(project.id, project.updatedAtMs);
  const studioProjectId = await getCreatorStudioProjectId(project);
  const activeFlight = importFlights.get(studioProjectId);
  if (activeFlight) {
    const importedProjectId = await activeFlight;
    await creatorHost.verifySourceBindings(project.id, project.updatedAtMs);
    return importedProjectId;
  }

  const flight = importDirectorPlan(project, studioProjectId);
  importFlights.set(studioProjectId, flight);
  try {
    const importedProjectId = await flight;
    await creatorHost.verifySourceBindings(project.id, project.updatedAtMs);
    return importedProjectId;
  } finally {
    if (importFlights.get(studioProjectId) === flight) {
      importFlights.delete(studioProjectId);
    }
  }
}
