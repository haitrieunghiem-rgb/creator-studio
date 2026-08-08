export const PRECISION_HOVER_DELAY_MS = 900;

export interface PrecisionTimeWindow {
  startSec: number;
  endSec: number;
}

export function buildPrecisionTimeWindow(
  durationSec: number,
  anchorSec: number,
): PrecisionTimeWindow {
  const duration = Math.max(0, durationSec);
  const span = Math.min(duration, Math.min(30, Math.max(4, duration / 20)));
  const startSec = Math.min(
    Math.max(0, anchorSec - span / 2),
    Math.max(0, duration - span),
  );
  return { startSec, endSec: startSec + span };
}

export function secFromClientXInWindow(
  clientX: number,
  rect: Pick<DOMRect, 'left' | 'width'>,
  window: PrecisionTimeWindow,
): number {
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
  return window.startSec + ratio * (window.endSec - window.startSec);
}

export function percentInTimeWindow(valueSec: number, window: PrecisionTimeWindow): number {
  const span = Math.max(Number.EPSILON, window.endSec - window.startSec);
  return Math.max(0, Math.min(100, ((valueSec - window.startSec) / span) * 100));
}

export function precisionPixelsPerSecond(
  currentPixelsPerSecond: number,
  visibleSourceSpanSec: number,
): number {
  const target = 240 / Math.max(0.01, visibleSourceSpanSec);
  return Math.min(200, Math.max(currentPixelsPerSecond, target));
}
