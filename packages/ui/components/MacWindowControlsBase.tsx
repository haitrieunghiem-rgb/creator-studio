import React, { useEffect, useState } from 'react';

/** Kích thước dùng chung cho các cửa sổ Creator Studio. */
export const TRAFFIC_LIGHT_DIAMETER_PX = 12;
export const TRAFFIC_LIGHT_GAP_PX = 8;
/** Padding ngang hàng traffic (Tailwind `px-3`). Inset trái duy nhất — wrapper ngoài KHÔNG thêm px. */
export const TRAFFIC_LIGHT_ROW_PADDING_X_PX = 12;

/**
 * Theo dõi focus của cửa sổ hiện tại. Trả `true` khi focus và `false` khi blur
 * để cụm traffic-light đổi sang màu xám theo convention macOS.
 */
function useThisWindowFocused(): boolean {
  const [windowFocused, setWindowFocused] = useState<boolean>(() => {
    if (typeof document === 'undefined') return true;
    return document.hasFocus();
  });
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onFocus = () => setWindowFocused(true);
    const onBlur = () => setWindowFocused(false);
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
    };
  }, []);
  return windowFocused;
}

export type ControlId = 'close' | 'minimize' | 'maximize';
type ControlChannel = 'window-close' | 'window-minimize' | 'window-maximize';

/** Nút xanh — Dev overlay: hiện agent đang chạy thay vì chỉ glyph maximize. */
export type MaximizeIndicatorState = {
  busy: boolean;
  /** Tooltip khi busy (vd. "Claude đang làm việc…") */
  label?: string;
};

type Control = {
  id: ControlId;
  color: string;
  channel: ControlChannel;
};

export type ControlCopy = {
  label: string;
  title: string;
};

export type MacWindowControlsCopy = {
  controls: Record<ControlId, ControlCopy>;
  restore: string;
  agentWorking: string;
};

export type MacWindowControlsProps = {
  onClose?: () => void;
  onMinimize?: () => void;
  onMaximize?: () => void;
  disabledControls?: ControlId[];
  /** Giữ nút disabled hiện đủ nhưng tô xám; dùng cho popup ngắn không hỗ trợ min/max. */
  showDisabledControls?: boolean;
  className?: string;
  controlLabels?: Partial<Record<ControlId, Partial<ControlCopy>>>;
  /**
   * `tabstrip` — căn như thanh tab; `tabstripNudgeY` đẩy cụm traffic xuống để thẳng hàng logo tab.
   * `inline` — căn giữa theo chiều cao hàng titlebar mỏng, **cùng đường kính 12px**.
   */
  layout?: 'tabstrip' | 'inline';
  /** Chỉ `layout="tabstrip"`: dịch Y (px) để tâm nút khớp tâm favicon tab. Mặc định 1. */
  tabstripNudgeY?: number;
  /**
   * Khi `true`: 3 nút render cùng màu xám đồng nhất (`#5d5d5d`), KHÔNG hiện glyph
   * hover — convention macOS khi BrowserWindow mất focus. Click vẫn hoạt động.
   * Auto-detect qua `useThisWindowFocused` hook nếu consumer không pass explicit.
   */
  inactive?: boolean;
  /** Cửa sổ đang maximized/fullscreen → nút xanh hiện affordance khôi phục. */
  maximized?: boolean;
  /** Dev terminal: nút xanh pulse khi agent/PTY đang bận. Click vẫn maximize. */
  maximizeIndicator?: MaximizeIndicatorState;
  /**
   * Tab đang xem đang tải trang → 3 nút "thở" nhẹ theo opacity (moon-breath, so le
   * trái→phải), dừng khi load xong. Chỉ TabStrip truyền (đọc `activeTab.isLoading`);
   * overlay/panel không có khái niệm load trang nên để mặc định false.
   */
  loading?: boolean;
};

// Keyframe cho cụm traffic-light (load-breath). Inject 1 lần / document
// (id-guard) vì component render ở nhiều cửa sổ (main, overlay, panel) — mỗi document
// cần keyframe riêng. KHÔNG gỡ khi unmount (tài nguyên tí hon, dùng chung).
// (`kg-traffic-busy-pulse` của nút xanh dev-terminal do `injectDevTerminalStyles` lo,
// KHÔNG định nghĩa lại ở đây để khỏi đè bản có scale của dev-terminal.)
const KG_TRAFFIC_STYLE_ID = 'kg-traffic-light-keyframes';
const KG_TRAFFIC_KEYFRAMES = `
@keyframes kg-traffic-load-breath { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }
`;

