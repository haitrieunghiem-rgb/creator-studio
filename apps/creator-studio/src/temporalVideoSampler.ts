import { convertFileSrc } from '@tauri-apps/api/core';
import {
  ALL_FORMATS,
  CanvasSink,
  Input,
  UrlSource,
  rangeOnlyFetch,
} from '@v3/media/mediabunny-url-source';
import type { MediaAsset } from './contracts';
import type {
  TemporalCandidate,
  TemporalCellError,
  TemporalEvidenceCell,
} from './temporalEvidenceContract';
import {
  rankHighlightWindows,
  type HighlightWindow,
  type VisualFrame,
} from './luminaMediaAlgorithms';
import {
  TEMPORAL_ANALYSIS_TIMEOUT_MS,
  TEMPORAL_DECODE_CONCURRENCY,
  TEMPORAL_FRAME_COUNT,
  TEMPORAL_FRAME_HEIGHT,
  TEMPORAL_FRAME_WIDTH,
  TEMPORAL_TOTAL_TIMEOUT_MS,
} from './temporalEvidenceLimits';

export type TemporalSampledCell = TemporalEvidenceCell & {
  frame?: CanvasImageSource;
};

export type TemporalSampledVideo = {
  assetId: string;
  firstTimestampSec: number | null;
  durationSec: number | null;
  candidates: TemporalCandidate[];
  sampleTimesSec: number[];
  sampleCandidateIds: string[];
  cells: TemporalSampledCell[];
};

const COARSE_FRAME_COUNT = 48;
const COARSE_FRAME_WIDTH = 64;
const COARSE_FRAME_HEIGHT = 36;
const MAX_CANDIDATES = 4;
const TIMESTAMP_SCALE = 1_000_000;
const round = (value: number) => Math.round(value * TIMESTAMP_SCALE) / TIMESTAMP_SCALE;

export function normalizeTemporalCandidates(
  durationSec: number,
  minimumCoverageSec: number,
  highlights: readonly HighlightWindow[],
): TemporalCandidate[] {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return [];
  const span = Math.min(durationSec, Math.max(0.5, minimumCoverageSec, Math.min(6, durationSec)));
  const fallbackCount = Math.min(MAX_CANDIDATES, Math.max(1, Math.ceil(durationSec / span)));
  const rankedHighlights = highlights
    .filter((highlight) => Number.isFinite(highlight.score) && highlight.score > 0)
    .sort((left, right) => right.score - left.score || left.startSec - right.startSec);
  const seeds = rankedHighlights.length > 0
    ? rankedHighlights
    : Array.from({ length: fallbackCount }, (_, index) => ({
      startSec: durationSec * (index / fallbackCount),
      endSec: durationSec * ((index + 1) / fallbackCount),
      score: fallbackCount - index,
    } as HighlightWindow));
  const seen = new Set<string>();
  const windows: Array<{ startSec: number; endSec: number }> = [];
  for (const seed of seeds) {
    const center = Math.max(0, Math.min(durationSec, (seed.startSec + seed.endSec) / 2));
    const startSec = Math.max(0, Math.min(durationSec - span, center - span / 2));
    const endSec = Math.min(durationSec, startSec + span);
    const key = `${startSec}:${endSec}`;
    if (!seen.has(key)) {
      seen.add(key);
      windows.push({ startSec, endSec });
    }
    if (windows.length >= MAX_CANDIDATES) break;
  }
  return windows.sort((left, right) => left.startSec - right.startSec).map((window, index) => ({
    id: `c${String(index + 1).padStart(2, '0')}`,
    ...window,
  }));
}

export function temporalCandidateSamplePlan(
  firstTimestampSec: number,
  durationSec: number,
  candidates: readonly TemporalCandidate[],
): { sampleTimesSec: number[]; sampleCandidateIds: string[] } {
  if (!Number.isFinite(firstTimestampSec) || !Number.isFinite(durationSec)
    || durationSec <= 0 || candidates.length < 1 || candidates.length > MAX_CANDIDATES) {
    throw new Error('Candidate temporal không hợp lệ');
  }
  const samples: Array<{ timestampSec: number; candidateId: string }> = [];
  const base = Math.floor(TEMPORAL_FRAME_COUNT / candidates.length);
  let remainder = TEMPORAL_FRAME_COUNT % candidates.length;
  for (const candidate of candidates) {
    const count = base + (remainder > 0 ? 1 : 0);
    remainder = Math.max(0, remainder - 1);
    const span = candidate.endSec - candidate.startSec;
    for (let index = 0; index < count; index += 1) {
      samples.push({
        timestampSec: round(
          firstTimestampSec + candidate.startSec + span * ((index + 0.5) / count),
        ),
        candidateId: candidate.id,
      });
    }
  }
  samples.sort((left, right) => (
    left.timestampSec - right.timestampSec || left.candidateId.localeCompare(right.candidateId)
  ));
  const candidateById = new Map(candidates.map((candidate) => [candidate.id, candidate]));
  for (let index = 1; index < samples.length; index += 1) {
    const previous = samples[index - 1];
    const sample = samples[index];
    if (sample.timestampSec > previous.timestampSec) continue;
    const candidate = candidateById.get(sample.candidateId);
    const bumpedTimestamp = (
      Math.round(previous.timestampSec * TIMESTAMP_SCALE) + 1
    ) / TIMESTAMP_SCALE;
    if (!candidate || bumpedTimestamp >= firstTimestampSec + candidate.endSec) {
      throw new Error('Candidate temporal không đủ khoảng cho timestamp duy nhất');
    }
    sample.timestampSec = bumpedTimestamp;
  }
  if (samples.some((sample, index) => (
    index > 0 && sample.timestampSec <= samples[index - 1].timestampSec
  ))) {
    throw new Error('Candidate temporal tạo timestamp không tăng dần');
  }
  return {
    sampleTimesSec: samples.map((sample) => sample.timestampSec),
    sampleCandidateIds: samples.map((sample) => sample.candidateId),
  };
}

