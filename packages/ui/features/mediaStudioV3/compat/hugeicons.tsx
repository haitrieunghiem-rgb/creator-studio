/**
 * Hugeicons compat layer — render qua Creator Icon registry (stroke 1.5).
 *
 * Pattern giống `@ui/icons/lucide`: code mediaStudioV3 vẫn import quen thuộc
 *   `import { HugeiconsIcon } from "@v3/compat/hugeicons"`
 *   `import { Loading03Icon } from "@hugeicons/core-free-icons"`
 *   <HugeiconsIcon icon={Loading03Icon} className="size-4 kg-loading" />
 *
 * nhưng dưới capo gọi `<Icon name="Loader2" />` — semantic enforce theo registry,
 * stroke width 1.5 cứng, KHÔNG phụ thuộc Hugeicons React component visual.
 *
 * Tuân memory `feedback_icon_system_unified` (1 icon library). `@hugeicons/core-free-icons`
 * giữ lại chỉ vì là object-identity source — wrapper dùng identity để map sang `IconName`.
 */
import * as React from 'react';
import {
  AlertCircleIcon,
  Alert02Icon,
  AlignLeftIcon,
  AlignRightIcon,
  ArrowDownIcon,
  ArrowExpandIcon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowRightDoubleIcon,
  ArrowTurnBackwardIcon,
  ArrowUpIcon,
  Bookmark02Icon,
  Cancel01Icon,
  Chart03Icon,
  CircleIcon,
  ClosedCaptionIcon,
  CloudUploadIcon,
  ColorPickerIcon,
  CommandIcon,
  Copy01Icon,
  DashboardSpeed02Icon,
  Delete02Icon,
  DiamondIcon,
  FavouriteIcon,
  FeatherIcon,
  FilterMailIcon,
  Folder03Icon,
  FullScreenIcon,
  GridTableIcon,
  GridViewIcon,
  HappyIcon,
  Happy01Icon,
  HeadphonesIcon,
  Layers01Icon,
  LeftToRightListDashIcon,
  Link02Icon,
  Loading03Icon,
  Logout05Icon,
  MagicWand05Icon,
  MagnetIcon,
  MinusSignIcon,
  MusicNote03Icon,
  PanelRightDashedIcon,
  PauseIcon,
  PenToolAddIcon,
  PlayIcon,
  PlusSignIcon,
  RainDropIcon,
  Rotate01Icon,
  RotateClockwiseIcon,
  RulerIcon,
  ScissorIcon,
  SearchAddIcon,
  SearchMinusIcon,
  Settings01Icon,
  Settings05Icon,
  SlidersHorizontalIcon,
  SnowIcon,
  SquareIcon,
  StarsIcon,
  Sun03Icon,
  TaskAdd02Icon,
  TextFontIcon,
  TextIcon,
  Tick02Icon,
  TransitionTopIcon,
  Unlink02Icon,
  UploadIcon,
  ViewIcon,
  ViewOffSlashIcon,
  VolumeHighIcon,
  VolumeOffIcon,
  VolumeMute02Icon,
  FitToScreenIcon,
  KeyframeIcon,
  Search01Icon,
  Exchange01Icon,
  LayoutThreeColumnIcon,
  LayoutThreeRowIcon,
} from '@hugeicons/core-free-icons';
import type { IconSvgElement } from '@hugeicons/react';

import { Icon } from '@ui/icons/Icon';
import type { IconName } from '@ui/icons/registry';

/** Dedupe: mỗi icon thiếu mapping chỉ warn 1 lần — tránh spam khi render dày. */
const warnedMissingIcons = new Set<IconSvgElement>();

