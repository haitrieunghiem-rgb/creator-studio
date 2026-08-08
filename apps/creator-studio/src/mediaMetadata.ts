import {
  ALL_FORMATS,
  Input,
  UrlSource,
  rangeOnlyFetch,
} from '@v3/media/mediabunny-url-source';

export { rangeOnlyFetch };

const MAX_PROBE_CACHE_BYTES = 8 * 1024 * 1024;
const DEFAULT_PROBE_TIMEOUT_MS = 8_000;

export type VideoMetadata = {
  durationSec: number;
  width: number;
  height: number;
  hasAudio: boolean;
};

export type VideoMetadataByAssetId = ReadonlyMap<string, VideoMetadata>;

export type AudioMetadata = {
  durationSec: number;
};

export type AudioMetadataByAssetId = ReadonlyMap<string, AudioMetadata>;

function finitePositive(value: number | null): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

async function withTimeout<T>(operation: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} quá ${timeoutMs / 1_000}s`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function probeVideoMetadata({
  url,
  name,
  timeoutMs = DEFAULT_PROBE_TIMEOUT_MS,
}: {
  url: string;
  name: string;
  timeoutMs?: number;
}): Promise<VideoMetadata> {
  const input = new Input({
    source: new UrlSource(url, {
      fetchFn: rangeOnlyFetch,
      getRetryDelay: () => null,
      maxCacheSize: MAX_PROBE_CACHE_BYTES,
      parallelism: 1,
    }),
    formats: ALL_FORMATS,
  });

  try {
    return await withTimeout((async () => {
      const videoTrack = await input.getPrimaryVideoTrack();
      if (!videoTrack) throw new Error('không có video track');

      const [durationSec, width, height, audioTracks, canDecode] = await Promise.all([
        videoTrack.getDurationFromMetadata({ skipLiveWait: true }),
        videoTrack.getDisplayWidth(),
        videoTrack.getDisplayHeight(),
        input.getAudioTracks(),
        videoTrack.canDecode(),
      ]);
      if (!canDecode) throw new Error('codec video không được WebView hỗ trợ');
      if (!finitePositive(durationSec)) throw new Error('không đọc được duration từ metadata');
      if (!finitePositive(width) || !finitePositive(height)) {
        throw new Error('kích thước khung hình không hợp lệ');
      }

      return {
        durationSec,
        width: Math.round(width),
        height: Math.round(height),
        hasAudio: audioTracks.length > 0,
      };
    })(), timeoutMs, `Đọc metadata ${name}`);
  } catch (reason) {
    const detail = reason instanceof Error ? reason.message : String(reason);
    throw new Error(`Không phân tích được media "${name}": ${detail}`);
  } finally {
    input.dispose();
  }
}

export async function probeAudioMetadata({
  url,
  name,
  timeoutMs = DEFAULT_PROBE_TIMEOUT_MS,
}: {
  url: string;
  name: string;
  timeoutMs?: number;
}): Promise<AudioMetadata> {
  const input = new Input({
    source: new UrlSource(url, {
      fetchFn: rangeOnlyFetch,
      getRetryDelay: () => null,
      maxCacheSize: MAX_PROBE_CACHE_BYTES,
      parallelism: 1,
    }),
    formats: ALL_FORMATS,
  });

  try {
    return await withTimeout((async () => {
      const audioTrack = await input.getPrimaryAudioTrack();
      if (!audioTrack) throw new Error('không có audio track');
      const [durationSec, canDecode] = await Promise.all([
        audioTrack.getDurationFromMetadata({ skipLiveWait: true }),
        audioTrack.canDecode(),
      ]);
      if (!canDecode) throw new Error('codec audio không được WebView hỗ trợ');
      if (!finitePositive(durationSec)) throw new Error('không đọc được duration từ metadata');
      return { durationSec };
    })(), timeoutMs, `Đọc metadata ${name}`);
  } catch (reason) {
    const detail = reason instanceof Error ? reason.message : String(reason);
    throw new Error(`Không phân tích được media "${name}": ${detail}`);
  } finally {
    input.dispose();
  }
}
