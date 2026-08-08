import type { CreatorProject, MediaKind } from './contracts';

export type CreatorLibraryItem = {
  id: string;
  sourceAssetId?: string;
  kind: 'source' | 'generated-voice' | 'export';
  mediaKind: MediaKind;
  name: string;
  path: string;
  status: 'source' | 'current' | 'previous';
  createdAtMs?: number;
  durationSec?: number;
  sizeBytes?: number;
};

function fileName(path: string): string {
  return path.split(/[/\\]/).pop() || path;
}

export function buildCreatorLibraryItems(
  project: CreatorProject,
): CreatorLibraryItem[] {
  const source: CreatorLibraryItem[] = project.assets.map((asset) => ({
    id: `source:${asset.id}`,
    sourceAssetId: asset.id,
    kind: 'source',
    mediaKind: asset.kind,
    name: asset.name,
    path: asset.path,
    status: 'source',
    sizeBytes: asset.sizeBytes,
  }));
  const sceneTitles = new Map(
    project.directorPlan?.scenes.map((scene) => [scene.id, scene.title]) ?? [],
  );
  const voice = [...project.voice.artifacts]
    .sort((left, right) => right.generatedAtMs - left.generatedAtMs)
    .map((artifact): CreatorLibraryItem => ({
      id: `voice:${artifact.sceneId}:${artifact.generationInputHash}:${artifact.generatedAtMs}`,
      kind: 'generated-voice',
      mediaKind: 'audio',
      name: `Giọng AI · ${sceneTitles.get(artifact.sceneId) || artifact.sceneId}`,
      path: artifact.path,
      status: artifact.generationInputHash === project.currentInputHash
        ? 'current'
        : 'previous',
      createdAtMs: artifact.generatedAtMs,
      durationSec: artifact.durationSec,
    }));
  const exports = [...project.exportRecords]
    .sort((left, right) => right.exportedAtMs - left.exportedAtMs)
    .map((record): CreatorLibraryItem => ({
      id: `export:${record.id}`,
      kind: 'export',
      mediaKind: 'video',
      name: fileName(record.path),
      path: record.path,
      status: record.generationInputHash === project.currentInputHash
        ? 'current'
        : 'previous',
      createdAtMs: record.exportedAtMs,
    }));
  return [...source, ...voice, ...exports];
}
