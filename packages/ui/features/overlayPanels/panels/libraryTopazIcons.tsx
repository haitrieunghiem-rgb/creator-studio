/* ============================================================
   Library Topaz — Icon helper
   Map tên kebab (như prototype Claude Design dùng) → component lucide-react.
   Named import để tree-shake; tên 1:1 với prototype <Icon name="..." />.
   ============================================================ */
import type { ComponentType, CSSProperties } from 'react';
import {
  ArrowUpDown, ArrowUpRight, AudioLines, BookOpen, Check, ChevronDown,
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronUp, Clock, Contrast,
  Copy, Crop, Download, Eraser, FileText, FileVideo as FileVideo2, FlipHorizontal2,
  FlipVertical2, Folder, FolderOpen, FolderSymlink, GalleryHorizontalEnd,
  HardDrive, Highlighter, Home, Image, ImagePlus, Layers, LayoutGrid, Maximize, Maximize2, Minus,
  Moon, MousePointerClick, PanelRightOpen, Pause, PenLine, Play, Plus, Redo2, RefreshCw,
  RotateCcw, RotateCw, Rows3, Save, Scissors, Search, SearchX,
  SlidersHorizontal, Square, Stamp, Star, Sun, Trash2, Type, Undo2,
  Video, Volume2, X,
} from '@ui/icons/lucide';

/** Icon component qua registry-wrapper (stroke 1.5, currentColor). */
type IconCmp = ComponentType<{ size?: number; color?: string; strokeWidth?: number; style?: CSSProperties; className?: string }>;

const ICONS = {
  'arrow-up-down': ArrowUpDown,
  'arrow-up-right': ArrowUpRight,
  'audio-lines': AudioLines,
  'book-open': BookOpen,
  check: Check,
  'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'chevron-up': ChevronUp,
  'chevrons-left': ChevronsLeft,
  'chevrons-right': ChevronsRight,
  clock: Clock,
  contrast: Contrast,
  copy: Copy,
  crop: Crop,
  download: Download,
  eraser: Eraser,
  'file-text': FileText,
  'file-video-2': FileVideo2,
  'flip-horizontal-2': FlipHorizontal2,
  'flip-vertical-2': FlipVertical2,
  folder: Folder,
  'folder-open': FolderOpen,
  'folder-symlink': FolderSymlink,
  'gallery-horizontal-end': GalleryHorizontalEnd,
  'hard-drive': HardDrive,
  highlighter: Highlighter,
  home: Home,
  image: Image,
  'image-plus': ImagePlus,
  layers: Layers,
  'layout-grid': LayoutGrid,
  maximize: Maximize,
  'maximize-2': Maximize2,
  minus: Minus,
  moon: Moon,
  'mouse-pointer-click': MousePointerClick,
  'panel-right-open': PanelRightOpen,
  pause: Pause,
  'pen-line': PenLine,
  play: Play,
  plus: Plus,
  'redo-2': Redo2,
  'refresh-cw': RefreshCw,
  'rotate-ccw': RotateCcw,
  'rotate-cw': RotateCw,
  'rows-3': Rows3,
  save: Save,
  scissors: Scissors,
  search: Search,
  'search-x': SearchX,
  'sliders-horizontal': SlidersHorizontal,
  square: Square,
  stamp: Stamp,
  star: Star,
  sun: Sun,
  'trash-2': Trash2,
  type: Type,
  'undo-2': Undo2,
  video: Video,
  'volume-2': Volume2,
  x: X,
} satisfies Record<string, IconCmp>;

export type LibIconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 18,
  color,
  strokeWidth,
  style,
  className,
}: {
  name: LibIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  style?: CSSProperties;
  className?: string;
}) {
  const Cmp = ICONS[name];
  if (!Cmp) return null;
  return <Cmp size={size} color={color} strokeWidth={strokeWidth} style={style} className={className} />;
}
