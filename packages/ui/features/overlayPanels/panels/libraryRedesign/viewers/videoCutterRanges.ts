import { isValidVideoSegment } from './videoCutterRegion';

export type VideoCutSegment = { id: number; a: number; b: number };

function sameRange(a: [number, number], b: [number, number], eps = 0.05): boolean {
  return Math.abs(a[0] - b[0]) <= eps && Math.abs(a[1] - b[1]) <= eps;
}

/** Gom mọi đoạn đã commit + đoạn draft hợp lệ (tránh mất đoạn cuối khi chưa bấm Thêm). */
export function collectCutRanges(
  segments: VideoCutSegment[],
  region: [number, number],
  editingSegId: number | null,
): [number, number][] {
  const out: [number, number][] = [];
  for (const s of segments) {
    const r: [number, number] = [s.a, s.b];
    if (!isValidVideoSegment(r[0], r[1])) continue;
    if (out.some((x) => sameRange(x, r))) continue;
    out.push(r);
  }
  if (editingSegId !== null) return out;
  if (!isValidVideoSegment(region[0], region[1])) return out;
  if (out.some((x) => sameRange(x, region))) return out;
  out.push(region);
  return out;
}

export function secFromClientX(clientX: number, rect: DOMRect, dur: number): number {
  if (dur <= 0) return 0;
  const frac = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
  return frac * dur;
}
