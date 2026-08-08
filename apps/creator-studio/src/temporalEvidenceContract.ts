import {
  MAX_TEMPORAL_SHEET_BYTES,
  MAX_TEMPORAL_VIDEOS,
  TEMPORAL_FRAME_COUNT,
  temporalSheetFileName,
} from './temporalEvidenceLimits';

export type TemporalCellError =
  | 'metadata-unavailable'
  | 'codec-unsupported'
  | 'frame-unavailable'
  | 'decode-failed'
  | 'timeout';
export type TemporalAnalysisStatus = 'building' | 'complete' | 'partial' | 'failed';

export type TemporalSourceProvenance = {
  assetId: string;
  path: string;
  sizeBytes: number;
  modifiedAtMs: number;
};

export type TemporalCandidate = {
  id: string;
  startSec: number;
  endSec: number;
};

export type TemporalEvidenceSource = TemporalSourceProvenance & {
  analysisStatus: TemporalAnalysisStatus;
  firstTimestampSec: number | null;
  durationSec: number | null;
  candidates: TemporalCandidate[];
  sampleTimesSec: number[];
  sampleCandidateIds: string[];
};

export type TemporalEvidenceCell = {
  index: number;
  candidateId: string | null;
  timestampSec: number | null;
  status: 'decoded' | 'error';
  error?: TemporalCellError;
};

export type TemporalEvidenceSheet = {
  assetId: string;
  fileName: string;
  sha256: string;
  byteLength: number;
  status: Exclude<TemporalAnalysisStatus, 'building'>;
  usable: boolean;
  cells: TemporalEvidenceCell[];
};

export type TemporalEvidenceManifest = {
  version: 2;
  status: 'building' | 'ready';
  generationInputHash: string;
  totalUniqueVideoAssets: number;
  attemptedVideoAssets: number;
  analyzedVideoAssets: number;
  truncated: boolean;
  sources: TemporalEvidenceSource[];
  sheets: TemporalEvidenceSheet[];
};

export type TemporalManifestExpectation = {
  generationInputHash: string;
  totalUniqueVideoAssets: number;
  sources: TemporalSourceProvenance[];
};

type ReadySheetInput = Omit<TemporalEvidenceSheet, 'status' | 'usable'>;

export function buildTemporalBuildingManifest(
  generationInputHash: string,
  totalUniqueVideoAssets: number,
  sources: TemporalSourceProvenance[],
): TemporalEvidenceManifest {
  return {
    version: 2,
    status: 'building',
    generationInputHash,
    totalUniqueVideoAssets,
    attemptedVideoAssets: sources.length,
    analyzedVideoAssets: 0,
    truncated: sources.length < totalUniqueVideoAssets,
    sources: sources.map((source) => ({
      ...source,
      analysisStatus: 'building',
      firstTimestampSec: null,
      durationSec: null,
      candidates: [],
      sampleTimesSec: [],
      sampleCandidateIds: [],
    })),
    sheets: [],
  };
}

export function buildTemporalReadyManifest(args: {
  generationInputHash: string;
  totalUniqueVideoAssets: number;
  sources: TemporalEvidenceSource[];
  sheets: ReadySheetInput[];
}): TemporalEvidenceManifest {
  const sheets: TemporalEvidenceSheet[] = args.sheets.map((sheet) => {
    const decoded = sheet.cells.filter((cell) => cell.status === 'decoded').length;
    const status: TemporalEvidenceSheet['status'] = decoded === TEMPORAL_FRAME_COUNT
      ? 'complete'
      : decoded === 0 ? 'failed' : 'partial';
    return { ...sheet, status, usable: status === 'complete' };
  });
  const statusByAsset = new Map(sheets.map((sheet) => [sheet.assetId, sheet.status]));
  const sources: TemporalEvidenceSource[] = args.sources.map((source) => ({
    ...source,
    analysisStatus: statusByAsset.get(source.assetId) ?? 'failed',
  }));
  return {
    version: 2,
    status: 'ready',
    generationInputHash: args.generationInputHash,
    totalUniqueVideoAssets: args.totalUniqueVideoAssets,
    attemptedVideoAssets: sources.length,
    analyzedVideoAssets: sheets.filter((sheet) => sheet.usable).length,
    truncated: sources.length < args.totalUniqueVideoAssets,
    sources,
    sheets,
  };
}

