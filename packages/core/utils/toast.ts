// DOM-injection toast helper — không React state, không lib.
// Style class `.kb-toast-accent` được khai báo trong packages/ui/index.css
// (CSS bundle đã include vào tất cả app shell qua main.tsx import '@ui/index.css').

export type ToastType = 'info' | 'error' | 'success' | 'warn';

const REGION_CLASS = 'kb-toast-region';
const MAX_VISIBLE_TOASTS = 4;

function resolveRegion(): HTMLElement {
    const host = document.querySelector<HTMLElement>('.creator-browser-root[data-theme]')
        || document.querySelector<HTMLElement>('.kg-topaz-scope[data-theme]')
        || document.getElementById('root')
        || document.body;
    const existing = host.querySelector<HTMLElement>(`.${REGION_CLASS}`);
    if (existing) return existing;
    const region = document.createElement('div');
    region.className = REGION_CLASS;
    region.setAttribute('aria-label', 'Thông báo');
    region.setAttribute('aria-relevant', 'additions removals');
    host.appendChild(region);
    return region;
}

export const showToast = (msg: string, type: ToastType = 'info', durationMs = 3000): void => {
    if (typeof document === 'undefined' || !msg.trim()) return;
    const region = resolveRegion();
    const el = document.createElement('div');
    el.className = 'kb-toast-accent kb-toast-item';
    el.dataset.type = type;
    el.setAttribute('role', 'group');

    const message = document.createElement('span');
    message.className = 'kb-toast-message';
    message.setAttribute('role', type === 'error' ? 'alert' : 'status');
    message.setAttribute('aria-atomic', 'true');
    message.textContent = msg;

    const dismissButton = document.createElement('button');
    dismissButton.type = 'button';
    dismissButton.className = 'kb-toast-dismiss';
    dismissButton.setAttribute('aria-label', 'Đóng thông báo');
    dismissButton.textContent = '×';

    let removeTimer: ReturnType<typeof setTimeout> | undefined;
    const dismiss = () => {
        if (!el.isConnected || el.classList.contains('is-leaving')) return;
        if (removeTimer) clearTimeout(removeTimer);
        el.classList.add('is-leaving');
        setTimeout(() => {
            el.remove();
            if (!region.childElementCount) region.remove();
        }, 180);
    };

    dismissButton.addEventListener('click', dismiss);
    el.append(message, dismissButton);
    while (region.childElementCount >= MAX_VISIBLE_TOASTS) {
        region.firstElementChild?.remove();
    }
    region.appendChild(el);
    removeTimer = setTimeout(dismiss, durationMs);
};
