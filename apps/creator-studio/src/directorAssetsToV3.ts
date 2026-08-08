import type { TProject } from '@v3/project/types';
import { buildElementFromMedia, buildLibraryAudioElement } from '@v3/timeline/element-utils';
import type { AudioElement, AudioTrack, ImageElement } from '@v3/timeline/types';
import { generateUUID } from '@v3/utils/id';
import { mediaTimeFromSeconds } from '@v3/wasm';
import type { CreatorProject } from './contracts';
import {
  buildDirectorTimeline,
  resolveAudioSourceRange,
} from './directorTimeline';
import type { AudioMetadataByAssetId } from './mediaMetadata';

const MAX_AUDIO_BLOCKS_PER_SCENE = 64;

function audioElement({
  path,
  name,
  sourceUrl,
  startSec,
  durationSec,
  sourceStartSec,
  sourceDurationSec,
  gainDb,
}: {
  path: string;
  name: string;
  sourceUrl: (path: string) => string;
  startSec: number;
  durationSec: number;
  sourceStartSec: number;
  sourceDurationSec: number;
  gainDb: number;
}): AudioElement {
  const element = buildLibraryAudioElement({
    sourceUrl: sourceUrl(path),
    name,
    duration: mediaTimeFromSeconds({ seconds: durationSec }),
    startTime: mediaTimeFromSeconds({ seconds: startSec }),
  });
  return {
    ...element,
    id: generateUUID(),
    trimStart: mediaTimeFromSeconds({ seconds: sourceStartSec }),
    trimEnd: mediaTimeFromSeconds({
      seconds: Math.max(0, sourceDurationSec - sourceStartSec - durationSec),
    }),
    sourceDuration: mediaTimeFromSeconds({ seconds: sourceDurationSec }),
    params: { ...element.params, volume: gainDb },
  };
}

function audioTrack(name: string, elements: AudioElement[]): AudioTrack | null {
  return elements.length === 0 ? null : {
    id: generateUUID(),
    name,
    type: 'audio',
    muted: false,
    elements,
  };
}

export function addDirectorAssetsToV3({
  timeline,
  project,
  sourceUrl,
  audioMetadataByAssetId,
}: {
  timeline: TProject;
  project: CreatorProject;
  sourceUrl: (path: string) => string;
  audioMetadataByAssetId: AudioMetadataByAssetId;
}): TProject {
  const plan = project.directorPlan;
  const scene = timeline.scenes[0];
  if (!plan || !scene) return timeline;

  const images: ImageElement[] = [];
  const voice: AudioElement[] = [];
  const music: AudioElement[] = [];
  const sfx: AudioElement[] = [];
  const legacyAudio: AudioElement[] = [];
  const timelinePlan = buildDirectorTimeline(project, audioMetadataByAssetId);
  for (const planned of timelinePlan.scenes) {
    const { scene: plannedScene, assets } = planned;
    const hasVideo = assets.some(({ asset, use }) => use.role === 'visual' && asset.kind === 'video');
    const selectedImages = hasVideo
      ? []
      : assets.filter(({ asset, use }) => use.role === 'visual' && asset.kind === 'image');

    const imageDuration = selectedImages.length > 0
      ? planned.durationSec / selectedImages.length
      : 0;
    selectedImages.forEach(({ asset }, index) => {
      const element = buildElementFromMedia({
        mediaId: asset.id,
        mediaType: 'image',
        name: asset.name,
        duration: mediaTimeFromSeconds({ seconds: imageDuration }),
        startTime: mediaTimeFromSeconds({ seconds: planned.startSec + index * imageDuration }),
      });
      if (element.type === 'image') images.push({ ...element, id: generateUUID() });
    });

    let audioBlockCount = 0;
    if (planned.voice?.kind === 'tts') {
      const { artifact } = planned.voice;
      voice.push(audioElement({
        path: artifact.path,
        name: `TTS · ${plannedScene.title}`,
        sourceUrl,
        startSec: planned.startSec,
        durationSec: artifact.durationSec,
        sourceStartSec: 0,
        sourceDurationSec: artifact.durationSec,
        gainDb: 0,
      }));
      audioBlockCount += 1;
    } else if (planned.voice?.kind === 'imported') {
      const { asset, use } = planned.voice.planned;
      const metadata = audioMetadataByAssetId.get(asset.id);
      if (!metadata) throw new Error(`Chưa đọc được metadata audio: ${asset.name}`);
      const range = resolveAudioSourceRange({ asset, use, metadata });
      voice.push(audioElement({
        path: asset.path,
        name: `Voiceover · ${asset.name}`,
        sourceUrl,
        startSec: planned.startSec,
        durationSec: range.durationSec,
        sourceStartSec: range.sourceStartSec,
        sourceDurationSec: metadata.durationSec,
        gainDb: use.gainDb,
      }));
      audioBlockCount += 1;
    }

    for (const { asset, use } of assets) {
      if (use.role !== 'music' && use.role !== 'sfx' && use.role !== 'audio') continue;
      const metadata = audioMetadataByAssetId.get(asset.id);
      if (!metadata) throw new Error(`Chưa đọc được metadata audio: ${asset.name}`);
      const range = resolveAudioSourceRange({ asset, use, metadata });
      const repeatCount = use.loop ? Math.ceil(planned.durationSec / range.durationSec) : 1;
      if (audioBlockCount + repeatCount > MAX_AUDIO_BLOCKS_PER_SCENE) {
        throw new Error(`Cảnh ${plannedScene.id} cần quá nhiều audio block`);
      }
      let placedSec = 0;
      for (let repeat = 0; repeat < repeatCount; repeat += 1) {
        const durationSec = Math.min(range.durationSec, planned.durationSec - placedSec);
        if (durationSec <= 0) break;
        const element = audioElement({
          path: asset.path,
          name: asset.name,
          sourceUrl,
          startSec: planned.startSec + placedSec,
          durationSec,
          sourceStartSec: range.sourceStartSec,
          sourceDurationSec: metadata.durationSec,
          gainDb: use.gainDb,
        });
        if (use.role === 'music') music.push(element);
        else if (use.role === 'sfx') sfx.push(element);
        else legacyAudio.push(element);
        placedSec += durationSec;
      }
      audioBlockCount += repeatCount;
    }
  }

  const addedTracks = [
    audioTrack('Voice', voice),
    audioTrack('Music', music),
    audioTrack('SFX', sfx),
    audioTrack('Legacy audio', legacyAudio),
  ].filter((track): track is AudioTrack => track !== null);
  if (images.length === 0 && addedTracks.length === 0) return timeline;
  return {
    ...timeline,
    scenes: timeline.scenes.map((item, index) => index !== 0 ? item : {
      ...item,
      tracks: {
        ...item.tracks,
        main: {
          ...item.tracks.main,
          elements: [...item.tracks.main.elements, ...images]
            .sort((left, right) => left.startTime - right.startTime),
        },
        audio: [...item.tracks.audio, ...addedTracks],
      },
    }),
  };
}
