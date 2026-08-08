import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

export type LibraryConfirmState = {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
} | null;

export function LibraryConfirmDialog({
  state,
  theme,
  onCancel,
  onConfirm,
}: {
  state: LibraryConfirmState;
  theme: 'dark' | 'light';
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  // Callback qua ref — dep theo identity gỡ+gắn listener mỗi render → key bị nuốt
  // khi re-render xảy ra giữa dispatch (xem LibAnchoredPopover, bug 12/06).
  const onCancelRef = useRef(onCancel);
  const onConfirmRef = useRef(onConfirm);
  onCancelRef.current = onCancel;
  onConfirmRef.current = onConfirm;
  useEffect(() => {
    if (!state) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancelRef.current();
      else if (e.key === 'Enter') onConfirmRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state]);

  if (!state) return null;

  return createPortal(
    <div className="creator-library lib-confirm-portal" data-theme={theme}>
      <div className="lib-confirm-scrim" onClick={onCancel} role="presentation" />
      <div
        className="lib-confirm-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="lib-confirm-title"
        aria-describedby="lib-confirm-msg"
        onClick={(e) => e.stopPropagation()}
      >
        <div id="lib-confirm-title" className="lib-confirm-title">{state.title}</div>
        <div id="lib-confirm-msg" className="lib-confirm-message">{state.message}</div>
        <div className="lib-confirm-actions">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            {state.cancelText || t('libraryPanel.confirm.cancel')}
          </button>
          <button
            type="button"
            className={'btn' + (state.danger ? ' btn-danger' : ' btn-primary')}
            onClick={onConfirm}
            autoFocus
          >
            {state.confirmText || t('libraryPanel.confirm.ok')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
