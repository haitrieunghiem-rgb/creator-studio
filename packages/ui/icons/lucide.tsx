/**
 * Lucide-compat layer.
 *
 * Cho phép code cũ vẫn import quen thuộc như `import { Edit, Trash2 } from '@creator-studio/ui/icons/lucide'`,
 * nhưng dưới capo render qua `<Icon name="..." />` registry (stroke 1.5, semantic enforced).
 *
 * Quy tắc:
 * - Mọi tên ở đây PHẢI map sang 1 `IconName` của registry — không có cách import icon
 *   ngoài registry. Nếu lucide có tên khác glyph nhưng cùng semantic, alias sang canonical.
 * - Props nhận `size`, `className`, `style`, `strokeWidth` (cho phép a11y zoom).
 *   Mọi prop khác (`color`, `fill`, `stroke`, `data-*`) bị bỏ — Icon.tsx sở hữu.
 *
 * Lý do: replace `from '@ui/icons/lucide'` → `from '@creator-studio/ui/icons/lucide'` thành 1 line change
 * /file, nhưng visual output đảm bảo đúng style toàn app. R6 mục tiêu phủ sóng 100%.
 */
import React from 'react';

import { Icon } from './Icon';
import type { IconName } from './registry';

type LucideProps = {
  size?: number | string;
  className?: string;
  style?: React.CSSProperties;
  strokeWidth?: number;
  /* Các prop dưới đây lucide-react chấp nhận — registry không dùng nhưng phải nhận để không gây typecheck error.
     Override ở call-site bị ngó lơ vì `Icon.tsx` là source-of-truth visual. */
  color?: string;
  fill?: string;
  stroke?: string;
  'aria-label'?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
  title?: string;
  onClick?: React.MouseEventHandler<HTMLSpanElement>;
  onPointerDown?: React.PointerEventHandler<HTMLSpanElement>;
  children?: React.ReactNode;
};

function makeIcon(name: IconName): React.FC<LucideProps> {
  const Component: React.FC<LucideProps> = ({ size, className, style, strokeWidth, 'aria-label': ariaLabel, 'aria-hidden': ariaHidden, title, onClick, onPointerDown, children }) => {
    // Icon.tsx tự snap size về scale {12,14,16,18,20,24} — wrapper chỉ pass-through.
    const numericSize = typeof size === 'string' ? parseFloat(size) : size;
    const icon = <Icon name={name} size={numericSize} stroke={strokeWidth} className={className} style={style} />;
    // Nếu caller truyền aria/title/onClick/children → wrap qua span để forward.
    // Đa số call-site không truyền → render thẳng để giữ DOM mỏng.
    if (onClick || onPointerDown || ariaLabel || ariaHidden !== undefined || title || children) {
      return (
        <span
          role="img"
          aria-label={ariaLabel}
          aria-hidden={ariaHidden}
          title={title}
          onClick={onClick}
          onPointerDown={onPointerDown}
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', lineHeight: 0 }}
        >
          {icon}
          {children}
        </span>
      );
    }
    return icon;
  };
  Component.displayName = `LucideAlias(${name})`;
  return Component;
}

/* ===== Canonical 1:1 mapping (tên lucide trùng tên registry) ===== */
export const Menu = makeIcon('Menu');
export const AlignJustify = makeIcon('AlignJustify');
export const X = makeIcon('X');
export const Plus = makeIcon('Plus');
export const Minus = makeIcon('Minus');
export const Check = makeIcon('Check');
export const Search = makeIcon('Search');
export const Home = makeIcon('Home');
export const Globe = makeIcon('Globe');
export const Link = makeIcon('Link');
export const ExternalLink = makeIcon('ExternalLink');
export const ArrowLeft = makeIcon('ArrowLeft');
export const ArrowRight = makeIcon('ArrowRight');
export const ArrowUp = makeIcon('ArrowUp');
export const ArrowDown = makeIcon('ArrowDown');
export const ArrowUpDown = makeIcon('ArrowUpDown');
export const ArrowLeftRight = makeIcon('ArrowLeftRight');
export const ChevronLeft = makeIcon('ChevronLeft');
export const ChevronRight = makeIcon('ChevronRight');
export const ChevronUp = makeIcon('ChevronUp');
export const ChevronDown = makeIcon('ChevronDown');
export const ChevronsUpDown = makeIcon('ChevronsUpDown');
export const ChevronsDownUp = makeIcon('ChevronsDownUp');
export const RotateCw = makeIcon('RotateCw');
export const RotateCcw = makeIcon('RotateCcw');
export const RefreshCw = makeIcon('RefreshCw');
export const Undo2 = makeIcon('Undo2');

export const Play = makeIcon('Play');
export const Pause = makeIcon('Pause');
export const PlayCircle = makeIcon('PlayCircle');
export const Square = makeIcon('Square');
export const SkipBack = makeIcon('SkipBack');
export const SkipForward = makeIcon('SkipForward');
export const Volume2 = makeIcon('Volume2');
export const VolumeX = makeIcon('VolumeX');
export const Mic = makeIcon('Mic');
export const Music = makeIcon('Music');
export const ListMusic = makeIcon('ListMusic');
export const Disc = makeIcon('Disc');
export const Camera = makeIcon('Camera');
export const Youtube = makeIcon('Youtube');

