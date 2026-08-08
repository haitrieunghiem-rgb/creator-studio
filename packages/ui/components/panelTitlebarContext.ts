import { createContext } from 'react';

/**
 * Hai slot trên titlebar của PanelShell. Panel con `createPortal` vào đây —
 * kiểu macOS unified-toolbar:
 *   - `center`: control phổ quát (ô tìm, nav...). Khi có nội dung, tiêu đề tĩnh
 *     tự ẩn (CSS `:empty`). Không có gì đáng → để trống, tiêu đề hiện lại.
 *   - `right`: nút ⚙ cài đặt / action chính của panel (góc phải).
 *
 * Đặt ở `packages/ui` để shell và các workspace dùng cùng một contract mà
 * không tạo import ngược từ UI dùng chung vào app.
 *
 * Null = chưa mount, hoặc panel dùng `headerCenter`/`headerRight` riêng (vd Settings).
 */
export interface PanelTitlebarSlots {
  center: HTMLElement | null;
  right: HTMLElement | null;
}

const EMPTY_SLOTS: PanelTitlebarSlots = { center: null, right: null };

export const PanelTitlebarContext = createContext<PanelTitlebarSlots>(EMPTY_SLOTS);

export { usePanelTitlebarSlots, usePanelTitlebarSlot } from './usePanelTitlebarSlots';
