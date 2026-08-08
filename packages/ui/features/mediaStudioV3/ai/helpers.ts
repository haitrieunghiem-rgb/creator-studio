import { EditorCore } from '@v3/core';
import { calculateTotalDuration } from '@v3/timeline';
import {
  type MediaTime,
  mediaTimeFromSeconds,
  mediaTimeToSeconds,
} from '@v3/wasm';
import type { TimelineElement, TimelineTrack } from '@v3/timeline/types';

const MAX_SNAPSHOT_ELEMENTS = 500;
const MAX_SNAPSHOT_MEDIA = 500;
const MAX_SNAPSHOT_BYTES = 150 * 1024;
const MAX_PARAM_TEXT_CHARS = 2_000;

function toSeconds(time: MediaTime): number {
  return mediaTimeToSeconds({ time });
}

function fromSeconds(seconds: number): MediaTime {
  return mediaTimeFromSeconds({ seconds });
}

function compactParams(params: Record<string, string | number | boolean>) {
  return Object.fromEntries(Object.entries(params).map(([key, value]) => [
    key,
    typeof value === 'string' && value.length > MAX_PARAM_TEXT_CHARS
      ? `${value.slice(0, MAX_PARAM_TEXT_CHARS)}…`
      : value,
  ]));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function compactMaskParams(value: unknown): unknown {
  if (!isRecord(value)) return {};
  const entries = Object.entries(value)
    .filter(([key]) => key !== 'path')
    .map(([key, item]) => [key, typeof item === 'string' ? item.slice(0, 500) : item]);
  const path = Array.isArray(value.path) ? value.path : [];
  return {
    ...Object.fromEntries(entries),
    pointCount: path.length,
    pointIds: path.slice(0, 200).flatMap((point) =>
      isRecord(point) && typeof point.id === 'string' ? [point.id] : []),
  };
}

function collectKeyframes(value: unknown, output: unknown[], depth = 0): void {
  if (depth > 5 || output.length >= 200) return;
  if (Array.isArray(value)) {
    for (const item of value) collectKeyframes(item, output, depth + 1);
    return;
  }
  if (!isRecord(value)) return;
  if (typeof value.id === 'string' && 'time' in value && 'value' in value) {
    output.push({ id: value.id, time: value.time, value: value.value });
  }
  for (const item of Object.values(value)) collectKeyframes(item, output, depth + 1);
}

function compactAnimations(value: unknown): unknown {
  if (!isRecord(value)) return {};
  return Object.fromEntries(Object.entries(value).slice(0, 100).map(([propertyPath, channel]) => {
    const keyframes: unknown[] = [];
    collectKeyframes(channel, keyframes);
    return [propertyPath, keyframes];
  }));
}

export type EditorVerificationSnapshot = {
  activeProjectId: string | null;
  activeProjectName: string | null;
  activeSceneId: string | null;
  activeSceneName: string | null;
  scenes: Array<{ id: string; name: string; isMain: boolean; durationSec: number }>;
  projectSettings: unknown;
  selection: ReturnType<EditorCore['selection']['getSnapshot']>;
  media: Array<{
    id: string;
    name: string;
    type: string;
    durationSec?: number;
    width?: number;
    height?: number;
    hasAudio?: boolean;
  }>;
  mediaTruncated: boolean;
  elementsTruncated: boolean;
  selectionTruncated: boolean;
  bookmarks: Array<{
    timeSec: number;
    durationSec?: number;
    note?: string;
    color?: string;
  }>;
  tracks: Array<{
    id: string;
    kind: 'main' | 'overlay' | 'audio';
    label?: string;
    muted?: boolean;
    hidden?: boolean;
    elementCount: number;
    elements: Array<{
      id: string;
      name: string;
      kind: string;
      mediaId?: string;
      startSec: number;
      durationSec: number;
      sourceDurationSec?: number;
      trimStartSec: number;
      trimEndSec: number;
      hidden?: boolean;
      sourceAudioEnabled?: boolean;
      retime?: unknown;
      params: Record<string, string | number | boolean>;
      effects: Array<{ id: string; type: string; enabled: boolean; params: unknown }>;
      masks: Array<{ id: string; type: string; params: unknown }>;
      animations: unknown;
    }>;
  }>;
  playheadSec: number;
  canUndo: boolean;
  canRedo: boolean;
};

function summarizeElement(element: TimelineElement): EditorVerificationSnapshot['tracks'][number]['elements'][number] {
  const effects = 'effects' in element && Array.isArray(element.effects)
    ? element.effects.map(({ id, type, enabled, params }) => ({
        id, type, enabled, params: compactParams(params),
      }))
    : [];
  const masks = 'masks' in element && Array.isArray(element.masks)
    ? element.masks.map(({ id, type, params }) => ({ id, type, params: compactMaskParams(params) }))
    : [];
  return {
    id: element.id,
    name: element.name,
    kind: element.type,
    mediaId: 'mediaId' in element ? element.mediaId : undefined,
    startSec: toSeconds(element.startTime),
    durationSec: toSeconds(element.duration),
    sourceDurationSec: element.sourceDuration ? toSeconds(element.sourceDuration) : undefined,
    trimStartSec: toSeconds(element.trimStart),
    trimEndSec: toSeconds(element.trimEnd),
    hidden: 'hidden' in element ? element.hidden : undefined,
    sourceAudioEnabled: 'isSourceAudioEnabled' in element ? element.isSourceAudioEnabled : undefined,
    retime: 'retime' in element && element.retime ? { ...element.retime } : undefined,
    params: compactParams(element.params),
    effects,
    masks,
    animations: compactAnimations(element.animations),
  };
}

export function fitEditorVerificationSnapshotToBudget(
  snapshot: EditorVerificationSnapshot,
  maxBytes = MAX_SNAPSHOT_BYTES,
): EditorVerificationSnapshot {
  const size = () => new TextEncoder().encode(JSON.stringify(snapshot)).length;
  const selected = new Set(snapshot.selection.selectedElements.map(
    ({ trackId, elementId }) => `${trackId}:${elementId}`,
  ));
  const removeElement = (selectedOnly: boolean) => {
    for (const track of [...snapshot.tracks].reverse()) {
      const index = track.elements.findLastIndex((element) =>
        selectedOnly || !selected.has(`${track.id}:${element.id}`));
      if (index >= 0) {
        track.elements.splice(index, 1);
        snapshot.elementsTruncated = true;
        return true;
      }
    }
    return false;
  };

  while (size() > maxBytes) {
    if (snapshot.media.length > 0) {
      snapshot.media.pop();
      snapshot.mediaTruncated = true;
    } else if (!removeElement(false) && !removeElement(true)) {
      if (snapshot.selection.selectedKeyframes.length > 0) {
        snapshot.selection.selectedKeyframes.pop();
        snapshot.selectionTruncated = true;
      } else if (snapshot.selection.selectedElements.length > 0) {
        snapshot.selection.selectedElements.pop();
        snapshot.selectionTruncated = true;
      } else if ((snapshot.selection.selectedMaskPoints?.pointIds.length ?? 0) > 0) {
        snapshot.selection.selectedMaskPoints!.pointIds.pop();
        snapshot.selectionTruncated = true;
      } else if (snapshot.bookmarks.length > 0) snapshot.bookmarks.pop();
      else if (snapshot.scenes.length > 1) snapshot.scenes.pop();
      else break;
    }
  }
  return snapshot;
}

export function getEditorVerificationSnapshot(): EditorVerificationSnapshot {
  const editor = EditorCore.getInstance();
  const project = editor.project.getActiveOrNull();
  const scene = editor.scenes.getActiveSceneOrNull();
  const scenes = editor.scenes.getScenes();
  const playheadTime = editor.playback.getCurrentTime();
  const media = editor.media.getAssets();

  const trackEntries: EditorVerificationSnapshot['tracks'] = [];
  let remainingElements = MAX_SNAPSHOT_ELEMENTS;
  let elementsTruncated = false;
  if (scene) {
    const collect = (kind: 'main' | 'overlay' | 'audio', tracks: TimelineTrack[]) => {
      for (const t of tracks) {
        const elements = t.elements.slice(0, remainingElements);
        remainingElements -= elements.length;
        if (elements.length < t.elements.length) elementsTruncated = true;
        trackEntries.push({
          id: t.id,
          kind,
          label: t.name,
          muted: 'muted' in t ? t.muted : false,
          hidden: 'hidden' in t ? t.hidden : undefined,
          elementCount: t.elements.length,
          elements: elements.map(summarizeElement),
        });
      }
    };
    collect('main', [scene.tracks.main]);
    collect('overlay', scene.tracks.overlay ?? []);
    collect('audio', scene.tracks.audio ?? []);
  }

  const currentSelection = editor.selection.getSnapshot();
  const selection = {
    selectedElements: currentSelection.selectedElements.map((ref) => ({ ...ref })),
    selectedKeyframes: currentSelection.selectedKeyframes.map((ref) => ({ ...ref })),
    keyframeSelectionAnchor: currentSelection.keyframeSelectionAnchor
      ? { ...currentSelection.keyframeSelectionAnchor }
      : null,
    selectedMaskPoints: currentSelection.selectedMaskPoints
      ? {
          ...currentSelection.selectedMaskPoints,
          pointIds: [...currentSelection.selectedMaskPoints.pointIds],
        }
      : null,
  };
  const selectionTruncated = selection.selectedElements.length > 500
    || selection.selectedKeyframes.length > 500
    || (selection.selectedMaskPoints?.pointIds.length ?? 0) > 500;
  selection.selectedElements = selection.selectedElements.slice(0, 500);
  selection.selectedKeyframes = selection.selectedKeyframes.slice(0, 500);
  if (selection.selectedMaskPoints) {
    selection.selectedMaskPoints.pointIds = selection.selectedMaskPoints.pointIds.slice(0, 500);
  }

  return fitEditorVerificationSnapshotToBudget({
    activeProjectId: project?.metadata.id ?? null,
    activeProjectName: project?.metadata.name ?? null,
    activeSceneId: scene?.id ?? null,
    activeSceneName: scene?.name ?? null,
    scenes: scenes.map((s) => ({
      id: s.id,
      name: s.name,
      isMain: s.isMain,
      durationSec: toSeconds(calculateTotalDuration({ tracks: s.tracks })),
    })),
    projectSettings: project ? structuredClone(project.settings) : null,
    selection,
    media: media.slice(0, MAX_SNAPSHOT_MEDIA).map((asset) => ({
      id: asset.id,
      name: asset.name,
      type: asset.type,
      durationSec: asset.duration,
      width: asset.width,
      height: asset.height,
      hasAudio: asset.hasAudio,
    })),
    mediaTruncated: media.length > MAX_SNAPSHOT_MEDIA,
    elementsTruncated,
    selectionTruncated,
    bookmarks: (scene?.bookmarks ?? []).slice(0, 500).map((bookmark) => ({
      timeSec: toSeconds(bookmark.time),
      durationSec: bookmark.duration ? toSeconds(bookmark.duration) : undefined,
      note: bookmark.note,
      color: bookmark.color,
    })),
    tracks: trackEntries,
    playheadSec: playheadTime ? toSeconds(playheadTime as MediaTime) : 0,
    canUndo: editor.command.canUndo(),
    canRedo: editor.command.canRedo(),
  });
}

export type EditorSnapshot = {
  activeProjectId: string | null;
  activeProjectName: string | null;
  activeSceneId: string | null;
  activeSceneName: string | null;
  scenes: Array<{ id: string; name: string; isMain: boolean; durationMs: number }>;
  tracks: Array<{
    id: string;
    kind: 'main' | 'overlay' | 'audio';
    label?: string;
    muted?: boolean;
    elementCount: number;
    elements: Array<{ id: string; kind: string; startSec: number; durationSec: number }>;
  }>;
  playheadSec: number;
  canUndo: boolean;
  canRedo: boolean;
};

/** Contract public/desktop cũ — giữ nguyên shape và đơn vị durationMs. */
export function getEditorSnapshot(): EditorSnapshot {
  const editor = EditorCore.getInstance();
  const project = editor.project.getActiveOrNull();
  const scene = editor.scenes.getActiveSceneOrNull();
  const scenes = editor.scenes.getScenes();
  const trackEntries: EditorSnapshot['tracks'] = [];

  const collect = (kind: 'main' | 'overlay' | 'audio', tracks: TimelineTrack[]) => {
    for (const track of tracks) {
      trackEntries.push({
        id: track.id,
        kind,
        label: track.name,
        muted: 'muted' in track ? track.muted : false,
        elementCount: track.elements.length,
        elements: track.elements.map((element) => ({
          id: element.id,
          kind: element.type,
          startSec: toSeconds(element.startTime),
          durationSec: toSeconds(element.duration),
        })),
      });
    }
  };
  if (scene) {
    collect('main', [scene.tracks.main]);
    collect('overlay', scene.tracks.overlay);
    collect('audio', scene.tracks.audio);
  }

  return {
    activeProjectId: project?.metadata.id ?? null,
    activeProjectName: project?.metadata.name ?? null,
    activeSceneId: scene?.id ?? null,
    activeSceneName: scene?.name ?? null,
    scenes: scenes.map((item) => ({
      id: item.id,
      name: item.name,
      isMain: item.isMain,
      durationMs: toSeconds(calculateTotalDuration({ tracks: item.tracks })) * 1_000,
    })),
    tracks: trackEntries,
    playheadSec: toSeconds(editor.playback.getCurrentTime()),
    canUndo: editor.command.canUndo(),
    canRedo: editor.command.canRedo(),
  };
}

export function secondsToMediaTime(seconds: number): MediaTime {
  return fromSeconds(seconds);
}

export function getPlayheadMediaTime(): MediaTime {
  const editor = EditorCore.getInstance();
  return editor.playback.getCurrentTime() as MediaTime;
}

export function selectTimelineElement(ref: { trackId: string; elementId: string }): { ok: boolean; error?: string } {
  const editor = EditorCore.getInstance();
  const scene = editor.scenes.getActiveSceneOrNull();
  if (!scene) return { ok: false, error: 'No active scene' };
  if (!ref.trackId || !ref.elementId) return { ok: false, error: 'Missing trackId/elementId' };

  const tracks = [scene.tracks.main, ...(scene.tracks.overlay ?? []), ...(scene.tracks.audio ?? [])];
  const exists = tracks.some((track) =>
    track.id === ref.trackId && track.elements.some((element) => element.id === ref.elementId),
  );
  if (!exists) return { ok: false, error: 'Element not found' };

  editor.selection.setSelectedElements({ elements: [{ trackId: ref.trackId, elementId: ref.elementId }] });
  return { ok: true };
}
