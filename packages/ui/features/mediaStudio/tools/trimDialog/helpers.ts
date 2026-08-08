import { TIMELINE_TRACK_HEIGHT, FILMSTRIP_MIN_FRAMES, FILMSTRIP_MAX_FRAMES, FILMSTRIP_TARGET_PX_PER_FRAME } from './types';

export function getApi() { return (globalThis as any).creator || null; }

export function fmt(t: number): string {
  if (!Number.isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t - Math.floor(t)) * 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function waitVideoEvent(el: HTMLVideoElement, event: 'loadeddata' | 'loadedmetadata'): Promise<void> {
  return new Promise((resolve, reject) => {
    if (event === 'loadedmetadata' && el.readyState >= 1) {
      resolve();
      return;
    }
    if (event === 'loadeddata' && el.readyState >= 2) {
      resolve();
      return;
    }
    const onOk = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error('Không tải được video cho filmstrip'));
    };
    const cleanup = () => {
      el.removeEventListener(event, onOk);
      el.removeEventListener('error', onErr);
    };
    el.addEventListener(event, onOk, { once: true });
    el.addEventListener('error', onErr, { once: true });
  });
}

export function seekVideoTo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  const safeTime = Math.max(0, Math.min(timeSec, Math.max(0, video.duration - 0.04)));
  if (Math.abs(video.currentTime - safeTime) < 0.02) return Promise.resolve();
  return new Promise((resolve) => {
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    video.addEventListener('seeked', onSeeked);
    video.currentTime = safeTime;
  });
}

async function buildFilmstripFramesViaHost(
  filePath: string,
  durationSec: number,
  frameCount: number,
  thumbnailFn: (path: string, atSec: number) => Promise<unknown>,
): Promise<string[]> {
  const times = Array.from({ length: frameCount }, (_, i) =>
    frameCount === 1 ? durationSec * 0.5 : (i / (frameCount - 1)) * durationSec,
  );

  const frames = await Promise.all(
    times.map(async (t) => {
      try {
        const r = await thumbnailFn(filePath, t);
        if (typeof r === 'string' && r.startsWith('data:')) return r;
        if (r && typeof r === 'object' && typeof (r as { dataUrl?: string }).dataUrl === 'string') {
          return (r as { dataUrl: string }).dataUrl;
        }
      } catch {
        /* skip failed frame */
      }
      return '';
    }),
  );

  return frames.filter(Boolean);
}

async function buildFilmstripFramesFromUrl(url: string, durationSec: number, frameCount: number): Promise<string[]> {
  if (!url || durationSec <= 0 || frameCount <= 0) return [];

  const probe = document.createElement('video');
  probe.muted = true;
  probe.playsInline = true;
  probe.preload = 'auto';
  probe.src = url;

  await waitVideoEvent(probe, 'loadedmetadata');
  await waitVideoEvent(probe, 'loadeddata');

  const vw = probe.videoWidth || 160;
  const vh = probe.videoHeight || 90;
  const thumbH = TIMELINE_TRACK_HEIGHT;
  const thumbW = Math.max(32, Math.round(thumbH * (vw / vh)));

  const canvas = document.createElement('canvas');
  canvas.width = thumbW;
  canvas.height = thumbH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    probe.removeAttribute('src');
    probe.load();
    return [];
  }

  const frames: string[] = [];
  for (let i = 0; i < frameCount; i += 1) {
    const t = frameCount === 1 ? durationSec * 0.5 : (i / (frameCount - 1)) * durationSec;
    await seekVideoTo(probe, t);
    ctx.drawImage(probe, 0, 0, thumbW, thumbH);
    try {
      frames.push(canvas.toDataURL('image/jpeg', 0.62));
    } catch {
      // Canvas tainted — bỏ qua frame này
    }
  }

  probe.removeAttribute('src');
  probe.load();
  return frames;
}

export async function buildFilmstripFrames(
  sourcePath: string,
  url: string,
  durationSec: number,
  frameCount: number,
): Promise<string[]> {
  const api = getApi();
  if (sourcePath && api?.video?.thumbnail) {
    return buildFilmstripFramesViaHost(sourcePath, durationSec, frameCount, api.video.thumbnail);
  }
  if (url) {
    return buildFilmstripFramesFromUrl(url, durationSec, frameCount);
  }
  return [];
}

export function calcFilmstripFrameCount(timelineWidth: number): number {
  const basis = timelineWidth > 0 ? timelineWidth : 640;
  return Math.max(
    FILMSTRIP_MIN_FRAMES,
    Math.min(FILMSTRIP_MAX_FRAMES, Math.floor(basis / FILMSTRIP_TARGET_PX_PER_FRAME)),
  );
}
