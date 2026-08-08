/** Đoạn cắt tối thiểu — khớp filter trong VideoCutter.save + IPC trim. */
export const MIN_VIDEO_SEG_SEC = 0.5;

/** Giữ [start,end] trong video và đảm bảo bề rộng ≥ minSec (nếu dur cho phép). */
export function clampVideoRegion(a: number, b: number, dur: number, minSec = MIN_VIDEO_SEG_SEC): [number, number] {
  if (dur <= 0) return [0, 0];
  let start = Math.max(0, Math.min(a, dur));
  let end = Math.max(0, Math.min(b, dur));
  if (end < start) [start, end] = [end, start];
  const span = end - start;
  if (span >= minSec) return [start, end];
  if (dur < minSec) return [0, dur];
  if (start + minSec <= dur) return [start, start + minSec];
  if (end - minSec >= 0) return [end - minSec, end];
  return [0, Math.min(dur, minSec)];
}

/** Dịch chuyển [start,end] giữ nguyên độ dài, clamp trong [0,dur]. */
export function shiftVideoRegion(a: number, b: number, delta: number, dur: number, minSec = MIN_VIDEO_SEG_SEC): [number, number] {
  if (dur <= 0) return [0, 0];
  const span = Math.max(minSec, b - a);
  let start = a + delta;
  let end = start + span;
  if (start < 0) {
    start = 0;
    end = span;
  }
  if (end > dur) {
    end = dur;
    start = Math.max(0, dur - span);
  }
  return clampVideoRegion(start, end, dur, minSec);
}

export function isValidVideoSegment(a: number, b: number, minSec = MIN_VIDEO_SEG_SEC): boolean {
  return b - a >= minSec - 1e-6;
}
