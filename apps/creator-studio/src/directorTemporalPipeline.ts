import type { CreatorProject } from './contracts';
import { creatorHost } from './creatorHost';
import {
  prepareDirectorTemporalEvidence,
} from './temporalEvidence';
import type { TemporalEvidenceManifest } from './temporalEvidenceContract';

type TemporalDependencies = {
  prepare: (project: CreatorProject) => Promise<TemporalEvidenceManifest>;
  refine: (projectId: string, expectedUpdatedAtMs: number) => Promise<CreatorProject>;
};

export type DirectorTemporalResult = {
  project: CreatorProject;
  warning: string | null;
};

const defaultDependencies: TemporalDependencies = {
  prepare: prepareDirectorTemporalEvidence,
  refine: creatorHost.refineTemporal,
};

export async function runDirectorTemporalRefinement(
  project: CreatorProject,
  onStatus: (message: string) => void,
  dependencies: TemporalDependencies = defaultDependencies,
): Promise<DirectorTemporalResult> {
  onStatus('AI đang phân tích khoảnh khắc trong video…');
  let manifest: TemporalEvidenceManifest;
  try {
    manifest = await dependencies.prepare(project);
  } catch {
    return {
      project,
      warning: 'Không tạo được bằng chứng khoảnh khắc video; AI giữ plan tổng quan.',
    };
  }

  if (manifest.totalUniqueVideoAssets === 0) {
    return {
      project,
      warning: 'Scene plan không có video để AI xem sâu; AI giữ plan tổng quan.',
    };
  }
  if (manifest.analyzedVideoAssets === 0) {
    return {
      project,
      warning: 'Không video nào giải mã đủ bằng chứng; AI giữ plan tổng quan.',
    };
  }

  const coverageWarning = manifest.analyzedVideoAssets < manifest.totalUniqueVideoAssets
    ? `AI chỉ xem sâu ${manifest.analyzedVideoAssets}/${manifest.totalUniqueVideoAssets} video; phần còn lại giữ plan tổng quan.`
    : null;
  onStatus(`AI đang chọn đúng khoảnh khắc từ ${manifest.analyzedVideoAssets} video…`);
  try {
    const refined = await dependencies.refine(project.id, project.updatedAtMs);
    return { project: refined, warning: coverageWarning };
  } catch {
    return {
      project,
      warning: joinWarnings(
        coverageWarning,
        'Không tinh chỉnh được khoảnh khắc video; AI giữ nguyên plan tổng quan.',
      ),
    };
  }
}

export { statusWithTemporalWarning } from './directorStatus';

function joinWarnings(...warnings: Array<string | null>): string {
  return warnings.filter((warning): warning is string => Boolean(warning)).join(' ');
}
