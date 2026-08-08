// @big-file: bảng data icon (path SVG literal) — miễn trừ data theo §11; types/studio đã tách riêng.
import type { IconDef } from './registryTypes';
import { STUDIO_ICONS } from './registryStudio';
export type { IconDef } from './registryTypes';

/**
 * Bump khi thay đổi registry (xoá / thêm / đổi shape icon).
 * Xem docs/icon-style-guide.md §8.
 */
export const ICON_REGISTRY_VERSION = 13;

/**
 * Các nhóm icon được phép fill đặc theo §1 icon-style-guide.
 * Mọi icon khác render outline-only — Icon.tsx ép fill="none".
 */
export const SOLID_ICONS: ReadonlySet<string> = new Set([
  'Play',         // play media — metaphor cần đặc
  'PlayCircle',   // play trong container
  'Crescent',     // logo motif — đặc theo brand
  'PushpinToolbarFilled', // trạng thái đã ghim — cùng geometry với outline
  // Status dot, star-unlocked, selected-check khai báo solid qua path inline
]);

const _ICONS = {
  Menu: { type: 'duo', bg: ['<circle cx="5" cy="6" r="1.5"/>', '<circle cx="5" cy="12" r="1.5"/>', '<circle cx="5" cy="18" r="1.5"/>'], fg: ['<path d="M10 6q4 -2 10 0"/>', '<path d="M10 12q5 -2 9 0"/>', '<path d="M10 18q3 -2 7 0"/>'] },
  /** Lucide `align-justify` — hamburger 3 gạch ngang */
  AlignJustify: { type: 'stroke', fg: ['M3 6h18', 'M3 12h18', 'M3 18h18'] },
  X: { type: 'stroke', fg: ['M6 6l12 12', 'M18 6L6 18'] },
  Plus: { type: 'stroke', fg: ['M12 5v14', 'M5 12h14'] },
  Minus: { type: 'stroke', fg: ['M5 12h14'] },
  Check: { type: 'stroke', fg: ['M5 13l4 4L19 7'] },
  /* Lucide `search` */
  Search: { type: 'stroke', fg: ['<circle cx="11" cy="11" r="8"/>', '<path d="m21 21-4.34-4.34"/>'] },
  Home: { type: 'duo', bg: ['<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>'], fg: ['<path d="M9 21v-6h6v6"/>'] },
  /* Lucide `globe` — chỉ viền (duo + circle đặc trông như chấm đen nhỏ ở sidebar). */
  Globe: {
    type: 'stroke',
    fg: [
      '<circle cx="12" cy="12" r="9"/>',
      '<path d="M3 12h18"/>',
      '<path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    ],
  },
  Link: { type: 'stroke', fg: ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'] },
  ExternalLink: { type: 'stroke', fg: ['M14 4h6v6', 'M20 4l-9 9', 'M19 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h6'] },

  ArrowLeft: { type: 'stroke', fg: ['M19 12H5', 'M12 19l-7-7 7-7'] },
  ArrowRight: { type: 'stroke', fg: ['M5 12h14', 'M12 5l7 7-7 7'] },
  ArrowUp: { type: 'stroke', fg: ['m5 12 7-7 7 7', 'M12 19V5'] },
  ArrowDown: { type: 'stroke', fg: ['M12 5v14', 'm19 12-7 7-7-7'] },
  ArrowUpDown: { type: 'stroke', fg: ['M7 4v16', 'M3 8l4-4 4 4', 'M17 20V4', 'M21 16l-4 4-4-4'] },
  ChevronLeft: { type: 'stroke', fg: ['M15 18l-6-6 6-6'] },
  ChevronRight: { type: 'stroke', fg: ['M9 18l6-6-6-6'] },
  ChevronUp: { type: 'stroke', fg: ['M6 15l6-6 6 6'] },
  ChevronDown: { type: 'stroke', fg: ['M6 9l6 6 6-6'] },
  ChevronsUpDown: { type: 'stroke', fg: ['M7 15l5 5 5-5', 'M7 9l5-5 5 5'] },
  ChevronsDownUp: { type: 'stroke', fg: ['M7 20l5-5 5 5', 'M7 4l5 5 5-5'] },
  RotateCw: { type: 'stroke', fg: ['M21 12a9 9 0 1 1-3-6.7L21 8', 'M21 3v5h-5'] },
  RotateCcw: { type: 'stroke', fg: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5'] },
  RefreshCw: { type: 'stroke', fg: ['M21 12a9 9 0 0 1-15 6.7L3 16', 'M3 12a9 9 0 0 1 15-6.7L21 8', 'M21 3v5h-5', 'M3 21v-5h5'] },
  Undo2: { type: 'stroke', fg: ['M9 14L4 9l5-5', 'M4 9h11a5 5 0 0 1 0 10h-3'] },

  Play: { type: 'duo', bg: ['<path d="M7 5l12 7-12 7z"/>'] },
  Pause: { type: 'duo', bg: ['<rect x="6" y="5" width="4" height="14" rx="1"/>', '<rect x="14" y="5" width="4" height="14" rx="1"/>'] },
  PlayCircle: { type: 'duo', bg: ['<circle cx="12" cy="12" r="9"/>'], fg: ['<path d="M10 8.5l6 3.5-6 3.5z" fill="currentColor" stroke="none"/>'] },
  Square: { type: 'duo', bg: ['<rect x="6" y="6" width="12" height="12" rx="1.5"/>'] },
  SkipBack: { type: 'duo', bg: ['<path d="M19 5L8 12l11 7z"/>', '<rect x="4" y="5" width="2.5" height="14" rx="1"/>'] },
  SkipForward: { type: 'duo', bg: ['<path d="M5 5l11 7-11 7z"/>', '<rect x="17.5" y="5" width="2.5" height="14" rx="1"/>'] },
  Volume2: { type: 'duo', bg: ['<path d="M11 5L6 9H3v6h3l5 4z"/>'], fg: ['<path d="M16 8a5 5 0 0 1 0 8M19 5a9 9 0 0 1 0 14"/>'] },
  VolumeX: { type: 'duo', bg: ['<path d="M11 5L6 9H3v6h3l5 4z"/>'], fg: ['<path d="M22 9l-5 6M17 9l5 6"/>'] },
  Mic: { type: 'duo', bg: ['<rect x="8" y="3" width="8" height="11" rx="4"/>'], fg: ['<path d="M9 7h6M9 10h6"/>', '<circle cx="12" cy="6" r="0.5" fill="currentColor" stroke="none" opacity="0.7"/>', '<path d="M5 11a7 7 0 0 0 14 0"/>', '<path d="M12 18v3M9 21h6"/>', '<path d="M2 8q1 -1 2 0M2 14q1 -1 2 0M20 8q1 -1 2 0M20 14q1 -1 2 0"/>'] },
  Music: { type: 'duo', bg: ['<circle cx="10" cy="17" r="6"/>'], fg: ['<circle cx="10" cy="17" r="2"/>', '<circle cx="10" cy="17" r="0.5" fill="currentColor" stroke="none"/>', '<path d="M16 4c-1.5 0-2 1.2-2 2.5 0 2 2 3 2 5s-1.5 2.5-3 2.5"/>', '<path d="M14 4l4 -1"/>', '<circle cx="11" cy="14.5" r="1" fill="currentColor" stroke="none" opacity="0.5"/>'] },
  ListMusic: { type: 'duo', bg: ['<circle cx="17" cy="17" r="2.5"/>'], fg: ['<path d="M3 6h11M3 11h11M3 16h7M19.5 17V5l-5 1"/>'] },
  Disc: { type: 'duo', bg: ['<circle cx="12" cy="12" r="9"/>'], fg: ['<circle cx="12" cy="12" r="2.5"/>'] },

  File: { type: 'duo', bg: ['<path d="M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/>'], fg: ['<path d="M14 3v4h4"/>'] },
  /* Lucide `file-text` — stroke outline (menu + command palette dùng chung). */
  FileText: {
    type: 'stroke',
    fg: [
      '<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/>',
      '<path d="M14 2v5a1 1 0 0 0 1 1h5"/>',
      '<path d="M10 9H8"/>',
      '<path d="M16 13H8"/>',
      '<path d="M16 17H8"/>',
    ],
  },
  FileCode: { type: 'duo', bg: ['<path d="M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/>'], fg: ['<path d="M14 3v4h4M10 12l-2 2 2 2M14 12l2 2-2 2"/>'] },
  /* Lucide `printer` — stroke outline (command palette In trang). */
  Printer: {
    type: 'stroke',
    fg: [
      '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>',
      '<path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/>',
      '<rect x="6" y="14" width="12" height="8" rx="1"/>',
    ],
  },
  Folder: { type: 'duo', bg: ['<path d="M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>'] },
  FolderOpen: { type: 'duo', bg: ['<path d="M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v3H3z"/>'], fg: ['<path d="M3 11h18l-2 8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>'] },
  /* Lucide `folder-down` */
  FolderDown: {
    type: 'stroke',
    fg: [
      '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
      '<path d="M12 10v6"/>',
      '<path d="m15 13-3 3-3-3"/>',
    ],
  },
  Save: { type: 'duo', bg: ['<path d="M5 3h12l3 3v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/>'], fg: ['<path d="M7 3v6h9V3M7 21v-7h10v7"/>'] },
  /* Lucide `download` */
  Download: {
    type: 'stroke',
    fg: ['<path d="M12 15V3"/>', '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>', '<path d="m7 10 5 5 5-5"/>'],
  },
  HardDrive: { type: 'duo', bg: ['<rect x="3" y="13" width="18" height="7" rx="2"/>'], fg: ['<path d="M5 13l3-7h8l3 7M7 17h.01M11 17h.01"/>'] },
  Archive: { type: 'duo', bg: ['<rect x="3" y="4" width="18" height="4" rx="1"/>', '<path d="M5 8h14v11a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/>'], fg: ['<path d="M10 12h4"/>'] },
  /* Lucide `database` */
  Database: {
    type: 'stroke',
    fg: [
      '<ellipse cx="12" cy="5" rx="9" ry="3"/>',
      '<path d="M3 5V19A9 3 0 0 0 21 19V5"/>',
      '<path d="M3 12A9 3 0 0 0 21 12"/>',
    ],
  },
  /* Lucide `library` */
  Library: {
    type: 'stroke',
    fg: [
      '<path d="m16 6 4 14"/>',
      '<path d="M12 6v14"/>',
      '<path d="M8 8v12"/>',
      '<path d="M4 4v16"/>',
    ],
  },

  /* Lucide `book-open` */
  BookOpen: {
    type: 'stroke',
    fg: [
      '<path d="M12 7v14"/>',
      '<path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
    ],
  },
  BookMarked: { type: 'duo', bg: ['<path d="M5 3h13a1 1 0 0 1 1 1v17l-5-3-5 3V4M5 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4"/>'] },
  /* Lucide `book-heart` */
  BookHeart: {
    type: 'stroke',
    fg: [
      '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/>',
      '<path d="M8.62 9.8A2.25 2.25 0 1 1 12 6.836a2.25 2.25 0 1 1 3.38 2.966l-2.626 2.856a.998.998 0 0 1-1.507 0z"/>',
    ],
  },
  Bookmark: { type: 'duo', bg: ['<path d="M7 2c-1 0-2 1-2 2v18l7-5 7 5V4c0-1-1-2-2-2z"/>'], fg: ['<path d="M9 7l3 3 3-3"/>', '<circle cx="12" cy="14" r="1.5"/>', '<path d="M11 18l1 2 1-2"/>'] },

  Layers: { type: 'duo', bg: ['<path d="M12 3l9 5-9 5-9-5z"/>'], fg: ['<path d="M3 13l9 5 9-5M3 17l9 5 9-5"/>'] },
  /* Work Agent — cặp công việc + dấu hoàn tất, approved 04/08/2026. */
  WorkAgent: {
    type: 'stroke',
    fg: [
      '<path d="M7.2 7.5V5.8A1.8 1.8 0 0 1 9 4h6a1.8 1.8 0 0 1 1.8 1.8v1.7"/>',
      '<rect x="4.5" y="7.5" width="15" height="11.8" rx="2"/>',
      '<path d="m9 13 2 2 4.2-4.2"/>',
    ],
  },
  /* Lucide `layout-grid` */
  LayoutGrid: {
    type: 'stroke',
    fg: [
      '<rect width="7" height="7" x="3" y="3" rx="1"/>',
      '<rect width="7" height="7" x="14" y="3" rx="1"/>',
      '<rect width="7" height="7" x="14" y="14" rx="1"/>',
      '<rect width="7" height="7" x="3" y="14" rx="1"/>',
    ],
  },
  /* Lucide `list-todo` — checklist (address bar task / nav tasks). */
  ListTodo: {
    type: 'stroke',
    fg: [
      '<path d="M13 5h8"/>',
      '<path d="M13 12h8"/>',
      '<path d="M13 19h8"/>',
      '<path d="m3 17 2 2 4-4"/>',
      '<rect width="6" height="6" x="3" y="4" rx="1"/>',
    ],
  },
  /* Lucide `list-checks` — double-check lines + rules (task menu / address bar). */
  ListChecks: {
    type: 'stroke',
    fg: [
      '<path d="M10 6H21"/>',
      '<path d="M10 12H21"/>',
      '<path d="M10 18H21"/>',
      '<path d="m3 6 2 2 4-4"/>',
      '<path d="m3 12 2 2 4-4"/>',
      '<path d="m3 18 2 2 4-4"/>',
    ],
  },
  /* Lucide `clipboard-list` — address bar tasks (clipboard + lines). */
  ClipboardList: {
    type: 'stroke',
    fg: [
      '<rect width="8" height="4" x="8" y="2" rx="1"/>',
      '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
      '<path d="M12 11h4"/>',
      '<path d="M12 16h4"/>',
      '<path d="M8 11h.01"/>',
      '<path d="M8 16h.01"/>',
    ],
  },
  /* Lucide `funnel` (alias Filter) */
  Filter: {
    type: 'stroke',
    fg: [
      '<path d="M10 20a1 1 0 0 0 .553.895l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .517-1.341L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.742 1.67l7.225 7.989A2 2 0 0 1 10 14z"/>',
    ],
  },

  CheckCircle2: { type: 'duo', bg: ['<circle cx="12" cy="12" r="9"/>'], fg: ['<path d="M8 12l3 3 5-6"/>'] },
  CheckSquare: { type: 'duo', bg: ['<rect x="3" y="3" width="18" height="18" rx="3"/>'], fg: ['<path d="M8 12l3 3 5-6"/>'] },
  Circle: { type: 'duo', bg: ['<circle cx="12" cy="12" r="9"/>'] },
  XCircle: { type: 'duo', bg: ['<circle cx="12" cy="12" r="9"/>'], fg: ['<path d="M9 9l6 6M15 9l-6 6"/>'] },
  AlertCircle: { type: 'duo', bg: ['<circle cx="12" cy="12" r="9"/>'], fg: ['<path d="M12 8v5M12 16h.01"/>'] },
  AlertTriangle: { type: 'duo', bg: ['<path d="M12 3l10 17H2z"/>'], fg: ['<path d="M12 10v4M12 17h.01"/>'] },
  HelpCircle: { type: 'duo', bg: ['<circle cx="12" cy="12" r="9"/>'], fg: ['<path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 17h.01"/>'] },
  Info: { type: 'duo', bg: ['<circle cx="12" cy="12" r="9"/>'], fg: ['<path d="M12 11v5M12 8h.01"/>'] },

  Calendar: { type: 'duo', bg: ['<rect x="3" y="5" width="18" height="16" rx="1.5"/>'], fg: ['<path d="M3 10h18M8 3v4M16 3v4"/>'] },
  CalendarDays: { type: 'duo', bg: ['<rect x="3" y="5" width="18" height="16" rx="1.5"/>'], fg: ['<path d="M3 10h18M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>'] },
  /* Lucide `calendar-range` */
  CalendarRange: {
    type: 'stroke',
    fg: [
      '<rect width="18" height="18" x="3" y="4" rx="2"/>',
      '<path d="M16 2v4"/>',
      '<path d="M3 10h18"/>',
      '<path d="M8 2v4"/>',
      '<path d="M17 14h-6"/>',
      '<path d="M13 18H7"/>',
      '<path d="M7 14h.01"/>',
      '<path d="M17 18h.01"/>',
    ],
  },
  CalendarClock: { type: 'duo', bg: ['<rect x="3" y="5" width="18" height="16" rx="1.5"/>'], fg: ['<path d="M3 10h18M8 3v4M16 3v4M16 14v2l1.5 1"/>', '<circle cx="16" cy="15" r="3.5" fill="none"/>'] },
  CalendarCheck: { type: 'duo', bg: ['<rect x="3" y="5" width="18" height="16" rx="1.5"/>'], fg: ['<path d="M3 10h18M8 3v4M16 3v4M9 15l2 2 4-4"/>'] },
  Clock: { type: 'duo', bg: ['<circle cx="12" cy="12" r="9"/>'], fg: ['<path d="M12 7v5l3 2"/>'] },
  /* Lucide `timer` */
  Timer: {
    type: 'stroke',
    fg: ['<line x1="10" x2="14" y1="2" y2="2"/>', '<line x1="12" x2="15" y1="14" y2="11"/>', '<circle cx="12" cy="14" r="8"/>'],
  },

  Target: { type: 'duo', bg: ['<circle cx="11" cy="13" r="8.5"/>', '<circle cx="11" cy="13" r="5"/>'], fg: ['<circle cx="11" cy="13" r="1.5" fill="currentColor" stroke="none"/>', '<path d="M16 8l5 -5"/>', '<path d="M21 3l-3 0M21 3l0 3"/>', '<path d="M14 10l2 2"/>'] },
  Flame: { type: 'duo', bg: ['<path d="M12 3c2 4 6 5 6 10a6 6 0 1 1-12 0c0-3 2-4 2-7 2 1 3 3 4 5z"/>'] },
  Award: { type: 'duo', bg: ['<circle cx="12" cy="9" r="6"/>'], fg: ['<path d="M9 14l-2 7 5-3 5 3-2-7"/>'] },
  Dumbbell: { type: 'duo', bg: ['<rect x="2" y="9" width="3" height="6" rx="1"/>', '<rect x="19" y="9" width="3" height="6" rx="1"/>', '<rect x="6" y="7" width="3" height="10" rx="1"/>', '<rect x="15" y="7" width="3" height="10" rx="1"/>'], fg: ['<path d="M9 12h6"/>'] },
  Star: { type: 'duo', bg: ['<path d="M12 3l2.7 5.5 6 .9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1L3.3 9.4l6-.9z"/>'] },
  Heart: { type: 'duo', bg: ['<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>'] },
  /* Lucide `zap` */
  Zap: {
    type: 'stroke',
    fg: [
      '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
    ],
  },
  Activity: { type: 'stroke', fg: ['M3 12h4l3-8 4 16 3-8h4'] },
  TrendingUp: { type: 'stroke', fg: ['M3 17l6-6 4 4 8-8', 'M14 7h7v7'] },
  TrendingDown: { type: 'stroke', fg: ['M3 7l6 6 4-4 8 8', 'M14 17h7v-7'] },
  BarChart3: { type: 'duo', bg: ['<rect x="4" y="11" width="3" height="10" rx="1"/>', '<rect x="10.5" y="6" width="3" height="15" rx="1"/>', '<rect x="17" y="14" width="3" height="7" rx="1"/>'] },
  /* Lucide `sparkles` */
  Sparkles: {
    type: 'stroke',
    fg: [
      '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/>',
      '<path d="M20 2v4"/>',
      '<path d="M22 4h-4"/>',
      '<circle cx="4" cy="20" r="2"/>',
    ],
  },

  Send: { type: 'duo', bg: ['<path d="M3 11l18-7-7 18-2-8z"/>'] },
  Copy: { type: 'duo', bg: ['<rect x="8" y="8" width="13" height="13" rx="2"/>'], fg: ['<path d="M16 8V5a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h3"/>'] },
  /* Lucide `square-pen` — nét outline khớp Lock / Settings (không khối đặc như duo cũ). */
  Edit: {
    type: 'stroke',
    fg: [
      '<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>',
      '<path d="M18.375 2.625a1 1 0 0 1 3 3l-9.979 9.97a2 2 0 0 1-.592.59l-3.185 1.19a1 1 0 0 1-1.233-1.233l1.193-3.185a2 2 0 0 1 .59-.592z"/>',
    ],
  },
  /* Lucide `palette` — nét ngoài + chấm palette (nhỏ). */
  Palette: {
    type: 'stroke',
    fg: [
      '<path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/>',
      '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor" stroke="none"/>',
      '<circle cx="17.5" cy="10.5" r=".5" fill="currentColor" stroke="none"/>',
      '<circle cx="6.5" cy="12.5" r=".5" fill="currentColor" stroke="none"/>',
      '<circle cx="8.5" cy="7.5" r=".5" fill="currentColor" stroke="none"/>',
    ],
  },
  GripVertical: { type: 'duo', bg: ['<circle cx="9" cy="6" r="1.3"/>', '<circle cx="9" cy="12" r="1.3"/>', '<circle cx="9" cy="18" r="1.3"/>', '<circle cx="15" cy="6" r="1.3"/>', '<circle cx="15" cy="12" r="1.3"/>', '<circle cx="15" cy="18" r="1.3"/>'] },
  Loader2: { type: 'stroke', fg: ['M21 12a9 9 0 1 1-6.2-8.5'] },
  /* Tiện ích — mảnh ghép jigsaw (Lucide puzzle), đồng bộ nút Tiện ích trên toolbar. */
  Puzzle: {
    type: 'stroke',
    fg: [
      'M19.439 7.85c-.049.322.059.648.289.878l1.568 1.568c.47.47.706 1.087.706 1.704s-.235 1.233-.706 1.704l-1.611 1.611a.98.98 0 0 1-.837.276c-.47-.07-.802-.48-.968-.925a2.501 2.501 0 1 0-3.214 3.214c.446.166.855.497.925.968a.979.979 0 0 1-.276.837l-1.61 1.61a2.404 2.404 0 0 1-1.705.707 2.402 2.402 0 0 1-1.704-.706l-1.568-1.568a1.026 1.026 0 0 0-.877-.29c-.493.074-.84.504-1.02.968a2.5 2.5 0 1 1-3.237-3.237c.464-.18.894-.527.967-1.02a1.026 1.026 0 0 0-.289-.877l-1.568-1.568A2.402 2.402 0 0 1 1.998 12c0-.617.236-1.234.706-1.704L4.23 8.77c.24-.24.581-.353.917-.303.515.077.877.528 1.073 1.01a2.5 2.5 0 1 0 3.259-3.259c-.482-.196-.933-.558-1.01-1.073-.05-.336.062-.676.303-.917l1.525-1.525A2.402 2.402 0 0 1 12 1.998c.617 0 1.234.236 1.704.706l1.568 1.568c.23.23.556.338.877.29.493-.074.84-.504 1.02-.968a2.5 2.5 0 1 1 3.237 3.237c-.464.18-.894.527-.967 1.02Z',
    ],
  },
  /* Lucide `wand-sparkles` (outline, không khối đặc). */
  Wand2: {
    type: 'stroke',
    fg: [
      '<path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"/>',
      '<path d="m14 7 3 3"/>',
      '<path d="M5 6v4"/>',
      '<path d="M19 14v4"/>',
      '<path d="M10 2v2"/>',
      '<path d="M7 8H3"/>',
      '<path d="M21 16h-4"/>',
      '<path d="M11 3H9"/>',
    ],
  },
  /* Larger dots — r1.5 at 18px≈1px, often “disappears” (toolbar ⋮ looked empty). */
  MoreVertical: { type: 'duo', bg: ['<circle cx="12" cy="6" r="2.5"/>', '<circle cx="12" cy="12" r="2.5"/>', '<circle cx="12" cy="18" r="2.5"/>'] },
  MoreHorizontal: { type: 'duo', bg: ['<circle cx="6" cy="12" r="2.5"/>', '<circle cx="12" cy="12" r="2.5"/>', '<circle cx="18" cy="12" r="2.5"/>'] },
  /* Lucide `eye` / `eye-off` — duo làm “tròng” đặc + pupil nhỏ → nhìn như chấm ở nút sm. */
  Eye: {
    type: 'stroke',
    fg: ['<path d="M2 12s3.6 7 10 7 10-7 10-7-3.6-7-10-7-10 7-10 7Z"/>', '<circle cx="12" cy="12" r="3"/>'],
  },
  EyeOff: {
    type: 'stroke',
    fg: [
      '<path d="M3 3l18 18"/>',
      '<path d="M10.5 6.3A10 10 0 0 1 22 12a13 13 0 0 1-2.5 3M6 7C3.5 8.5 2 12 2 12s4 7 10 7c2 0 3.7-.6 5-1.5"/>',
      '<path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    ],
  },
  /* Lucide `user` */
  User: { type: 'stroke', fg: ['<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/>', '<circle cx="12" cy="7" r="4"/>'] },
  /* Lucide `users` */
  Users: { type: 'stroke', fg: ['<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>', '<circle cx="9" cy="7" r="4"/>', '<path d="M22 21v-2a4 4 0 0 0-3-3.87"/>', '<path d="M16 3.13a4 4 0 0 1 0 7.75"/>'] },
  UserPlus: { type: 'duo', bg: ['<circle cx="9" cy="7" r="4"/>', '<path d="M1 21c0-5 4-8 8-8s8 3 8 8z"/>'], fg: ['<path d="M5 5q2 -3 4 -1"/>', '<circle cx="20" cy="11" r="4.5" fill="none"/>', '<path d="M20 8.5v5M17.5 11h5"/>', '<path d="M16 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1z" opacity="0.55"/>'] },
  Shield: { type: 'duo', bg: ['<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>'] },
  ShieldAlert: { type: 'duo', bg: ['<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>'], fg: ['<path d="M12 8v5M12 16h.01"/>'] },
  /* Lucide `lock` */
  Lock: {
    type: 'stroke',
    fg: ['<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/>', '<path d="M7 11V7a5 5 0 0 1 10 0v4"/>'],
  },
  Unlock: { type: 'duo', bg: ['<rect x="4" y="11" width="16" height="10" rx="2"/>'], fg: ['<path d="M8 11V7a4 4 0 0 1 8 0"/>'] },
  /* Ghim Ngọc — đầu ghim là viên ngọc giác cắt. */
  Pin: { type: 'stroke', fg: ['M12 3l3.5 3.5L12 10 8.5 6.5Z', 'M12 10v10'] },
  PinOff: { type: 'stroke', fg: ['M12 3l3.5 3.5L12 10 8.5 6.5Z', 'M12 10v10', 'M3 3l18 18'] },
  /* Pushpin toolbar nằm ngang: SSOT cho ghim tiện ích và ghim thẻ. */
  PushpinToolbar: {
    type: 'stroke',
    fg: [
      '<path data-pin-body d="M8 3.5h8l-1.5 2v4l2 2V13h-9v-1.5l2-2v-4z" fill="none" transform="rotate(-90 12 12)"/>',
      '<path data-pin-needle d="M12 13v7.5" transform="rotate(-90 12 12)"/>',
    ],
  },
  PushpinToolbarFilled: {
    type: 'stroke',
    fg: [
      '<path data-pin-body d="M8 3.5h8l-1.5 2v4l2 2V13h-9v-1.5l2-2v-4z" fill="currentColor" transform="rotate(-90 12 12)"/>',
      '<path data-pin-needle d="M12 13v7.5" transform="rotate(-90 12 12)"/>',
    ],
  },
  /* Một thẻ giữ lại bên trái, dấu X chỉ đúng cụm thẻ ở bên phải. */
  TabsCloseRight: {
    type: 'stroke',
    fg: [
      '<rect x="3" y="5" width="8" height="14" rx="1.5"/>',
      '<path d="M14 7h7M14 17h7"/>',
      '<path d="m15.5 10.5 5 5M20.5 10.5l-5 5"/>',
    ],
  },
  Maximize2: { type: 'stroke', fg: ['M14 4h6v6', 'M10 20H4v-6', 'M20 4l-6 6', 'M4 20l6-6'] },
  Minimize2: { type: 'stroke', fg: ['M4 14h6v6', 'M20 10h-6V4', 'M14 10l6-6', 'M10 14l-6 6'] },
  /* Lucide `bell` */
  Bell: {
    type: 'stroke',
    fg: [
      '<path d="M10.268 21a2 2 0 0 0 3.464 0"/>',
      '<path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
    ],
  },
  Wallet: { type: 'duo', bg: ['<rect x="3" y="6" width="18" height="14" rx="2"/>'], fg: ['<path d="M3 10h18M16 14h2"/>'] },
  /* Lucide `brain` */
  Brain: {
    type: 'stroke',
    fg: [
      '<path d="M12 18V5"/>',
      '<path d="M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4"/>',
      '<path d="M17.598 6.5A3 3 0 1 0 12 5a3 3 0 1 0-5.598 1.5"/>',
      '<path d="M17.997 5.125a4 4 0 0 1 2.526 5.77"/>',
      '<path d="M18 18a4 4 0 0 0 2-7.464"/>',
      '<path d="M19.967 17.483A4 4 0 1 1 12 18a4 4 0 1 1-7.967-.517"/>',
      '<path d="M6 18a4 4 0 0 1-2-7.464"/>',
      '<path d="M6.003 5.125a4 4 0 0 0-2.526 5.77"/>',
    ],
  },
  MessageCircle: { type: 'duo', bg: ['<path d="M21 12a9 9 0 0 1-13 8L3 21l1-5A9 9 0 1 1 21 12z"/>'] },
  /* Lucide `cloud` */
  Cloud: {
    type: 'stroke',
    fg: ['<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>'],
  },
  MessageSquare: { type: 'duo', bg: ['<rect x="3" y="4" width="18" height="14" rx="2"/>'], fg: ['<path d="M7 18l-3 3v-3"/>'] },
  /* Lucide `bot` — Discord / bot (outline thay cho bubble đặc). */
  BotMessageSquare: {
    type: 'stroke',
    fg: [
      '<path d="M12 8V4H8"/>',
      '<rect width="16" height="12" x="4" y="8" rx="2"/>',
      '<path d="M2 14h2"/>',
      '<path d="M20 14h2"/>',
      '<path d="M15 13v2"/>',
      '<path d="M9 13v2"/>',
    ],
  },
  MessageSquareWarning: { type: 'duo', bg: ['<path d="M4 5h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H8l-4 4z"/>'], fg: ['<path d="M12 8v4M12 15h.01"/>'] },
  Smile: { type: 'duo', bg: ['<circle cx="12" cy="12" r="9"/>'], fg: ['<path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>'] },
  /* Lucide `image` — reliable stroke outlines (duo stroke-in-bg was flaky in sidebar). */
  Image: {
    type: 'stroke',
    fg: [
      '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/>',
      '<circle cx="9" cy="9" r="2"/>',
      '<path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
    ],
  },
  Paperclip: { type: 'stroke', fg: ['M21 11l-9 9a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8'] },
  /* Lucide `trash-2` — outline để cùng tông với Eye / Edit ở hàng mật khẩu. */
  Trash2: {
    type: 'stroke',
    fg: [
      '<path d="M3 6h18"/>',
      '<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>',
      '<path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
      '<path d="M10 11v6"/>',
      '<path d="M14 11v6"/>',
    ],
  },
  /* Lucide `gift` */
  Gift: {
    type: 'stroke',
    fg: [
      '<path d="M12 7v14"/>',
      '<path d="M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8"/>',
      '<path d="M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5"/>',
      '<rect x="3" y="7" width="18" height="4" rx="1"/>',
    ],
  },
  Mail: { type: 'duo', bg: ['<rect x="3" y="5" width="18" height="14" rx="2"/>'], fg: ['<path d="M3 7l9 7 9-7"/>'] },
  Inbox: { type: 'duo', bg: ['<path d="M4 4h16l2 10v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5z"/>'], fg: ['<path d="M4 14h5l2 3h2l2-3h5"/>'] },
  Reply: { type: 'stroke', fg: ['M9 17l-6-6 6-6', 'M3 11h12a6 6 0 0 1 0 12h-3'] },
  Youtube: { type: 'duo', bg: ['<rect x="2" y="6" width="20" height="12" rx="3"/>'], fg: ['<path d="M10 9l5 3-5 3z"/>'] },
  LogOut: { type: 'stroke', fg: ['M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5', 'M16 8l4 4-4 4', 'M20 12H9'] },
  /* Lucide `languages` / `wrench` — stroke-only so WebKit always paints (duo+stroke-in-bg could render blank). */
  Languages: {
    type: 'stroke',
    fg: [
      '<path d="m5 8 6 6"/>',
      '<path d="m4 14 6-6 2-3"/>',
      '<path d="M2 5h12"/>',
      '<path d="M7 2h1"/>',
      '<path d="m22 22-5-10-5 10"/>',
      '<path d="M14 18h6"/>',
    ],
  },
  Wrench: {
    type: 'stroke',
    fg: [
      '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z"/>',
    ],
  },
  /* Lucide `settings` — outer scalloped gear + hub (reads as bánh răng, not “sun” rays). */
  Settings: {
    type: 'stroke',
    fg: [
      '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/>',
      '<circle cx="12" cy="12" r="3"/>',
    ],
  },
  Code: { type: 'stroke', fg: ['M8 8l-4 4 4 4', 'M16 8l4 4-4 4', 'M14 4l-4 16'] },
  Sun: { type: 'duo', bg: ['<circle cx="12" cy="12" r="4"/>'], fg: ['<path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4l1.4-1.4M17 7l1.4-1.4"/>'] },
  Moon: { type: 'duo', bg: ['<path d="M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10z"/>'] },
  Bold: { type: 'stroke', fg: ['M6 4h7a4 4 0 0 1 0 8H6z', 'M6 12h8a4 4 0 0 1 0 8H6z'] },
  Italic: { type: 'stroke', fg: ['M19 4h-9', 'M14 20H5', 'M15 4l-6 16'] },

  /* Added for browser surface (not in design bundle) — same duotone style. */
  /* Stroke-only: duo `bg` suppresses strokes (Icon duo group uses strokeOpacity 0). */
  Gauge: {
    type: 'stroke',
    fg: [
      '<path d="M3 14a9 9 0 1 1 18 0"/>',
      '<path d="M12 14l5-4"/>',
      '<circle cx="12" cy="14" r="1.5" fill="currentColor" stroke="none"/>',
    ],
  },
  Compass: { type: 'duo', bg: ['<circle cx="12" cy="12" r="9"/>'], fg: ['<path d="M16 8l-2 6-6 2 2-6z"/>'] },
  Monitor: { type: 'duo', bg: ['<rect x="3" y="4" width="18" height="12" rx="2"/>'], fg: ['<path d="M8 20h8M12 16v4"/>'] },
  Smartphone: { type: 'stroke', fg: ['<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/>', '<path d="M12 18h.01"/>'] },
  /* Lucide `cpu` — chỉ viền (không fill ô giữa). */
  Cpu: {
    type: 'stroke',
    fg: [
      '<path d="M12 20v2"/>',
      '<path d="M12 2v2"/>',
      '<path d="M17 20v2"/>',
      '<path d="M17 2v2"/>',
      '<path d="M2 12h2"/>',
      '<path d="M2 17h2"/>',
      '<path d="M2 7h2"/>',
      '<path d="M20 12h2"/>',
      '<path d="M20 17h2"/>',
      '<path d="M20 7h2"/>',
      '<rect width="16" height="16" x="4" y="4" rx="2"/>',
      '<rect width="8" height="8" x="8" y="8" rx="1"/>',
    ],
  },

  /* ────────────────────────────────────────────────────────────────────
   * Tinh thần Creator — 8 icon custom (không lấy từ Lucide).
   * Cùng quy chuẩn stroke 1.5 / 24-grid với mọi icon khác.
   * Spec: docs/icon-style-guide.md §4
   * ──────────────────────────────────────────────────────────────────── */

  /* Crescent — vầng trăng khuyết, logo motif rút gọn. Solid theo brand. */
  Crescent: {
    type: 'stroke',
    fg: [
      '<path d="M20 12a8 8 0 1 1-8-8 6 6 0 0 0 0 12 6 6 0 0 0 8-4z" fill="currentColor"/>',
    ],
  },

  /* Bamboo — đốt tre, dùng cho Library / nhật ký truyền thuyết. */
  Bamboo: {
    type: 'stroke',
    fg: [
      '<rect x="9" y="3" width="6" height="18" rx="1.5"/>',
      '<path d="M9 9h6"/>',
      '<path d="M9 15h6"/>',
      '<path d="M7 6q-2 0 -2 2"/>',
      '<path d="M17 16q2 0 2 2"/>',
    ],
  },

  /* Lantern — đèn lồng giấy, thay Bell cho notification mềm mại. */
  Lantern: {
    type: 'stroke',
    fg: [
      '<path d="M12 4v2"/>',
      '<path d="M7 7h10"/>',
      '<path d="M7 7q-1 5 0 10h10q1 -5 0 -10"/>',
      '<path d="M7 17h10"/>',
      '<path d="M10 17v2"/>',
      '<path d="M14 17v2"/>',
      '<path d="M12 19v2"/>',
    ],
  },

  /* Brush — bút lông, thay Wand2 cho AI edit có hồn. */
  Brush: {
    type: 'stroke',
    fg: [
      '<path d="M14 4l6 6-9 9q-1 1 -3 1l-4 0 0 -4q0 -2 1 -3z"/>',
      '<path d="M13 5l6 6"/>',
      '<path d="M5 16q1 -1 3 1t1 3"/>',
    ],
  },

  /* FoldedLetter — thư xếp, thay BookHeart cho nhật ký riêng tư. */
  FoldedLetter: {
    type: 'stroke',
    fg: [
      '<path d="M4 7l8 6 8-6"/>',
      '<rect x="4" y="6" width="16" height="13" rx="1.5"/>',
      '<path d="M9 14l-5 5"/>',
      '<path d="M15 14l5 5"/>',
    ],
  },

  /* TeaCup — tách trà bốc khói, idle / break state. */
  TeaCup: {
    type: 'stroke',
    fg: [
      '<path d="M4 11h12v4a4 4 0 0 1 -4 4h-4a4 4 0 0 1 -4 -4z"/>',
      '<path d="M16 12h2a2 2 0 0 1 0 4h-2"/>',
      '<path d="M8 4q-1 2 0 4"/>',
      '<path d="M12 4q-1 2 0 4"/>',
    ],
  },

  /* PaperCrane — hạc giấy, thay Send cho gửi tin nhắn. */
  PaperCrane: {
    type: 'stroke',
    fg: [
      '<path d="M3 11l18-7-7 18-3-7z"/>',
      '<path d="M11 15l3-4"/>',
      '<path d="M14 4l-3 11"/>',
    ],
  },

  /* StoneSeal — triện đá, xác nhận trang trọng (quyết định nặng). */
  StoneSeal: {
    type: 'stroke',
    fg: [
      '<rect x="5" y="5" width="14" height="14" rx="2"/>',
      '<path d="M9 9h6v6h-6z"/>',
      '<path d="M9 12h6"/>',
      '<path d="M12 9v6"/>',
    ],
  },

  ...STUDIO_ICONS,
} satisfies Record<string, IconDef>;

export type IconName = keyof typeof _ICONS;
export const ICONS: Record<IconName, IconDef> = _ICONS;