export const File = makeIcon('File');
export const FileText = makeIcon('FileText');
export const FileCode = makeIcon('FileCode');
export const FileVideo = makeIcon('FileVideo');
export const Folder = makeIcon('Folder');
export const FolderOpen = makeIcon('FolderOpen');
export const FolderDown = makeIcon('FolderDown');
export const FolderPlus = makeIcon('FolderPlus');
export const FolderSearch = makeIcon('FolderSearch');
export const Save = makeIcon('Save');
export const Download = makeIcon('Download');
export const Upload = makeIcon('Upload');
export const HardDrive = makeIcon('HardDrive');
export const Archive = makeIcon('Archive');
export const Database = makeIcon('Database');
export const Library = makeIcon('Library');
export const Inbox = makeIcon('Inbox');
export const Mail = makeIcon('Mail');

export const BookOpen = makeIcon('BookOpen');
export const BookMarked = makeIcon('BookMarked');
export const BookHeart = makeIcon('BookHeart');
export const Bookmark = makeIcon('Bookmark');
export const BookA = makeIcon('BookA');
export const Layers = makeIcon('Layers');

export const LayoutGrid = makeIcon('LayoutGrid');
export const ListTodo = makeIcon('ListTodo');
export const ListChecks = makeIcon('ListChecks');
export const ClipboardList = makeIcon('ClipboardList');
export const Clipboard = makeIcon('Clipboard');
export const Filter = makeIcon('Filter');

export const CheckCircle2 = makeIcon('CheckCircle2');
export const CheckSquare = makeIcon('CheckSquare');
export const Circle = makeIcon('Circle');
export const XCircle = makeIcon('XCircle');
export const AlertCircle = makeIcon('AlertCircle');
export const AlertTriangle = makeIcon('AlertTriangle');
export const HelpCircle = makeIcon('HelpCircle');
export const Info = makeIcon('Info');

export const Calendar = makeIcon('Calendar');
export const CalendarDays = makeIcon('CalendarDays');
export const CalendarRange = makeIcon('CalendarRange');
export const CalendarClock = makeIcon('CalendarClock');
export const CalendarCheck = makeIcon('CalendarCheck');
export const Clock = makeIcon('Clock');
export const Timer = makeIcon('Timer');

export const Target = makeIcon('Target');
export const Flame = makeIcon('Flame');
export const Award = makeIcon('Award');
export const Dumbbell = makeIcon('Dumbbell');
export const Star = makeIcon('Star');
export const Heart = makeIcon('Heart');
export const Zap = makeIcon('Zap');
export const Activity = makeIcon('Activity');
export const TrendingUp = makeIcon('TrendingUp');
export const TrendingDown = makeIcon('TrendingDown');
export const BarChart3 = makeIcon('BarChart3');
export const Sparkles = makeIcon('Sparkles');

export const Send = makeIcon('Send');
export const Copy = makeIcon('Copy');
export const Edit = makeIcon('Edit');
export const Palette = makeIcon('Palette');
export const GripVertical = makeIcon('GripVertical');
export const Loader2 = makeIcon('Loader2');
export const Puzzle = makeIcon('Puzzle');
export const Wand2 = makeIcon('Wand2');
export const MoreVertical = makeIcon('MoreVertical');
export const MoreHorizontal = makeIcon('MoreHorizontal');
export const Eye = makeIcon('Eye');
export const EyeOff = makeIcon('EyeOff');
export const Paperclip = makeIcon('Paperclip');
export const Trash2 = makeIcon('Trash2');
export const Gift = makeIcon('Gift');
export const LogOut = makeIcon('LogOut');
export const LogIn = makeIcon('LogIn');
export const Reply = makeIcon('Reply');

export const User = makeIcon('User');
export const Users = makeIcon('Users');
export const UserPlus = makeIcon('UserPlus');
export const Shield = makeIcon('Shield');
export const ShieldAlert = makeIcon('ShieldAlert');
export const ShieldCheck = makeIcon('ShieldCheck');
export const Lock = makeIcon('Lock');
export const Unlock = makeIcon('Unlock');
export const Pin = makeIcon('Pin');
export const PinOff = makeIcon('PinOff');
export const Maximize2 = makeIcon('Maximize2');
export const Minimize2 = makeIcon('Minimize2');
export const Bell = makeIcon('Bell');
export const Wallet = makeIcon('Wallet');
export const Brain = makeIcon('Brain');
export const BrainCircuit = makeIcon('BrainCircuit');
export const Key = makeIcon('Key');
export const PowerOff = makeIcon('PowerOff');
export const History = makeIcon('History');
export const Coins = makeIcon('Coins');
export const Package = makeIcon('Package');

