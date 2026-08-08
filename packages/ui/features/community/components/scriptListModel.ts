// ============================================================
// Model thuần cho màn Quản lý Kịch bản.
//
// Design (Claude Design handoff) hiển thị mỗi kịch bản với: cảnh / chữ / thời lượng
// / trạng thái / tiến độ / ngày cập nhật. Kịch bản THẬT (`scripts: any[]` trong
// productivityStore) KHÔNG lưu sẵn các số này — ta DERIVE từ scene model:
//   scenes      = ensureScenes(script).length
//   words       = totalWords(scenes)
//   durSec      = totalEstimatedDur(scenes)            (ước lượng đọc voiceover)
//   progress    = completed ? 100 : (cảnh-có-lời / tổng-cảnh) * 100
//   preview     = lời thoại cảnh đầu (thay "genre" giả của design)
//   updatedAt   = mốc thời gian THẬT (ghi khi sửa — xem ScriptView.stampUpdated)
// Tách ra file thuần để test được, không lẫn JSX.
// ============================================================
import {
  ensureScenes,
  totalWords,
  totalEstimatedDur,
  countWordsHtml,
  plainFromHtml,
} from '../scriptStudio/sceneModel';

export type ScriptFilter = 'all' | 'draft' | 'done';
export type ScriptVariant = 'table' | 'rich' | 'compact';
export type ScriptSortKey = 'title' | 'scenes' | 'words' | 'dur' | 'updated';
export type SortDir = 'asc' | 'desc';

export interface ScriptCard {
  id: string;
  title: string;
  /** Trích nội dung cảnh đầu — thay cho field "genre" (design) vốn KHÔNG có thật. */
  preview: string;
  scenes: number;
  words: number;
  durSec: number;
  completed: boolean;
  /** 0..100 — completed = 100, còn lại = tỉ lệ cảnh đã có lời thoại. */
  progress: number;
  /** ms epoch — undefined nếu kịch bản cũ chưa từng sửa sau khi thêm field. */
  updatedAt?: number;
}

/** Derive 1 thẻ hiển thị từ object kịch bản thô. Thuần — không đụng DOM ngoài scene model. */
export function deriveScriptCard(script: any, untitledLabel = 'Không tên'): ScriptCard {
  const scenes = ensureScenes(script);
  const filled = scenes.filter((s) => countWordsHtml(s.narrationHtml) > 0).length;
  const completed = !!script?.completed;
  const progress = completed
    ? 100
    : scenes.length
      ? Math.round((filled / scenes.length) * 100)
      : 0;
  const firstNarr = scenes.find((s) => plainFromHtml(s.narrationHtml).length > 0)?.narrationHtml || '';
  return {
    id: String(script?.id ?? ''),
    title: String(script?.title || script?.name || untitledLabel),
    preview: plainFromHtml(firstNarr).slice(0, 160),
    scenes: scenes.length,
    words: totalWords(scenes),
    durSec: totalEstimatedDur(scenes),
    completed,
    progress,
    updatedAt: typeof script?.updatedAt === 'number' ? script.updatedAt : undefined,
  };
}

/** Số có dấu phân cách nghìn kiểu VN. */
export function fmtNum(n: number, locale = 'vi-VN'): string {
  try { return Number(n || 0).toLocaleString(locale); } catch { return String(n || 0); }
}

/** Thời lượng (giây) → nhãn gọn: "—" / "45s" / "9p" / "2g08". */
export function fmtDurSec(sec: number, locale = 'vi'): string {
  const s = Math.max(0, Math.round(sec || 0));
  const isVietnamese = locale.toLowerCase().startsWith('vi');
  if (s === 0) return '—';
  if (s < 60) return s + 's';
  const totalMin = Math.round(s / 60);
  if (totalMin < 60) return totalMin + (isVietnamese ? 'p' : 'm');
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h + (isVietnamese ? 'g' : 'h') + String(m).padStart(2, '0');
}

/** Mốc thời gian → nhãn tương đối tiếng Việt. */
export function relDate(ts?: number, now: number = Date.now(), locale = 'vi'): string {
  if (!ts) return '—';
  const d = new Date(ts);
  const isVietnamese = locale.toLowerCase().startsWith('vi');
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOf(new Date(now)) - startOf(d)) / 86400000);
  if (diffDays <= 0) return isVietnamese ? 'Hôm nay' : 'Today';
  if (diffDays === 1) return isVietnamese ? 'Hôm qua' : 'Yesterday';
  if (diffDays < 7) return isVietnamese ? `${diffDays} ngày trước` : `${diffDays} days ago`;
  if (isVietnamese) {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}/${d.getFullYear()}`;
  }
  return d.toLocaleDateString(locale);
}

/** Lọc theo tab trạng thái + từ khoá (title/preview), rồi sắp xếp. KHÔNG mutate đầu vào. */
export function selectScriptCards(
  cards: ScriptCard[],
  opts: { filter: ScriptFilter; query: string; sortKey: ScriptSortKey; sortDir: SortDir },
): ScriptCard[] {
  let list = cards.slice();
  if (opts.filter === 'draft') list = list.filter((x) => !x.completed);
  else if (opts.filter === 'done') list = list.filter((x) => x.completed);
  const q = opts.query.trim().toLowerCase();
  if (q) list = list.filter((x) => x.title.toLowerCase().includes(q) || x.preview.toLowerCase().includes(q));
  const dir = opts.sortDir === 'asc' ? 1 : -1;
  list.sort((a, b) => {
    let av: number | string;
    let bv: number | string;
    switch (opts.sortKey) {
      case 'title': av = a.title.toLowerCase(); bv = b.title.toLowerCase(); break;
      case 'scenes': av = a.scenes; bv = b.scenes; break;
      case 'words': av = a.words; bv = b.words; break;
      case 'dur': av = a.durSec; bv = b.durSec; break;
      case 'updated': default: av = a.updatedAt ?? 0; bv = b.updatedAt ?? 0; break;
    }
    if (av < bv) return -dir;
    if (av > bv) return dir;
    return 0;
  });
  return list;
}
