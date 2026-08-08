import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Type } from '@ui/icons/lucide';
import './keywordCaptionModal.css';

interface Props {
    open: boolean;
    isDarkMode: boolean;
    anchorText: string;
    initialDisplayText?: string;
    onSave: (displayText: string) => void;
    onClose: () => void;
}

/** Dialog nhập chữ hiển thị trên video cho keyword đã bôi đen — portal body, CSS tự chứa. */
const KeywordCaptionModal: React.FC<Props> = ({
    open, isDarkMode, anchorText, initialDisplayText, onSave, onClose,
}) => {
    const { t } = useTranslation();
    const [displayText, setDisplayText] = useState('');
    const inputRef = useRef<HTMLInputElement | null>(null);
    const openedRef = useRef(false);

    // Chỉ seed displayText + focus MỘT LẦN mỗi lần mở (false→true). openedRef chặn
    // re-run reset chữ người dùng đang gõ nếu `initialDisplayText` đổi lúc modal mở.
    useEffect(() => {
        if (!open) { openedRef.current = false; return; }
        if (openedRef.current) return;
        openedRef.current = true;
        setDisplayText(initialDisplayText?.trim() || '');
        const t = window.setTimeout(() => inputRef.current?.focus(), 50);
        return () => clearTimeout(t);
    }, [open, initialDisplayText]);

    useEffect(() => {
        if (!open) return;
        const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onEsc);
        return () => document.removeEventListener('keydown', onEsc);
    }, [open, onClose]);

    if (!open || typeof document === 'undefined') return null;

    const theme = isDarkMode ? 'dark' : 'light';
    const canSave = displayText.trim().length > 0;

    return createPortal(
        <div className="kg-kw-caption-root" data-theme={theme}>
            <div className="kg-kw-caption-backdrop" onClick={onClose} aria-hidden />
            <div
                role="dialog"
                aria-modal
                aria-labelledby="kw-caption-title"
                className="kg-kw-caption-card"
                onMouseDown={(e) => e.stopPropagation()}
            >
                <div className="kg-kw-caption-body">
                    <div className="kg-kw-caption-head">
                        <h3 id="kw-caption-title" className="kg-kw-caption-title">
                            {t('communityScript.keywordCaption.title')}
                        </h3>
                        <span className="kg-kw-caption-icon" aria-hidden>
                            <Type size={16} strokeWidth={1.75} />
                        </span>
                    </div>
                    <p className="kg-kw-caption-desc">
                        <strong>“{anchorText}”</strong>
                    </p>
                    <label className="kg-kw-caption-label" htmlFor="kw-caption-input">
                        {t('communityScript.keywordCaption.label')}
                    </label>
                    <input
                        id="kw-caption-input"
                        ref={inputRef}
                        className="kg-kw-caption-input"
                        value={displayText}
                        onChange={(e) => setDisplayText(e.target.value)}
                        onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter' && canSave) {
                                onSave(displayText.trim());
                                onClose();
                            }
                            if (e.key === 'Escape') onClose();
                        }}
                        placeholder={t('communityScript.keywordCaption.placeholder')}
                        autoComplete="off"
                    />
                </div>
                <div className="kg-kw-caption-foot">
                    <button type="button" className="kg-kw-caption-btn kg-kw-caption-btn--ghost" onClick={onClose}>
                        {t('communityScript.keywordCaption.cancel')}
                    </button>
                    <button
                        type="button"
                        className="kg-kw-caption-btn kg-kw-caption-btn--primary"
                        disabled={!canSave}
                        onClick={() => {
                            const v = displayText.trim();
                            if (!v) return;
                            onSave(v);
                            onClose();
                        }}
                    >
                        {t('communityScript.keywordCaption.save')}
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default KeywordCaptionModal;
