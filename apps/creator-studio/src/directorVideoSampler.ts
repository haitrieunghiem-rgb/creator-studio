import { convertFileSrc } from '@tauri-apps/api/core';
import {
  ALL_FORMATS,
  CanvasSink,
  Input,
  UrlSource,
  rangeOnlyFetch,
} from '@v3/media/mediabunny-url-source';
import type { MediaAsset } from './contracts';

export const VIDEO_ANALYSIS_CELL_WIDTH = 320;
export const VIDEO_ANALYSIS_CELL_HEIGHT = 210;
const ANALYSIS_TIMEOUT_MS = 12_000;
const TOTAL_ANALYSIS_TIMEOUT_MS = 120_000;
const DECODE_CONCURRENCY = 2;
const SAMPLE_FRACTIONS = [0.15, 0.5, 0.85] as const;

export type AnalyzedVideo = {
  label: number;
  assetId: string;
  sampleTimesSec: number[];
  error?: string;
  frames: CanvasImageSource[];
};

function timeout<T>(
  operation: Promise<T>,
  label: string,
  timeoutMs: number,
  onTimeout: () => void,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      onTimeout();
      reject(new Error(`${label} quá ${timeoutMs / 1_000}s`));
    }, timeoutMs);
  });
  return Promise.race([operation, deadline]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function abortError(): Error {
  return new Error('Phân tích video đã bị hủy');
}

function assertActive(signal: AbortSignal): void {
  if (signal.aborted) throw abortError();
}

export function videoSampleTimes(firstTimestamp: number, durationSec: number): number[] {
  return SAMPLE_FRACTIONS.map((fraction) => firstTimestamp + durationSec * fraction);
}

async function analyzeVideo(
  asset: MediaAsset,
  label: number,
  runSignal: AbortSignal,
): Promise<AnalyzedVideo> {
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
  try {
    return await timeout((async () => {
      assertActive(runSignal);
      const track = await input.getPrimaryVideoTrack();
      if (!track) throw new Error(`${asset.name} không có video track`);
      const [firstTimestamp, metadataDuration, canDecode] = await Promise.all([
        track.getFirstTimestamp(),
        track.getDurationFromMetadata({ skipLiveWait: true }),
        track.canDecode(),
      ]);
      if (!canDecode) throw new Error(`Codec video không được WebView hỗ trợ: ${asset.name}`);
      const durationSec = metadataDuration
        ?? await track.computeDuration({ skipLiveWait: true });
      if (!Number.isFinite(firstTimestamp)
        || !Number.isFinite(durationSec)
        || durationSec <= 0) {
        throw new Error(`Không đọc được timestamp/duration video: ${asset.name}`);
      }

      const sampleTimesSec = videoSampleTimes(firstTimestamp, durationSec);
      const frameHeight = VIDEO_ANALYSIS_CELL_HEIGHT - 30;
      const sink = new CanvasSink(track, {
        width: Math.floor(VIDEO_ANALYSIS_CELL_WIDTH / SAMPLE_FRACTIONS.length),
        height: frameHeight,
        fit: 'contain',
        poolSize: SAMPLE_FRACTIONS.length,
      });
      const frames: CanvasImageSource[] = [];
      for await (const result of sink.canvasesAtTimestamps(sampleTimesSec, {
        skipLiveWait: true,
      })) {
        assertActive(runSignal);
        if (!result) throw new Error(`Không lấy được frame từ ${asset.name}`);
        frames.push(result.canvas);
      }
      if (frames.length !== sampleTimesSec.length) {
        throw new Error(`Không lấy đủ frame từ ${asset.name}`);
      }
      return { label, assetId: asset.id, sampleTimesSec, frames };
    })(), `Phân tích ${asset.name}`, ANALYSIS_TIMEOUT_MS, abortLocal);
  } catch (reason) {
    if (runSignal.aborted) throw abortError();
    return {
      label,
      assetId: asset.id,
      sampleTimesSec: [],
      error: reason instanceof Error ? reason.message : String(reason),
      frames: [],
    };
  } finally {
    runSignal.removeEventListener('abort', abortLocal);
    localAbort.abort();
    input.dispose();
  }
}

async function mapWithConcurrency(
  assets: MediaAsset[],
  signal: AbortSignal,
): Promise<AnalyzedVideo[]> {
  const output = new Array<AnalyzedVideo>(assets.length);
  let cursor = 0;
  async function run(): Promise<void> {
    while (cursor < assets.length) {
      assertActive(signal);
      const index = cursor;
      cursor += 1;
      output[index] = await analyzeVideo(assets[index], index + 1, signal);
    }
  }
  await Promise.all(Array.from(
    { length: Math.min(DECODE_CONCURRENCY, assets.length) },
    () => run(),
  ));
  return output;
}

export async function analyzeDirectorVideos(assets: MediaAsset[]): Promise<AnalyzedVideo[]> {
  const controller = new AbortController();
  const operation = mapWithConcurrency(assets, controller.signal);
  try {
    return await timeout(
      operation,
      'Phân tích catalog video',
      TOTAL_ANALYSIS_TIMEOUT_MS,
      () => controller.abort(),
    );
  } catch (reason) {
    controller.abort();
    void operation.catch(() => undefined);
    throw reason;
  }
}
