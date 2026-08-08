// Giữ dependency Mediabunny ở package UI đã khai báo; app consumer không import xuyên package boundary.
import {
  ALL_FORMATS,
  AudioBufferSink,
  CanvasSink,
  Input,
  UrlSource,
  VideoSampleSink,
} from 'mediabunny';

export { ALL_FORMATS, AudioBufferSink, CanvasSink, Input, UrlSource, VideoSampleSink };

function requestMethod(input: RequestInfo | URL, init?: RequestInit): string {
  return (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
}

export async function rangeOnlyFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const method = requestMethod(input, init);
  const range = new Headers(init?.headers).get('Range');
  if (method !== 'HEAD' && !range) {
    throw new Error('Media URL chỉ được đọc bằng Range request');
  }
  const response = await fetch(input, init);
  if (method === 'HEAD') return response;
  if (response.status === 206 && response.headers.has('Content-Range')) return response;

  await response.body?.cancel();
  throw new Error(`Media URL không hỗ trợ đọc từng phần (HTTP ${response.status})`);
}

export function isRangeStreamUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'creator-library:'
      || parsed.protocol === 'asset:'
      || parsed.hostname === 'asset.localhost';
  } catch {
    return false;
  }
}