function invalid(detail: string): never {
  throw new Error(`Temporal manifest không hợp lệ: ${detail}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function sameTime(left: number, right: number): boolean {
  return Math.abs(left - right) < 1e-6;
}

const CELL_ERRORS = new Set<TemporalCellError>([
  'metadata-unavailable',
  'codec-unsupported',
  'frame-unavailable',
  'decode-failed',
  'timeout',
]);

function validateSource(source: TemporalEvidenceSource, index: number): void {
  if (!source.assetId || !source.path || !Number.isSafeInteger(source.sizeBytes)
    || source.sizeBytes < 0 || !finiteNumber(source.modifiedAtMs) || source.modifiedAtMs < 0) {
    invalid(`source provenance #${index + 1}`);
  }
  if (source.analysisStatus === 'building') {
    if (source.firstTimestampSec !== null || source.durationSec !== null
      || source.candidates.length !== 0 || source.sampleTimesSec.length !== 0
      || source.sampleCandidateIds.length !== 0) invalid(`building source #${index + 1}`);
    return;
  }
  const firstTimestampSec = source.firstTimestampSec;
  const durationSec = source.durationSec;
  if (!finiteNumber(firstTimestampSec) || !finiteNumber(durationSec) || durationSec <= 0) {
    if (source.firstTimestampSec !== null || source.durationSec !== null
      || source.candidates.length !== 0 || source.sampleTimesSec.length !== 0
      || source.sampleCandidateIds.length !== 0 || source.analysisStatus !== 'failed') {
      invalid(`metadata source #${index + 1}`);
    }
    return;
  }
  if (source.candidates.length < 1 || source.candidates.length > 4
    || source.sampleTimesSec.length !== TEMPORAL_FRAME_COUNT
    || source.sampleCandidateIds.length !== TEMPORAL_FRAME_COUNT) {
    invalid(`sampleTimes source #${index + 1}`);
  }
  const candidateIds = new Set<string>();
  source.candidates.forEach((candidate) => {
    if (!/^c\d{2}$/.test(candidate.id) || candidateIds.has(candidate.id)
      || !finiteNumber(candidate.startSec) || !finiteNumber(candidate.endSec)
      || candidate.startSec < 0 || candidate.endSec > durationSec
      || candidate.endSec - candidate.startSec < 0.1) invalid(`candidate source #${index + 1}`);
    candidateIds.add(candidate.id);
  });
  const candidateById = new Map(source.candidates.map((candidate) => [candidate.id, candidate]));
  const end = firstTimestampSec + durationSec;
  source.sampleTimesSec.forEach((time, timeIndex) => {
    const candidate = candidateById.get(source.sampleCandidateIds[timeIndex]);
    const offset = time - firstTimestampSec;
    if (!candidate || !finiteNumber(time) || time <= firstTimestampSec || time >= end
      || (timeIndex > 0 && time <= source.sampleTimesSec[timeIndex - 1])
      || offset <= candidate.startSec || offset >= candidate.endSec) {
      invalid(`sampleTimes source #${index + 1}`);
    }
  });
  const sampledCandidateIds = new Set(source.sampleCandidateIds);
  if (sampledCandidateIds.size !== candidateIds.size
    || [...candidateIds].some((candidateId) => !sampledCandidateIds.has(candidateId))) {
    invalid(`candidate coverage source #${index + 1}`);
  }
}

