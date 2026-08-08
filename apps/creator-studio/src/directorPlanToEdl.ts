import type { AutoEditEdl, SceneEntry } from '@v3/types/autoEditEdl';
import type { CreatorProject } from './contracts';
import { buildDirectorTimeline, type PlannedAsset } from './directorTimeline';
import type { AudioMetadataByAssetId, VideoMetadataByAssetId } from './mediaMetadata';
import { buildProductionCaptions } from './productionRecipe';

const MIN_VIDEO_BLOCK_SEC = 0.1;
const MAX_VIDEO_BLOCKS_PER_SCENE = 200;

function sceneVideoBlocks({
  videos,
  sceneDurationSec,
  sceneId,
  metadataByAssetId,
}: {
  videos: PlannedAsset[];
  sceneDurationSec: number;
  sceneId: string;
  metadataByAssetId: VideoMetadataByAssetId;
}): NonNullable<SceneEntry['bRollSequence']> {
  if (videos.length === 0) return [];
  const slotDurationSec = sceneDurationSec / videos.length;
  if (slotDurationSec < MIN_VIDEO_BLOCK_SEC) {
    throw new Error(`Cảnh ${sceneId} quá ngắn cho ${videos.length} video đã chọn`);
  }

  const blocks: NonNullable<SceneEntry['bRollSequence']> = [];
  for (const { asset, use } of videos) {
    const metadata = metadataByAssetId.get(asset.id);
    if (!metadata) throw new Error(`Chưa đọc được metadata video: ${asset.name}`);
    if (!Number.isFinite(metadata.durationSec) || metadata.durationSec < MIN_VIDEO_BLOCK_SEC) {
      throw new Error(`Video quá ngắn hoặc duration không hợp lệ: ${asset.name}`);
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
      throw new Error(`Đoạn nguồn vượt duration video: ${asset.name}`);
    }
    const sourceDurationSec = sourceEndSec - sourceStartSec;
    if (!use.loop && sourceDurationSec < slotDurationSec) {
      throw new Error(
        `Video ${asset.name} chỉ có ${sourceDurationSec.toFixed(2)}s source nhưng cần ${slotDurationSec.toFixed(2)}s để phủ cảnh ${sceneId}; hãy chọn đoạn dài hơn hoặc bật loop`,
      );
    }
    const repeatCount = use.loop ? Math.ceil(slotDurationSec / sourceDurationSec) : 1;
    if (Math.min(slotDurationSec, sourceDurationSec) < MIN_VIDEO_BLOCK_SEC) {
      throw new Error(`Video ${asset.name} quá ngắn để lấp cảnh ${sceneId} an toàn`);
    }
    if (blocks.length + repeatCount > MAX_VIDEO_BLOCKS_PER_SCENE) {
      throw new Error(`Cảnh ${sceneId} cần quá nhiều đoạn lặp từ media quá ngắn`);
    }
    let placedSec = 0;
    for (let index = 0; index < repeatCount; index += 1) {
      const blockDurationSec = Math.min(sourceDurationSec, slotDurationSec - placedSec);
      if (blockDurationSec < MIN_VIDEO_BLOCK_SEC) break;
      blocks.push({
        clipPath: asset.path,
        clipStartSec: sourceStartSec,
        clipEndSec: sourceStartSec + blockDurationSec,
      });
      placedSec += blockDurationSec;
    }
  }
  return blocks;
}

export function directorPlanToEdl(
  project: CreatorProject,
  metadataByAssetId: VideoMetadataByAssetId,
  audioMetadataByAssetId: AudioMetadataByAssetId = new Map(),
): AutoEditEdl {
  const timeline = buildDirectorTimeline(project, audioMetadataByAssetId);
  const scenes: SceneEntry[] = timeline.scenes.map((planned, sectionIndex) => {
    const { scene, assets: resolved, startSec, durationSec } = planned;
    const videos = resolved.filter(({ asset, use }) => use.role === 'visual' && asset.kind === 'video');
    const endSec = startSec + durationSec;
    const captions = buildProductionCaptions(
      scene.narration.trim() || scene.title.trim(),
      durationSec,
      project.directorPlan!.productionRecipe,
    );

    return {
      sectionIndex,
      sectionRole: scene.title,
      startSec,
      endSec,
      bRollSequence: sceneVideoBlocks({
        videos,
        sceneDurationSec: durationSec,
        sceneId: scene.id,
        metadataByAssetId,
      }),
      captions,
    };
  });

  return {
    ratio: project.outputSpec.aspectRatio,
    totalDurationSec: timeline.totalDurationSec,
    scenes,
    intro: { clipPath: null, durationSec: 0 },
    outro: { clipPath: null, durationSec: 0 },
    bgm: null,
    colorGrade: { preset: 'none' },
  };
}
