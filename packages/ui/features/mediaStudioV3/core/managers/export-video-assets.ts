import type { SceneTracks } from '@v3/timeline/types';

export function collectUsedVideoMediaIds(tracks: SceneTracks): Set<string> {
  const ids = new Set<string>();
  for (const element of tracks.main.elements) {
    if (element.type === 'video') ids.add(element.mediaId);
  }
  for (const track of tracks.overlay) {
    if (track.type !== 'video') continue;
    for (const element of track.elements) {
      if (element.type === 'video') ids.add(element.mediaId);
    }
  }
  return ids;
}
