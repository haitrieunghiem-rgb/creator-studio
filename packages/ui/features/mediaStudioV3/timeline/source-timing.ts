import type { MediaAsset } from '@v3/media/types';
import type { TProject } from '@v3/project/types';
import type { VideoElement, VideoTrack } from '@v3/timeline';
import { mediaTimeFromSeconds, mediaTimeToSeconds } from '@v3/wasm';

export interface VideoSourceTiming {
  sourceDurationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  visibleSourceSpanSec: number;
}

function finitePositive(value: number | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

export function resolveVideoSourceTiming(
  element: VideoElement,
  mediaDurationSec?: number,
): VideoSourceTiming {
  const clipSec = Math.max(0, mediaTimeToSeconds({ time: element.duration }));
  const rate = finitePositive(element.retime?.rate) ?? 1;
  const visibleSourceSpanSec = clipSec * rate;
  const rawTrimStartSec = Math.max(0, mediaTimeToSeconds({ time: element.trimStart }));
  const rawTrimEndSec = Math.max(0, mediaTimeToSeconds({ time: element.trimEnd }));
  const declaredDurationSec = element.sourceDuration
    ? Math.max(0, mediaTimeToSeconds({ time: element.sourceDuration }))
    : 0;
  const derivedDurationSec = rawTrimStartSec + visibleSourceSpanSec + rawTrimEndSec;
  const actualDurationSec = finitePositive(mediaDurationSec);
  const sourceDurationSec = Math.max(
    visibleSourceSpanSec,
    actualDurationSec ?? Math.max(declaredDurationSec, derivedDurationSec),
  );
  const trimStartSec = Math.min(rawTrimStartSec, Math.max(0, sourceDurationSec - visibleSourceSpanSec));
  const trimEndSec = Math.max(0, sourceDurationSec - trimStartSec - visibleSourceSpanSec);
  return { sourceDurationSec, trimStartSec, trimEndSec, visibleSourceSpanSec };
}

export function buildVideoSourceSlipPatch(
  element: VideoElement,
  mediaDurationSec: number | undefined,
  deltaSourceSec: number,
): Partial<VideoElement> {
  const timing = resolveVideoSourceTiming(element, mediaDurationSec);
  const maximumStartSec = Math.max(0, timing.sourceDurationSec - timing.visibleSourceSpanSec);
  const trimStartSec = Math.max(
    0,
    Math.min(maximumStartSec, timing.trimStartSec + deltaSourceSec),
  );
  return {
    trimStart: mediaTimeFromSeconds({ seconds: trimStartSec }),
    trimEnd: mediaTimeFromSeconds({
      seconds: Math.max(0, timing.sourceDurationSec - trimStartSec - timing.visibleSourceSpanSec),
    }),
    sourceDuration: mediaTimeFromSeconds({ seconds: timing.sourceDurationSec }),
  };
}

function hydrateTrack(track: VideoTrack, durations: Map<string, number>): VideoTrack {
  let changed = false;
  const elements = track.elements.map((element) => {
    if (element.type !== 'video') return element;
    const duration = durations.get(element.mediaId);
    if (!duration) return element;
    const patch = buildVideoSourceSlipPatch(element, duration, 0);
    if (
      patch.trimStart === element.trimStart
      && patch.trimEnd === element.trimEnd
      && patch.sourceDuration === element.sourceDuration
    ) return element;
    changed = true;
    return { ...element, ...patch } as VideoElement;
  });
  return changed ? { ...track, elements } : track;
}

export function hydrateProjectVideoSourceTiming({
  project,
  mediaAssets,
}: {
  project: TProject;
  mediaAssets: ReadonlyArray<Pick<MediaAsset, 'id' | 'type' | 'duration'>>;
}): TProject {
  const durations = new Map(mediaAssets
    .filter((asset) => asset.type === 'video' && finitePositive(asset.duration))
    .map((asset) => [asset.id, asset.duration!]));
  if (durations.size === 0) return project;
  return {
    ...project,
    scenes: project.scenes.map((scene) => ({
      ...scene,
      tracks: {
        ...scene.tracks,
        main: hydrateTrack(scene.tracks.main, durations),
        overlay: scene.tracks.overlay.map((track) => (
          track.type === 'video' ? hydrateTrack(track, durations) : track
        )),
      },
    })),
  };
}
