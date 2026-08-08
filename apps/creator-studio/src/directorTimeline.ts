import type {
  CreatorProject,
  DirectorAssetUse,
  DirectorScene,
  MediaAsset,
  VoiceArtifact,
} from './contracts';
import type { AudioMetadata, AudioMetadataByAssetId } from './mediaMetadata';

export type PlannedAsset = { asset: MediaAsset; use: DirectorAssetUse };

export type DirectorVoiceSource =
  | { kind: 'tts'; artifact: VoiceArtifact; durationSec: number }
  | { kind: 'imported'; planned: PlannedAsset; durationSec: number };

export type DirectorTimelineScene = {
  scene: DirectorScene;
  assets: PlannedAsset[];
  startSec: number;
  durationSec: number;
  voice: DirectorVoiceSource | null;
};

export type DirectorTimeline = {
  scenes: DirectorTimelineScene[];
  totalDurationSec: number;
};

export function resolveAudioSourceRange({
  asset,
  use,
  metadata,
}: PlannedAsset & { metadata: AudioMetadata }): {
  sourceStartSec: number;
  sourceEndSec: number;
  durationSec: number;
} {
  if (!Number.isFinite(metadata.durationSec) || metadata.durationSec <= 0) {
    throw new Error(`Audio có duration không hợp lệ: ${asset.name}`);
  }
  const sourceStartSec = use.sourceStartSec;
  const sourceEndSec = use.sourceEndSec ?? metadata.durationSec;
  if (
    !Number.isFinite(sourceStartSec)
    || !Number.isFinite(sourceEndSec)
    || sourceStartSec < 0
    || sourceStartSec >= sourceEndSec
    || sourceEndSec > metadata.durationSec
  ) {
    throw new Error(`Đoạn nguồn vượt duration audio: ${asset.name}`);
  }
  return { sourceStartSec, sourceEndSec, durationSec: sourceEndSec - sourceStartSec };
}

function validateArtifacts(project: CreatorProject): Map<string, VoiceArtifact> {
  const plan = project.directorPlan;
  if (!plan) return new Map();
  const sceneIds = new Set(plan.scenes.map((scene) => scene.id));
  if (sceneIds.size !== plan.scenes.length) throw new Error('DirectorPlan có scene id bị trùng');

  const byScene = new Map<string, VoiceArtifact>();
  for (const artifact of project.voice.artifacts) {
    if (artifact.generationInputHash !== plan.generationInputHash || !sceneIds.has(artifact.sceneId)) {
      continue;
    }
    if (byScene.has(artifact.sceneId)) {
      throw new Error(`Voice artifact không khớp duy nhất một scene: ${artifact.sceneId}`);
    }
    if (!artifact.path.trim() || !Number.isFinite(artifact.durationSec) || artifact.durationSec <= 0) {
      throw new Error(`Voice artifact không hợp lệ: ${artifact.sceneId}`);
    }
    byScene.set(artifact.sceneId, artifact);
  }
  return byScene;
}

function resolveSceneAssets(
  scene: DirectorScene,
  assetsById: Map<string, MediaAsset>,
): PlannedAsset[] {
  if (new Set(scene.assetUses.map((use) => use.assetId)).size !== scene.assetUses.length) {
    throw new Error(`Cảnh ${scene.id} dùng trùng media`);
  }
  const assets = scene.assetUses.map((use) => {
    const asset = assetsById.get(use.assetId);
    if (!asset) throw new Error(`Cảnh ${scene.id} dùng media không còn trong catalog: ${use.assetId}`);
    const roleMatches = use.role === 'visual'
      ? asset.kind === 'video' || asset.kind === 'image'
      : asset.kind === 'audio';
    if (!roleMatches) throw new Error(`Role ${use.role} không khớp media ${asset.name}`);
    if (!Number.isFinite(use.gainDb) || use.gainDb < -60 || use.gainDb > 24) {
      throw new Error(`gainDb không hợp lệ trong cảnh ${scene.id}`);
    }
    if (use.role === 'visual' && use.gainDb !== 0) {
      throw new Error(`Visual không được đặt gainDb trong cảnh ${scene.id}`);
    }
    if ((use.role === 'voiceover' || use.role === 'sfx' || use.role === 'audio') && use.loop) {
      throw new Error(`Role ${use.role} không được loop trong cảnh ${scene.id}`);
    }
    return { asset, use };
  });
  const hasVideo = assets.some(({ asset, use }) => use.role === 'visual' && asset.kind === 'video');
  const hasImage = assets.some(({ asset, use }) => use.role === 'visual' && asset.kind === 'image');
  if (hasVideo && hasImage) throw new Error(`Cảnh ${scene.id} không được trộn video và image`);
  return assets;
}

export function buildDirectorTimeline(
  project: CreatorProject,
  audioMetadataByAssetId: AudioMetadataByAssetId,
): DirectorTimeline {
  const plan = project.directorPlan;
  if (!plan) throw new Error('Project chưa có DirectorPlan');
  if (plan.generationInputHash !== project.currentInputHash) {
    throw new Error('DirectorPlan đã stale; hãy dựng lại');
  }
  if (plan.status !== 'ready') throw new Error('DirectorPlan còn cần làm rõ trước khi dựng');
  if (plan.scenes.length === 0) throw new Error('DirectorPlan không có cảnh để dựng');

  const artifacts = validateArtifacts(project);
  const assetsById = new Map(project.assets.map((asset) => [asset.id, asset]));
  let cursorSec = 0;
  const scenes = plan.scenes.map((scene): DirectorTimelineScene => {
    if (!Number.isFinite(scene.durationSec) || scene.durationSec < 0.1) {
      throw new Error(`Thời lượng cảnh ${scene.id} không hợp lệ`);
    }
    const assets = resolveSceneAssets(scene, assetsById);
    const voiceovers = assets.filter(({ use }) => use.role === 'voiceover');
    if (voiceovers.length > 1) throw new Error(`Cảnh ${scene.id} có nhiều voiceover cạnh tranh`);

    const artifact = artifacts.get(scene.id);
    if (artifact && voiceovers.length > 0) {
      throw new Error(`Cảnh ${scene.id} có TTS và imported voiceover cạnh tranh`);
    }
    let voice: DirectorVoiceSource | null = null;
    if (artifact) {
      voice = { kind: 'tts', artifact, durationSec: artifact.durationSec };
    } else if (voiceovers[0]) {
      const planned = voiceovers[0];
      const metadata = audioMetadataByAssetId.get(planned.asset.id);
      if (!metadata) throw new Error(`Chưa đọc được metadata audio: ${planned.asset.name}`);
      const range = resolveAudioSourceRange({ ...planned, metadata });
      voice = { kind: 'imported', planned, durationSec: range.durationSec };
    }
    const durationSec = Math.max(scene.durationSec, voice?.durationSec ?? 0);
    const result = { scene, assets, startSec: cursorSec, durationSec, voice };
    cursorSec += durationSec;
    return result;
  });

  return { scenes, totalDurationSec: cursorSec };
}
