// DOM-injection confirm helper — Promise-based, không React state.
// Trả về true nếu người dùng confirm, false nếu cancel/click overlay.
// Dùng cùng style class với toast (kb-toast-accent → reuse var).

let dialogId = 0;
const dialogStack: HTMLElement[] = [];

const isTopDialog = (overlay: HTMLElement) => dialogStack[dialogStack.length - 1] === overlay;

const removeDialog = (overlay: HTMLElement) => {
    const index = dialogStack.lastIndexOf(overlay);
    if (index >= 0) dialogStack.splice(index, 1);
};

const dismissDialogOverlay = (overlay: HTMLElement) => {
    const reducedMotion = typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
        overlay.remove();
        return;
    }
    overlay.style.transition = 'opacity 160ms';
    overlay.style.opacity = '0';
    setTimeout(() => overlay.remove(), 180);
};

const resolveDialogHost = (previousFocus: HTMLElement | null): HTMLElement => (
    (previousFocus?.isConnected ? previousFocus.closest<HTMLElement>('.creator-browser-root') : null)
    ?? document.querySelector<HTMLElement>('.creator-browser-root')
    ?? document.body
);

const trapDialogTab = (event: KeyboardEvent, card: HTMLElement) => {
    const focusable = [...card.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
    )];
    if (!focusable.length) return;
    const current = focusable.indexOf(document.activeElement as HTMLElement);
    const shouldWrap = event.shiftKey
        ? current <= 0
        : current < 0 || current === focusable.length - 1;
    if (!shouldWrap) return;
    event.preventDefault();
    focusable[event.shiftKey ? focusable.length - 1 : 0].focus();
};

const describeDialog = (
    card: HTMLElement,
    titleEl: HTMLElement | null,
    messageEl: HTMLElement | null,
    fallbackLabel: string,
) => {
    const id = ++dialogId;
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    if (titleEl) {
        titleEl.id = `kb-confirm-title-${id}`;
        card.setAttribute('aria-labelledby', titleEl.id);
    } else {
        card.setAttribute('aria-label', fallbackLabel);
    }
    if (messageEl) {
        messageEl.id = `kb-confirm-message-${id}`;
        card.setAttribute('aria-describedby', messageEl.id);
    }
};

export interface ConfirmOptions {
    title?: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    accent?: string; // hex color cho confirm button
    danger?: boolean;
    checkboxLabel?: string;
    onCheckboxChange?: (checked: boolean) => void;
}

export const showConfirm = (opts: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
        if (typeof document === 'undefined') {
            resolve(false);
            return;
        }
        const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const overlay = document.createElement('div');
        overlay.className = 'kb-confirm-overlay';

        const card = document.createElement('div');
        card.className = 'kb-confirm-card';
        if (opts.accent) card.style.setProperty('--confirm-accent', opts.accent);

        let titleEl: HTMLDivElement | null = null;
        if (opts.title) {
            titleEl = document.createElement('div');
            titleEl.className = 'kb-confirm-title';
            titleEl.textContent = opts.title;
            card.appendChild(titleEl);
        }

        const msgEl = document.createElement('div');
        msgEl.className = 'kb-confirm-message';
        msgEl.textContent = opts.message;
        card.appendChild(msgEl);
        describeDialog(card, titleEl, msgEl, opts.title || opts.message || 'Xác nhận');

        if (opts.checkboxLabel) {
            const label = document.createElement('label');
            label.className = 'kb-confirm-checkbox';
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.addEventListener('change', () => opts.onCheckboxChange?.(checkbox.checked));
            const text = document.createElement('span');
            text.textContent = opts.checkboxLabel;
            label.appendChild(checkbox);
            label.appendChild(text);
            card.appendChild(label);
        }

        const actions = document.createElement('div');
        actions.className = 'kb-confirm-actions';

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'kb-confirm-btn kb-confirm-btn-cancel';
        cancelBtn.textContent = opts.cancelText || 'Hủy';

        const confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'kb-confirm-btn kb-confirm-btn-confirm';
        if (opts.danger) confirmBtn.classList.add('kb-confirm-btn-danger');
        confirmBtn.textContent = opts.confirmText || 'OK';

        actions.appendChild(cancelBtn);
        actions.appendChild(confirmBtn);
        card.appendChild(actions);
        overlay.appendChild(card);
        resolveDialogHost(previousFocus).appendChild(overlay);
        dialogStack.push(overlay);

        let settled = false;
        let focusTimer: ReturnType<typeof setTimeout> | null = null;
        const cleanup = (result: boolean) => {
            if (settled) return;
            settled = true;
            try {
                if (focusTimer) clearTimeout(focusTimer);
                window.removeEventListener('keydown', onKey);
                removeDialog(overlay);
                dismissDialogOverlay(overlay);
            } catch { /* ignore */ }
            const focusTarget = dialogStack[dialogStack.length - 1]
                ?.querySelector<HTMLElement>('button, input, [tabindex]:not([tabindex="-1"])')
                ?? (previousFocus?.isConnected ? previousFocus : null);
            focusTarget?.focus();
            resolve(result);
        };

        const onKey = (e: KeyboardEvent) => {
            if (!isTopDialog(overlay)) return;
            if (e.key === 'Tab') {
                trapDialogTab(e, card);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                cleanup(false);
            } else if (e.key === 'Enter') {
                const active = document.activeElement;
                if (active instanceof HTMLButtonElement && card.contains(active)) return;
                e.preventDefault();
                cleanup(true);
            }
        };

        cancelBtn.addEventListener('click', () => cleanup(false));
        confirmBtn.addEventListener('click', () => cleanup(true));
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) cleanup(false);
        });
        window.addEventListener('keydown', onKey);
        // Auto-focus confirm button
        focusTimer = setTimeout(() => {
            if (isTopDialog(overlay) && !card.contains(document.activeElement)) confirmBtn.focus();
        }, 50);
    });
};

