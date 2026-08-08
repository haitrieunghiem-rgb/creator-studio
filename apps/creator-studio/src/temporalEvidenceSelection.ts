import type { DirectorPlan, MediaAsset } from './contracts';
import { MAX_TEMPORAL_VIDEOS } from './temporalEvidenceLimits';

export type TemporalVideoSelection = {
  selected: MediaAsset[];
  totalUniqueVideoAssets: number;
  truncated: boolean;
};

export function selectTemporalVisualVideos(
  plan: DirectorPlan,
  assets: MediaAsset[],
  limit = MAX_TEMPORAL_VIDEOS,
): TemporalVideoSelection {
  if (plan.status !== 'ready') {
    throw new Error('Temporal analysis chỉ chạy sau DirectorPlan ready');
  }
  const assetsById = new Map(assets.map((asset) => [asset.id, asset]));
  const seen = new Set<string>();
  const ordered: MediaAsset[] = [];
  for (const scene of plan.scenes) {
    for (const use of scene.assetUses) {
      if (use.role !== 'visual' || seen.has(use.assetId)) continue;
      const asset = assetsById.get(use.assetId);
      if (!asset) throw new Error(`DirectorPlan trỏ asset không tồn tại: ${use.assetId}`);
      seen.add(use.assetId);
      if (asset.kind === 'video') ordered.push(asset);
    }
  }
  const safeLimit = Math.max(0, Math.min(MAX_TEMPORAL_VIDEOS, Math.floor(limit)));
  return {
    selected: ordered.slice(0, safeLimit),
    totalUniqueVideoAssets: ordered.length,
    truncated: ordered.length > safeLimit,
  };
}