function ensureTrafficKeyframes(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(KG_TRAFFIC_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = KG_TRAFFIC_STYLE_ID;
  style.textContent = KG_TRAFFIC_KEYFRAMES;
  document.head.appendChild(style);
}

const INACTIVE_COLOR = '#5d5d5d';

const CONTROLS: Control[] = [
  { id: 'close', color: '#FF5F57', channel: 'window-close' },
  { id: 'minimize', color: '#FEBC2E', channel: 'window-minimize' },
  { id: 'maximize', color: '#28C840', channel: 'window-maximize' },
];

export const DEFAULT_MAC_WINDOW_CONTROLS_COPY: MacWindowControlsCopy = {
  controls: {
    close: { label: 'Đóng cửa sổ', title: 'Đóng' },
    minimize: { label: 'Thu nhỏ', title: 'Thu nhỏ' },
    maximize: { label: 'Phóng to', title: 'Phóng to' },
  },
  restore: 'Khôi phục',
  agentWorking: 'Agent đang làm việc…',
};

/**
 * SVG glyph render trong từng nút — chỉ hiện khi hover container (group-hover) đúng macOS.
 * viewBox 8×8, stroke 1.4, currentColor (đen mờ trên màu BG).
 */
const GLYPHS = {
  close: <path d="M2.2 2.2 L5.8 5.8 M5.8 2.2 L2.2 5.8" />,
  minimize: <path d="M2 4 L6 4" />,
  maximize: <path d="M4.5 1.5 H1.5 V4.5 M3.5 6.5 H6.5 V3.5" />,
  restore: <path d="M1.5 3 H3 V1.5 M6.5 5 H5 V6.5" />,
} as const;

// Chuẩn macOS 2026-06-10: vàng LUÔN là minimize. Ghim (always-on-top) tách sang
// `TitlebarPinButton` riêng — KHÔNG còn pin semantics trên cụm traffic-light.
function pickGlyph(id: ControlId, maximized: boolean): React.ReactNode {
  if (id === 'close') return GLYPHS.close;
  if (id === 'maximize') return maximized ? GLYPHS.restore : GLYPHS.maximize;
  if (id === 'minimize') return GLYPHS.minimize;
  return null;
}

export default function MacWindowControlsBase({
  onClose,
  onMinimize,
  onMaximize,
  disabledControls = [],
  showDisabledControls = false,
  className = '',
  controlLabels,
  layout = 'tabstrip',
  tabstripNudgeY = 1,
  inactive: inactiveProp,
  maximized = false,
  maximizeIndicator,
  loading = false,
  copy = DEFAULT_MAC_WINDOW_CONTROLS_COPY,
}: MacWindowControlsProps & { copy?: MacWindowControlsCopy }) {
  useEffect(() => { ensureTrafficKeyframes(); }, []);
  const windowFocused = useThisWindowFocused();
  // Consumer có thể truyền `inactive`; nếu không, component theo focus cửa sổ.
  const inactive = inactiveProp !== undefined ? inactiveProp : !windowFocused;
  const disabled = new Set(disabledControls);
  const d = TRAFFIC_LIGHT_DIAMETER_PX;
  const isInline = layout === 'inline';
  const invoke = (control: Control) => {
    if (disabled.has(control.id)) return;
    if (control.id === 'close' && onClose) {
      onClose();
      return;
    }
    if (control.id === 'minimize' && onMinimize) {
      onMinimize();
      return;
    }
    if (control.id === 'maximize' && onMaximize) {
      onMaximize();
      return;
    }
  };

  const rowClass = isInline
    ? 'group flex h-full flex-shrink-0 items-center self-stretch px-3'
    : 'group flex flex-shrink-0 items-center self-stretch px-3';

  return (
    <div
      className={`${rowClass} ${className}`}
      style={{
        WebkitAppRegion: 'no-drag',
        // KHÔNG dùng flex `gap` nữa — khoảng cách chuyển sang `marginLeft` từng nút để
        // nút disabled co width VÀ gap về 0 (thật sự còn 2 nút, không để lại chỗ trống).
        ...(isInline ? {} : { transform: `translateY(${tabstripNudgeY}px)` }),
      } as React.CSSProperties}
    >
      {CONTROLS.map((control, index) => {
        const isDisabled = disabled.has(control.id);
        const isCollapsed = isDisabled && !showDisabledControls;
        const isMaximizeBusy = control.id === 'maximize' && !!maximizeIndicator?.busy;
        // interactive = nút bấm được + cửa sổ đang focus → mới chạy hover/breath.
        const interactive = !isDisabled && !inactive;
        const breathing = loading && interactive;
        const controlCopy = copy.controls[control.id];
        const controlLabel = control.id === 'maximize' && maximized
          ? copy.restore
          : controlCopy.label;
        const controlTitle = control.id === 'maximize' && maximized
          ? copy.restore
          : controlCopy.title;
        const label = controlLabels?.[control.id]?.label
          || (isMaximizeBusy ? (maximizeIndicator?.label || copy.agentWorking) : controlLabel);
        const title = controlLabels?.[control.id]?.title
          || (isMaximizeBusy ? (maximizeIndicator?.label || copy.agentWorking) : controlTitle);
        const glyph = isMaximizeBusy ? null : pickGlyph(control.id, maximized);
        return (
          <button
            key={control.channel}
            type="button"
            aria-label={label}
            aria-busy={isMaximizeBusy || undefined}
            title={title}
            disabled={isDisabled}
            onClick={() => invoke(control)}
            className={`kb-titlebar-control relative inline-flex flex-shrink-0 flex-grow-0 items-center justify-center rounded-full outline-none ring-0 ring-offset-0 focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0 ${
              isDisabled
                ? 'cursor-default'
                : interactive
                  // macOS traffic-light chỉ đổi độ sáng; không nảy scale hoặc ripple.
                  ? 'cursor-pointer group-hover:brightness-[1.12] hover:brightness-[1.22] active:brightness-[0.92]'
                  : 'cursor-pointer'
            }`}
            style={{
              width: isCollapsed ? 0 : d,
              height: d,
              minWidth: isCollapsed ? 0 : d,
              minHeight: d,
              maxWidth: isCollapsed ? 0 : d,
              maxHeight: d,
              marginLeft: index === 0 || isCollapsed ? 0 : TRAFFIC_LIGHT_GAP_PX,
              opacity: isCollapsed ? 0 : 1,
              overflow: isCollapsed ? 'hidden' : 'visible',
              borderRadius: '50%',
              // inactive (cửa sổ mất focus) = xám đặc theo convention macOS. Disabled thì
              // co mất hẳn (opacity 0) nên màu không còn quan trọng.
              backgroundColor: isDisabled || inactive ? INACTIVE_COLOR : control.color,
              color: 'rgba(0, 0, 0, 0.72)',
              boxShadow: isMaximizeBusy
                ? 'inset 0 0 0 1px rgba(0,0,0,0.16), 0 0 0 2px rgba(40,200,64,0.45)'
                : 'inset 0 0 0 1px rgba(0,0,0,0.14)',
              // Tải trang → "thở" opacity (moon-breath, KHÔNG scale theo luật loading),
              // delay theo index để 3 nút thở so le trái→phải.
              animation: breathing ? `kg-traffic-load-breath 1.6s ease-in-out ${index * 0.18}s infinite` : undefined,
              // Delay `filter` theo index = sáng so le khi rê vào cụm. width/margin/opacity
              // 200ms = collapse mượt khi disabled. 80ms background = macOS-snap khi đổi focus.
              transition: `width 200ms cubic-bezier(0.2,0,0,1), margin-left 200ms cubic-bezier(0.2,0,0,1), opacity 200ms cubic-bezier(0.2,0,0,1), background-color 80ms cubic-bezier(0.2,0,0,1), filter 120ms cubic-bezier(0.2,0,0,1) ${index * 45}ms, box-shadow 120ms cubic-bezier(0.2,0,0,1)`,
              WebkitAppRegion: 'no-drag',
            } as React.CSSProperties}
          >
            {glyph && interactive && (
              <svg
                viewBox="0 0 8 8"
                width={d - 2}
                height={d - 2}
                stroke="currentColor"
                strokeWidth={1.4}
                strokeLinecap="round"
                fill="none"
                className="pointer-events-none opacity-0 group-hover:opacity-100"
                style={{
                  // 60ms fade + delay theo index → glyph hiện lần lượt trái→phải.
                  transition: `opacity 60ms cubic-bezier(0.2, 0, 0, 1) ${index * 45}ms`,
                }}
                aria-hidden
              >
                {glyph}
              </svg>
            )}
            {isMaximizeBusy && !inactive && (
              <span
                className="pointer-events-none absolute rounded-full"
                style={{
                  width: 5,
                  height: 5,
                  backgroundColor: 'rgba(255,255,255,0.95)',
                  boxShadow: '0 0 0 1px rgba(0,0,0,0.12)',
                  animation: 'kg-traffic-busy-pulse 1.1s ease-in-out infinite',
                }}
                aria-hidden
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