export interface PromptOptions {
    title?: string;
    message?: string;
    defaultValue?: string;
    placeholder?: string;
    confirmText?: string;
    cancelText?: string;
}

// DOM-injection prompt — thay `window.prompt`. Trả chuỗi đã trim, hoặc null nếu hủy/Escape/để trống.
// Reuse class kb-confirm-* (cùng overlay/card/actions) + thêm input kb-confirm-input.
export const showPrompt = (opts: PromptOptions): Promise<string | null> => {
    return new Promise((resolve) => {
        if (typeof document === 'undefined') {
            resolve(null);
            return;
        }
        const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const overlay = document.createElement('div');
        overlay.className = 'kb-confirm-overlay';

        const card = document.createElement('div');
        card.className = 'kb-confirm-card';

        let titleEl: HTMLDivElement | null = null;
        if (opts.title) {
            titleEl = document.createElement('div');
            titleEl.className = 'kb-confirm-title';
            titleEl.textContent = opts.title;
            card.appendChild(titleEl);
        }
        let msgEl: HTMLDivElement | null = null;
        if (opts.message) {
            msgEl = document.createElement('div');
            msgEl.className = 'kb-confirm-message';
            msgEl.textContent = opts.message;
            card.appendChild(msgEl);
        }
        describeDialog(card, titleEl, msgEl, opts.title || opts.message || 'Nhập thông tin');

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'kb-confirm-input';
        input.value = opts.defaultValue || '';
        if (opts.placeholder) input.placeholder = opts.placeholder;
        card.appendChild(input);

        const actions = document.createElement('div');
        actions.className = 'kb-confirm-actions';

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'kb-confirm-btn kb-confirm-btn-cancel';
        cancelBtn.textContent = opts.cancelText || 'Hủy';

        const confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'kb-confirm-btn kb-confirm-btn-confirm';
        confirmBtn.textContent = opts.confirmText || 'OK';

        actions.appendChild(cancelBtn);
        actions.appendChild(confirmBtn);
        card.appendChild(actions);
        overlay.appendChild(card);
        resolveDialogHost(previousFocus).appendChild(overlay);
        dialogStack.push(overlay);

        let settled = false;
        let focusTimer: ReturnType<typeof setTimeout> | null = null;
        const cleanup = (result: string | null) => {
            if (settled) return;
            settled = true;
            try {
                if (focusTimer) clearTimeout(focusTimer);
                window.removeEventListener('keydown', onKey);
                removeDialog(overlay);
                dismissDialogOverlay(overlay);
            } catch { /* ignore */ }
            const focusTarget = dialogStack[dialogStack.length - 1]
                ?.querySelector<HTMLElement>('button, input, [tabindex]:not([tabindex="-1"])')
                ?? (previousFocus?.isConnected ? previousFocus : null);
            focusTarget?.focus();
            resolve(result);
        };

        const submit = () => {
            const v = input.value.trim();
            cleanup(v ? v : null);
        };

        const onKey = (e: KeyboardEvent) => {
            if (!isTopDialog(overlay)) return;
            if (e.key === 'Tab') {
                trapDialogTab(e, card);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                cleanup(null);
            } else if (e.key === 'Enter') {
                const active = document.activeElement;
                if (active instanceof HTMLButtonElement && card.contains(active)) return;
                e.preventDefault();
                submit();
            }
        };

        cancelBtn.addEventListener('click', () => cleanup(null));
        confirmBtn.addEventListener('click', () => submit());
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) cleanup(null);
        });
        window.addEventListener('keydown', onKey);
        focusTimer = setTimeout(() => {
            if (!isTopDialog(overlay) || card.contains(document.activeElement)) return;
            input.focus();
            input.select();
        }, 50);
    });
};