export const MessageCircle = makeIcon('MessageCircle');
export const MessageSquare = makeIcon('MessageSquare');
export const BotMessageSquare = makeIcon('BotMessageSquare');
export const Bot = makeIcon('Bot');
export const BotOff = makeIcon('BotOff');
export const MessageSquareWarning = makeIcon('MessageSquareWarning');
export const Smile = makeIcon('Smile');
export const Image = makeIcon('Image');
export const Cloud = makeIcon('Cloud');

export const Languages = makeIcon('Languages');
export const Wrench = makeIcon('Wrench');
export const Settings = makeIcon('Settings');
export const Code = makeIcon('Code');
export const Terminal = makeIcon('Terminal');
export const Sun = makeIcon('Sun');
export const Moon = makeIcon('Moon');
export const Sunrise = makeIcon('Sunrise');
export const Sunset = makeIcon('Sunset');
export const Bold = makeIcon('Bold');
export const Italic = makeIcon('Italic');
export const Gauge = makeIcon('Gauge');
export const Compass = makeIcon('Compass');
export const Monitor = makeIcon('Monitor');
export const Smartphone = makeIcon('Smartphone');
export const Cpu = makeIcon('Cpu');
export const Tag = makeIcon('Tag');
export const Repeat = makeIcon('Repeat');
export const TestTube = makeIcon('TestTube');
export const Lightbulb = makeIcon('Lightbulb');
export const Plug = makeIcon('Plug');
export const Bug = makeIcon('Bug');
export const MapPin = makeIcon('MapPin');
export const MousePointer = makeIcon('MousePointer');

export const PictureInPicture2 = makeIcon('PictureInPicture2');
export const PanelRightOpen = makeIcon('PanelRightOpen');

/* ===== v6 Library editor (image-edit) ===== */
export const ArrowUpRight = makeIcon('ArrowUpRight');
export const AudioLines = makeIcon('AudioLines');
export const ChevronsLeft = makeIcon('ChevronsLeft');
export const ChevronsRight = makeIcon('ChevronsRight');
export const Contrast = makeIcon('Contrast');
export const Eraser = makeIcon('Eraser');
export const FlipHorizontal2 = makeIcon('FlipHorizontal2');
export const FlipVertical2 = makeIcon('FlipVertical2');
export const FolderSymlink = makeIcon('FolderSymlink');
export const GalleryHorizontalEnd = makeIcon('GalleryHorizontalEnd');
export const Highlighter = makeIcon('Highlighter');
export const ImagePlus = makeIcon('ImagePlus');
export const Maximize = makeIcon('Maximize');
export const MousePointerClick = makeIcon('MousePointerClick');
export const PenLine = makeIcon('PenLine');
export const Redo2 = makeIcon('Redo2');
export const Rows3 = makeIcon('Rows3');
export const SearchX = makeIcon('SearchX');
export const SlidersHorizontal = makeIcon('SlidersHorizontal');
export const Stamp = makeIcon('Stamp');

/* ===== Studio editing ===== */
export const Scissors = makeIcon('Scissors');
export const Split = makeIcon('Split');
export const Sliders = makeIcon('Sliders');
export const Video = makeIcon('Video');
export const AudioWaveform = makeIcon('AudioWaveform');
export const Sticker = makeIcon('Sticker');
export const Metronome = makeIcon('Metronome');
export const Crop = makeIcon('Crop');
export const Magnet = makeIcon('Magnet');
export const Film = makeIcon('Film');
export const Clapperboard = makeIcon('Clapperboard');
export const Type = makeIcon('Type');
export const Group = makeIcon('Group');
export const StickyNote = makeIcon('StickyNote');

/* ===== Creator brand ===== */
export const Crescent = makeIcon('Crescent');
export const Bamboo = makeIcon('Bamboo');
export const Lantern = makeIcon('Lantern');
export const Brush = makeIcon('Brush');
export const FoldedLetter = makeIcon('FoldedLetter');
export const TeaCup = makeIcon('TeaCup');
export const PaperCrane = makeIcon('PaperCrane');
export const StoneSeal = makeIcon('StoneSeal');

/* ===== Deprecated aliases (Phase 2 đã ban — re-export về canonical để không crash code chưa migrate) ===== */
/** @deprecated Dùng `Edit` thay vì `Edit2`/`Pencil` */
export const Edit2 = Edit;
/** @deprecated Dùng `Edit` */
export const Pencil = Edit;
/** @deprecated Dùng `RefreshCw` */
export const RefreshCcw = RefreshCw;
/** @deprecated Dùng `Settings` */
export const Settings2 = Settings;
/** @deprecated Dùng `Music` */
export const Music2 = Music;
/** @deprecated Dùng `FolderOpen` hoặc `FolderPlus` */
export const FolderInput = FolderPlus;
/** Alias semantic — lucide gọi `FileCode2`, registry chỉ có 1 FileCode */
export const FileCode2 = FileCode;
/** Alias — lucide có cả `ListCheck` (singular) và `ListChecks` (plural). Registry chỉ giữ plural. */
export const ListCheck = ListChecks;
/** Alias — Radix-style suffix `Icon`. */
export const ArrowRightIcon = ArrowRight;