class TemporalSampleFailure extends Error {
  constructor(readonly code: TemporalCellError) {
    super(code);
  }
}

class TemporalTimeout extends Error {}

function abortError(): Error {
  return new Error('Phân tích khoảnh khắc video đã bị hủy');
}

function assertActive(signal: AbortSignal): void {
  if (signal.aborted) throw abortError();
}

function timeout<T>(
  operation: Promise<T>,
  timeoutMs: number,
  onTimeout: () => void,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      onTimeout();
      reject(new TemporalTimeout(`Temporal decode quá ${timeoutMs / 1_000}s`));
    }, timeoutMs);
  });
  return Promise.race([operation, deadline]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export function temporalSampleTimes(
  firstTimestampSec: number,
  durationSec: number,
): number[] {
  if (!Number.isFinite(firstTimestampSec)
    || !Number.isFinite(durationSec)
    || durationSec <= 0) {
    throw new Error('Timestamp/duration video không hợp lệ');
  }
  return Array.from({ length: TEMPORAL_FRAME_COUNT }, (_, index) => (
    firstTimestampSec + durationSec * ((index + 0.5) / TEMPORAL_FRAME_COUNT)
  ));
}

function errorCells(
  sampleTimesSec: number[],
  sampleCandidateIds: string[],
  error: TemporalCellError,
): TemporalSampledCell[] {
  return Array.from({ length: TEMPORAL_FRAME_COUNT }, (_, index) => ({
    index: index + 1,
    candidateId: sampleCandidateIds[index] ?? null,
    timestampSec: sampleTimesSec[index] ?? null,
    status: 'error',
    error,
  }));
}

async function sampleVideo(
  asset: MediaAsset,
  runSignal: AbortSignal,
  minimumCoverageSec: number,
): Promise<TemporalSampledVideo> {
  const localAbort = new AbortController();
  const abortLocal = () => localAbort.abort();
  runSignal.addEventListener('abort', abortLocal, { once: true });
  const input = new Input({
    source: new UrlSource(convertFileSrc(asset.path), {
      fetchFn: (request, init) => rangeOnlyFetch(request, {
        ...init,
        signal: localAbort.signal,
      }),
      getRetryDelay: () => null,
      maxCacheSize: 8 * 1024 * 1024,
      parallelism: 1,
    }),
    formats: ALL_FORMATS,
  });
  let firstTimestampSec: number | null = null;
  let durationSec: number | null = null;
  let candidates: TemporalCandidate[] = [];
  let sampleTimesSec: number[] = [];
  let sampleCandidateIds: string[] = [];
  let cells: TemporalSampledCell[] = [];
  try {
    const operation = (async () => {
      assertActive(runSignal);
      const track = await input.getPrimaryVideoTrack();
      if (!track) throw new TemporalSampleFailure('metadata-unavailable');
      const [firstTimestamp, metadataDuration, canDecode] = await Promise.all([
        track.getFirstTimestamp(),
        track.getDurationFromMetadata({ skipLiveWait: true }),
        track.canDecode(),
      ]);
      const duration = metadataDuration
        ?? await track.computeDuration({ skipLiveWait: true });
      if (!Number.isFinite(firstTimestamp) || !Number.isFinite(duration) || duration <= 0) {
        throw new TemporalSampleFailure('metadata-unavailable');
      }
      firstTimestampSec = firstTimestamp;
      durationSec = duration;
      if (!canDecode) throw new TemporalSampleFailure('codec-unsupported');

      let highlights: HighlightWindow[] = [];
      try {
        const coarseTimes = Array.from({ length: COARSE_FRAME_COUNT }, (_, index) => (
          firstTimestamp + duration * ((index + 0.5) / COARSE_FRAME_COUNT)
        ));
        const coarseSink = new CanvasSink(track, {
          width: COARSE_FRAME_WIDTH,
          height: COARSE_FRAME_HEIGHT,
          fit: 'cover',
          poolSize: 3,
        });
        const frames: VisualFrame[] = [];
        let coarseIndex = 0;
        for await (const result of coarseSink.canvasesAtTimestamps(coarseTimes, { skipLiveWait: true })) {
          if (!result) break;
          const canvas = document.createElement('canvas');
          canvas.width = COARSE_FRAME_WIDTH;
          canvas.height = COARSE_FRAME_HEIGHT;
          const context = canvas.getContext('2d', { willReadFrequently: true });
          if (!context) break;
          context.drawImage(result.canvas, 0, 0, COARSE_FRAME_WIDTH, COARSE_FRAME_HEIGHT);
          frames.push({
            timeSec: coarseTimes[coarseIndex] - firstTimestamp,
            width: COARSE_FRAME_WIDTH,
            height: COARSE_FRAME_HEIGHT,
            rgba: context.getImageData(0, 0, COARSE_FRAME_WIDTH, COARSE_FRAME_HEIGHT).data,
          });
          coarseIndex += 1;
        }
        highlights = rankHighlightWindows(frames, [], duration, MAX_CANDIDATES);
      } catch {
        highlights = [];
      }
      candidates = normalizeTemporalCandidates(duration, minimumCoverageSec, highlights);
      ({ sampleTimesSec, sampleCandidateIds } = temporalCandidateSamplePlan(
        firstTimestamp, duration, candidates,
      ));
      cells = errorCells(sampleTimesSec, sampleCandidateIds, 'frame-unavailable');

      const sink = new CanvasSink(track, {
        width: TEMPORAL_FRAME_WIDTH,
        height: TEMPORAL_FRAME_HEIGHT,
        fit: 'contain',
        poolSize: TEMPORAL_FRAME_COUNT,
      });
      let index = 0;
      for await (const result of sink.canvasesAtTimestamps(sampleTimesSec, {
        skipLiveWait: true,
      })) {
        assertActive(runSignal);
        if (index >= TEMPORAL_FRAME_COUNT) break;
        if (result) {
          cells[index] = {
            index: index + 1,
            candidateId: sampleCandidateIds[index] ?? null,
            timestampSec: sampleTimesSec[index],
            status: 'decoded',
            frame: result.canvas,
          };
        }
        index += 1;
      }
    })();
    await timeout(operation, TEMPORAL_ANALYSIS_TIMEOUT_MS, abortLocal);
  } catch (reason) {
    if (runSignal.aborted) throw abortError();
    const error = reason instanceof TemporalSampleFailure
      ? reason.code
      : reason instanceof TemporalTimeout ? 'timeout' : 'decode-failed';
    if (cells.length === 0) cells = errorCells(sampleTimesSec, sampleCandidateIds, error);
    else cells = cells.map((cell) => cell.status === 'decoded' ? cell : { ...cell, error });
  } finally {
    runSignal.removeEventListener('abort', abortLocal);
    localAbort.abort();
    input.dispose();
  }
  return {
    assetId: asset.id,
    firstTimestampSec,
    durationSec,
    candidates,
    sampleTimesSec,
    sampleCandidateIds,
    cells: cells.map((cell) => ({ ...cell })),
  };
}

async function mapWithConcurrency(
  assets: MediaAsset[],
  signal: AbortSignal,
  minimumCoverageByAssetId: ReadonlyMap<string, number>,
): Promise<TemporalSampledVideo[]> {
  const output = new Array<TemporalSampledVideo>(assets.length);
  let cursor = 0;
  async function worker(): Promise<void> {
    while (cursor < assets.length) {
      assertActive(signal);
      const index = cursor;
      cursor += 1;
      output[index] = await sampleVideo(
        assets[index], signal, minimumCoverageByAssetId.get(assets[index].id) ?? 0,
      );
    }
  }
  await Promise.all(Array.from(
    { length: Math.min(TEMPORAL_DECODE_CONCURRENCY, assets.length) },
    () => worker(),
  ));
  return output;
}

export async function analyzeTemporalVideos(
  assets: MediaAsset[],
  signal?: AbortSignal,
  minimumCoverageByAssetId: ReadonlyMap<string, number> = new Map(),
): Promise<TemporalSampledVideo[]> {
  if (signal?.aborted) throw abortError();
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  const operation = mapWithConcurrency(assets, controller.signal, minimumCoverageByAssetId);
  try {
    return await timeout(operation, TEMPORAL_TOTAL_TIMEOUT_MS, cancel);
  } catch (reason) {
    controller.abort();
    void operation.catch(() => undefined);
    throw reason;
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
}
