import {
  BaseDirectory,
  mkdir,
  stat,
  writeFile,
} from '@tauri-apps/plugin-fs';
import type { CreatorProject, MediaAsset } from './contracts';
import {
  buildTemporalBuildingManifest,
  buildTemporalReadyManifest,
  validateTemporalEvidenceManifest,
  type TemporalEvidenceManifest,
  type TemporalEvidenceSource,
  type TemporalSourceProvenance,
} from './temporalEvidenceContract';
import {
  temporalAnalysisRuntimeDir,
  temporalSheetFileName,
} from './temporalEvidenceLimits';
import { selectTemporalVisualVideos } from './temporalEvidenceSelection';
import { renderTemporalContactSheet } from './temporalContactSheet';
import { analyzeTemporalVideos } from './temporalVideoSampler';

function assertActive(signal?: AbortSignal): void {
  if (signal?.aborted) throw new Error('Phân tích khoảnh khắc video đã bị hủy');
}

async function sourceProvenance(asset: MediaAsset): Promise<TemporalSourceProvenance> {
  const info = await stat(asset.path);
  const modifiedAtMs = info.mtime?.getTime();
  if (!info.isFile || info.size !== asset.sizeBytes
    || modifiedAtMs === undefined || !Number.isFinite(modifiedAtMs)) {
    throw new Error(`Video đã thay đổi; hãy quét lại Library: ${asset.id}`);
  }
  return {
    assetId: asset.id,
    path: asset.path,
    sizeBytes: info.size,
    modifiedAtMs,
  };
}

async function collectProvenance(assets: MediaAsset[]): Promise<TemporalSourceProvenance[]> {
  return Promise.all(assets.map(sourceProvenance));
}

function sameProvenance(
  expected: TemporalSourceProvenance[],
  actual: TemporalSourceProvenance[],
): boolean {
  return expected.length === actual.length && expected.every((source, index) => (
    source.assetId === actual[index]?.assetId
    && source.path === actual[index]?.path
    && source.sizeBytes === actual[index]?.sizeBytes
    && source.modifiedAtMs === actual[index]?.modifiedAtMs
  ));
}

function minimumCoverageByAsset(project: CreatorProject): Map<string, number> {
  const output = new Map<string, number>();
  for (const scene of project.directorPlan?.scenes ?? []) {
    const visualCount = scene.assetUses.filter((assetUse) => assetUse.role === 'visual').length;
    if (visualCount === 0) continue;
    const required = scene.durationSec / visualCount;
    for (const assetUse of scene.assetUses) {
      if (assetUse.role !== 'visual' || assetUse.loop) continue;
      output.set(assetUse.assetId, Math.max(output.get(assetUse.assetId) ?? 0, required));
    }
  }
  return output;
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes).buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function writeManifest(
  runtimeDir: string,
  manifest: TemporalEvidenceManifest,
): Promise<void> {
  await writeFile(
    `${runtimeDir}/manifest.json`,
    new TextEncoder().encode(JSON.stringify(manifest)),
    { baseDir: BaseDirectory.Data },
  );
}

export async function prepareDirectorTemporalEvidence(
  project: CreatorProject,
  signal?: AbortSignal,
): Promise<TemporalEvidenceManifest> {
  assertActive(signal);
  if (!project.directorPlan) throw new Error('Project chưa có DirectorPlan');
  if (project.directorPlan.generationInputHash !== project.currentInputHash) {
    throw new Error('DirectorPlan đã stale so với project hiện tại');
  }
  const generationInputHash = project.currentInputHash;
  const selection = selectTemporalVisualVideos(project.directorPlan, project.assets);
  const runtimeDir = temporalAnalysisRuntimeDir(project.id);
  await mkdir(runtimeDir, { baseDir: BaseDirectory.Data, recursive: true });
  const initialProvenance = await collectProvenance(selection.selected);
  const expectation = {
    generationInputHash,
    totalUniqueVideoAssets: selection.totalUniqueVideoAssets,
    sources: initialProvenance,
  };
  const building = buildTemporalBuildingManifest(
    generationInputHash,
    selection.totalUniqueVideoAssets,
    initialProvenance,
  );
  validateTemporalEvidenceManifest(building, expectation);
  await writeManifest(runtimeDir, building);
  assertActive(signal);

  const sampled = await analyzeTemporalVideos(
    selection.selected,
    signal,
    minimumCoverageByAsset(project),
  );
  const sources: TemporalEvidenceSource[] = [];
  const sheets = [];
  for (const [index, result] of sampled.entries()) {
    assertActive(signal);
    const provenance = initialProvenance[index];
    if (!provenance || result.assetId !== provenance.assetId) {
      throw new Error('Temporal sampler trả sai thứ tự asset');
    }
    const rendered = await renderTemporalContactSheet(result);
    const fileName = temporalSheetFileName(index);
    await writeFile(`${runtimeDir}/${fileName}`, rendered.bytes, {
      baseDir: BaseDirectory.Data,
    });
    sources.push({
      ...provenance,
      analysisStatus: 'failed',
      firstTimestampSec: result.firstTimestampSec,
      durationSec: result.durationSec,
      candidates: result.candidates,
      sampleTimesSec: result.sampleTimesSec,
      sampleCandidateIds: result.sampleCandidateIds,
    });
    sheets.push({
      assetId: result.assetId,
      fileName,
      sha256: await sha256(rendered.bytes),
      byteLength: rendered.bytes.byteLength,
      cells: rendered.cells,
    });
  }

  assertActive(signal);
  const finalProvenance = await collectProvenance(selection.selected);
  if (!sameProvenance(initialProvenance, finalProvenance)) {
    throw new Error('Video đã thay đổi trong lúc tạo temporal evidence');
  }
  const ready = buildTemporalReadyManifest({
    generationInputHash,
    totalUniqueVideoAssets: selection.totalUniqueVideoAssets,
    sources,
    sheets,
  });
  validateTemporalEvidenceManifest(ready, {
    generationInputHash,
    totalUniqueVideoAssets: selection.totalUniqueVideoAssets,
    sources: finalProvenance,
  });
  await writeManifest(runtimeDir, ready);
  return ready;
}
