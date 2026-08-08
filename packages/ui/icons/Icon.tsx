import React from 'react';

import { ICONS, ICON_REGISTRY_VERSION, SOLID_ICONS, type IconName } from './registry';

type IconProps = {
  name: IconName;
  size?: number;
  stroke?: number;
  className?: string;
  style?: React.CSSProperties;
};

/**
 * Snap size off-scale về scale chuẩn {12,14,16,18,20,24}.
 * Size ngoài range (≤10 hoặc ≥28) giữ nguyên — đó là hero/badge size, không phải UI icon.
 * Tie giải bằng "prefer larger" (22 → 24 không phải 20).
 */
const SIZE_SCALE = [12, 14, 16, 18, 20, 24] as const;
function snapSize(size: number): number {
  if (size <= 10 || size >= 28) return size;
  let best = SIZE_SCALE[SIZE_SCALE.length - 1];
  let bestDist = Math.abs(size - best);
  for (let i = SIZE_SCALE.length - 1; i >= 0; i--) {
    const s = SIZE_SCALE[i];
    const d = Math.abs(size - s);
    if (d < bestDist) { best = s; bestDist = d; }
  }
  return best;
}

/**
 * Creator icon renderer — single style.
 *
 * Quy chuẩn (đầy đủ: docs/icon-style-guide.md):
 *   - 24×24 viewBox, padding 2 (vùng vẽ 20×20)
 *   - stroke="currentColor", fill="none" mặc định
 *   - stroke-width = 1.5 cứng (không cho phép caller override trừ a11y zoom)
 *   - linecap / linejoin = round
 *
 * `bg` và `fg` của registry render giống hệt nhau (đều stroke outline). Cũ có
 * phân biệt fill/stroke giữa hai layer — đã bỏ để đảm bảo phong cách thống
 * nhất. Bốn ngoại lệ cho phép fill đặc khai báo trong `SOLID_ICONS` (Play /
 * status dot / star unlocked / selected check) — paths trong nhóm này được
 * phép có inline `fill="currentColor"`.
 */
function IconComponent({ name, size = 18, stroke = 1.5, className, style }: IconProps) {
  const def = ICONS[name];
  if (!def) return null;
  const paths = [...(def.bg ?? []), ...(def.fg ?? [])];
  const allowSolid = SOLID_ICONS.has(name);
  const finalSize = snapSize(size);

  return (
    <svg
      width={finalSize}
      height={finalSize}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{ display: 'block', flexShrink: 0, ...style }}
      aria-hidden="true"
      focusable="false"
      data-icon={name}
      data-registry={ICON_REGISTRY_VERSION}
    >
      <g fill={allowSolid ? undefined : 'none'}>
        {paths.map((d, i) => (
          <g key={i} dangerouslySetInnerHTML={{ __html: d.startsWith('<') ? d : `<path d="${d}"/>` }} />
        ))}
      </g>
    </svg>
  );
}

export const Icon = React.memo(IconComponent);
export type { IconName, IconProps };