function validateSheet(
  sheet: TemporalEvidenceSheet,
  source: TemporalEvidenceSource,
  index: number,
): void {
  if (sheet.assetId !== source.assetId || sheet.fileName !== temporalSheetFileName(index)
    || !/^[a-f0-9]{64}$/.test(sheet.sha256) || !Number.isSafeInteger(sheet.byteLength)
    || sheet.byteLength <= 0 || sheet.byteLength > MAX_TEMPORAL_SHEET_BYTES
    || sheet.cells.length !== TEMPORAL_FRAME_COUNT) {
    invalid(`sheet #${index + 1}`);
  }
  let decoded = 0;
  sheet.cells.forEach((cell, cellIndex) => {
    const expectedTime = source.sampleTimesSec[cellIndex] ?? null;
    const timeMatches = expectedTime === null
      ? cell.timestampSec === null
      : finiteNumber(cell.timestampSec) && sameTime(cell.timestampSec, expectedTime);
    const expectedCandidate = source.sampleCandidateIds[cellIndex] ?? null;
    if (cell.index !== cellIndex + 1 || cell.candidateId !== expectedCandidate || !timeMatches) {
      invalid(`cell #${cellIndex + 1}`);
    }
    if (cell.status === 'decoded') {
      if (cell.error !== undefined || cell.timestampSec === null) invalid(`decoded cell #${cellIndex + 1}`);
      decoded += 1;
    } else if (cell.status !== 'error' || !cell.error || !CELL_ERRORS.has(cell.error)) {
      invalid(`error cell #${cellIndex + 1}`);
    }
  });
  const status = decoded === TEMPORAL_FRAME_COUNT ? 'complete' : decoded === 0 ? 'failed' : 'partial';
  if (sheet.status !== status || sheet.usable !== (status === 'complete')
    || source.analysisStatus !== status) invalid(`usable/status sheet #${index + 1}`);
}

export function validateTemporalEvidenceManifest(
  value: unknown,
  expected?: TemporalManifestExpectation,
): TemporalEvidenceManifest {
  if (!isRecord(value) || value.version !== 2
    || (value.status !== 'building' && value.status !== 'ready')
    || typeof value.generationInputHash !== 'string'
    || !/^[a-f0-9]{64}$/.test(value.generationInputHash)
    || !Number.isSafeInteger(value.totalUniqueVideoAssets)
    || !Number.isSafeInteger(value.attemptedVideoAssets)
    || !Number.isSafeInteger(value.analyzedVideoAssets)
    || typeof value.truncated !== 'boolean'
    || !Array.isArray(value.sources) || !Array.isArray(value.sheets)) invalid('shape');
  const manifest = value as unknown as TemporalEvidenceManifest;
  if (manifest.sources.some((source) => !isRecord(source) || !Array.isArray(source.candidates)
    || source.candidates.some((candidate) => !isRecord(candidate))
    || !Array.isArray(source.sampleTimesSec) || !Array.isArray(source.sampleCandidateIds))
    || manifest.sheets.some((sheet) => !isRecord(sheet) || !Array.isArray(sheet.cells)
      || sheet.cells.some((cell) => !isRecord(cell)))) invalid('nested shape');
  if (manifest.totalUniqueVideoAssets < 0
    || manifest.attemptedVideoAssets !== manifest.sources.length
    || manifest.sources.length > MAX_TEMPORAL_VIDEOS
    || manifest.totalUniqueVideoAssets < manifest.sources.length
    || manifest.truncated !== (manifest.sources.length < manifest.totalUniqueVideoAssets)) {
    invalid('counts/truncated');
  }
  manifest.sources.forEach((source, index) => validateSource(source, index));
  if (manifest.status === 'building') {
    if (manifest.analyzedVideoAssets !== 0 || manifest.sheets.length !== 0
      || manifest.sources.some((source) => source.analysisStatus !== 'building')) invalid('building state');
  } else {
    if (manifest.sheets.length !== manifest.sources.length) invalid('sheet count');
    manifest.sheets.forEach((sheet, index) => validateSheet(sheet, manifest.sources[index], index));
    if (manifest.analyzedVideoAssets !== manifest.sheets.filter((sheet) => sheet.usable).length) {
      invalid('analyzed count');
    }
  }
  if (expected) {
    if (manifest.generationInputHash !== expected.generationInputHash) invalid('generationInputHash');
    if (manifest.totalUniqueVideoAssets !== expected.totalUniqueVideoAssets
      || expected.sources.length !== manifest.sources.length) invalid('expected provenance count');
    expected.sources.forEach((source, index) => {
      const actual = manifest.sources[index];
      if (!actual || source.assetId !== actual.assetId || source.path !== actual.path
        || source.sizeBytes !== actual.sizeBytes || source.modifiedAtMs !== actual.modifiedAtMs) {
        invalid(`provenance #${index + 1}`);
      }
    });
  }
  return manifest;
}
