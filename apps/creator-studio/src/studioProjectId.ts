import type { CreatorProject } from './contracts';

async function planFingerprint(project: CreatorProject): Promise<string> {
  if (project.directorPlan && project.directorPlan.generationInputHash !== project.currentInputHash) {
    throw new Error('DirectorPlan đã stale; hãy dựng lại');
  }
  const referencedIds = Array.from(new Set(
    project.directorPlan?.scenes.flatMap((scene) => scene.assetUses.map((use) => use.assetId)) ?? [],
  )).sort();
  const assetsById = new Map(project.assets.map((asset) => [asset.id, asset]));
  const mediaBindings = referencedIds.map((id) => {
    const asset = assetsById.get(id);
    return asset
      ? { id, path: asset.path, kind: asset.kind, sizeBytes: asset.sizeBytes }
      : { id, missing: true };
  });
  const voiceArtifacts = project.voice.artifacts
    .filter((artifact) => (
      artifact.generationInputHash === project.directorPlan?.generationInputHash
      && project.directorPlan.scenes.some((scene) => scene.id === artifact.sceneId)
    ))
    .map(({ sceneId, path, durationSec, sha256, generationInputHash }) => ({
      sceneId,
      path,
      durationSec,
      sha256,
      generationInputHash,
    }))
    .sort((left, right) => left.sceneId.localeCompare(right.sceneId));
  const source = JSON.stringify({
    directorPlan: project.directorPlan,
    outputSpec: project.outputSpec,
    mediaBindings,
    voiceArtifacts,
  });
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16);
}

export async function getCreatorStudioProjectId(project: CreatorProject): Promise<string> {
  return `creator-${project.id}-${await planFingerprint(project)}`;
}