const ICON_MAP: ReadonlyMap<IconSvgElement, IconName> = new Map<IconSvgElement, IconName>([
  /* Navigation / arrow */
  [ArrowLeft01Icon, 'ArrowLeft'],
  [ArrowRight01Icon, 'ArrowRight'],
  [ArrowDownIcon, 'ChevronDown'],
  [ArrowUpIcon, 'ChevronUp'],
  [ArrowRightDoubleIcon, 'ChevronRight'],
  [ArrowTurnBackwardIcon, 'Undo2'],
  [ArrowExpandIcon, 'Maximize2'],
  [AlignLeftIcon, 'ArrowLeft'],
  [AlignRightIcon, 'ArrowRight'],
  [Cancel01Icon, 'X'],

  /* Status / alert */
  [AlertCircleIcon, 'AlertCircle'],
  [Alert02Icon, 'AlertTriangle'],
  [Tick02Icon, 'Check'],
  [CircleIcon, 'Circle'],

  /* Media controls */
  [PlayIcon, 'Play'],
  [PauseIcon, 'Pause'],
  [VolumeHighIcon, 'Volume2'],
  [VolumeOffIcon, 'Volume2'],
  [VolumeMute02Icon, 'Volume2'],
  [FullScreenIcon, 'Maximize2'],
  [FitToScreenIcon, 'Maximize2'],

  /* Edit / action */
  [PlusSignIcon, 'Plus'],
  [MinusSignIcon, 'Minus'],
  [Copy01Icon, 'Copy'],
  [Delete02Icon, 'Trash2'],
  [ScissorIcon, 'Scissors'],
  [MagnetIcon, 'Magnet'],
  [PenToolAddIcon, 'Edit'],
  [TaskAdd02Icon, 'CheckCircle2'],
  [Link02Icon, 'Link'],
  [Unlink02Icon, 'Link'],
  [SearchAddIcon, 'Search'],
  [SearchMinusIcon, 'Search'],
  [Search01Icon, 'Search'],
  [Exchange01Icon, 'ArrowLeftRight'],
  [UploadIcon, 'Upload'],
  [CloudUploadIcon, 'Upload'],

  /* View toggle */
  [ViewIcon, 'Eye'],
  [ViewOffSlashIcon, 'EyeOff'],

  /* Loader */
  [Loading03Icon, 'Loader2'],

  /* Folder / file */
  [Folder03Icon, 'Folder'],
  [HeadphonesIcon, 'Music'],
  [MusicNote03Icon, 'Music'],

  /* Text / sticker */
  [TextIcon, 'Type'],
  [TextFontIcon, 'Type'],
  [ClosedCaptionIcon, 'Type'],
  [HappyIcon, 'Smile'],
  [Happy01Icon, 'Smile'],

  /* Layout */
  [GridViewIcon, 'LayoutGrid'],
  [GridTableIcon, 'LayoutGrid'],
  [LayoutThreeRowIcon, 'LayoutGrid'],
  [LayoutThreeColumnIcon, 'LayoutGrid'],
  [LeftToRightListDashIcon, 'ListTodo'],
  [PanelRightDashedIcon, 'PanelRightOpen'],
  [Layers01Icon, 'Layers'],

  /* Brand / decoration / timeline */
  [FavouriteIcon, 'Heart'],
  [StarsIcon, 'Sparkles'],
  [MagicWand05Icon, 'Wand2'],
  [RainDropIcon, 'Heart'],
  [FeatherIcon, 'Sparkles'],
  [SnowIcon, 'Sparkles'],
  [DiamondIcon, 'Star'],
  [SquareIcon, 'Square'],
  [KeyframeIcon, 'Star'],

  /* Tools */
  [Settings01Icon, 'Settings'],
  [Settings05Icon, 'Settings'],
  [CommandIcon, 'Settings'],
  [Logout05Icon, 'LogOut'],
  [Sun03Icon, 'Sun'],
  [FilterMailIcon, 'Filter'],
  [ColorPickerIcon, 'Palette'],
  [DashboardSpeed02Icon, 'Gauge'],
  [SlidersHorizontalIcon, 'Sliders'],
  [TransitionTopIcon, 'Sliders'],
  [Chart03Icon, 'BarChart3'],
  [RulerIcon, 'Gauge'],
  [Bookmark02Icon, 'Bookmark'],
  [Rotate01Icon, 'RotateCw'],
  [RotateClockwiseIcon, 'RotateCw'],
]);

export type { IconSvgElement };

export type HugeiconsIconProps = {
  icon: IconSvgElement;
  size?: number | string;
  className?: string;
  style?: React.CSSProperties;
  strokeWidth?: number;
  color?: string;
  /** Bị bỏ qua — Icon.tsx sở hữu visual */
  altIcon?: IconSvgElement;
  role?: string;
  'aria-label'?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
  title?: string;
  onClick?: React.MouseEventHandler<HTMLSpanElement>;
  onPointerDown?: React.PointerEventHandler<HTMLSpanElement>;
};

export function HugeiconsIcon({ icon, size, className, style, role, 'aria-label': ariaLabel, 'aria-hidden': ariaHidden, title, onClick, onPointerDown }: HugeiconsIconProps) {
  const name = ICON_MAP.get(icon);
  const numericSize = typeof size === 'string' ? Number.parseFloat(size) : size;
  const inner = name
    ? <Icon name={name} size={numericSize} className={className} style={style} />
    : <Icon name="HelpCircle" size={numericSize} className={className} style={style} />;
  if (!name && typeof console !== 'undefined' && !warnedMissingIcons.has(icon)) {
    warnedMissingIcons.add(icon);
    // eslint-disable-next-line no-console
    console.warn('[hugeicons-compat] missing mapping — fallback HelpCircle', icon);
  }
  if (role || ariaLabel || ariaHidden !== undefined || title || onClick || onPointerDown) {
    return (
      <span
        role={role ?? 'img'}
        aria-label={ariaLabel}
        aria-hidden={ariaHidden}
        title={title}
        onClick={onClick}
        onPointerDown={onPointerDown}
        style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', lineHeight: 0 }}
      >
        {inner}
      </span>
    );
  }
  return inner;
}
