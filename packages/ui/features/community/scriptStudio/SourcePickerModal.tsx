/**
 * Modal gán SOURCE cho phần hoặc đoạn — lưới xem trước đầy đủ.
 *   - mode 'part'    : ô tích chọn nhiều (có thứ tự) → cả phần phát tuần tự.
 *   - mode 'segment' : 1 file → đoạn bôi đen phủ full khung.
 * Nguồn do người dùng tự chọn.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Film, X, Check } from '@ui/icons/lucide';
import type { SourceFileItem } from './useScriptSourceFolder';
import './SourcePickerModal.css';

interface Props {
    open: boolean;
    isDarkMode: boolean;
    mode: 'part' | 'segment';
    files: SourceFileItem[];
    initialTags?: string[];
    initialSlot?: { sourceTag?: string };
    onSavePart?: (tags: string[]) => void;
    onSaveSegment?: (slot: { sourceTag: string }) => void;
    onClose: () => void;
}

/** Card 1 file: video hover-phát / ảnh — xem FULL khung (object-contain). */
const PreviewCard: React.FC<{
    file: SourceFileItem;
    selected: boolean;
    partMode: boolean;
    order?: number;
    onClick: () => void;
}> = ({ file, selected, partMode, order, onClick }) => {
    const vref = useRef<HTMLVideoElement>(null);
    return (
        <button
            type="button"
            onClick={onClick}
            onMouseEnter={() => { vref.current?.play().catch(() => { }); }}
            onMouseLeave={() => {
                const v = vref.current;
                if (!v) return;
                v.pause();
                try { v.currentTime = 0.1; } catch { /* noop */ }
            }}
            className={`group relative flex h-[190px] flex-col overflow-hidden rounded-md border text-left ${selected ? 'border-2 border-[var(--kb-accent)]' : 'border-[var(--kb-border)]'}`}
            title={file.name}
        >
            <div
                className="relative w-full bg-black overflow-hidden"
                style={{ flex: '1 1 auto', minHeight: 0 }}
            >
                {file.kind === 'video' && file.previewUrl ? (
                    <video
                        ref={vref}
                        src={file.previewUrl}
                        muted
                        playsInline
                        preload="metadata"
                        onLoadedMetadata={(e) => { try { e.currentTarget.currentTime = 0.1; } catch { /* noop */ } }}
                        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                ) : file.kind === 'image' && file.previewUrl ? (
                    <img src={file.previewUrl} alt={file.name} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
                ) : (
                    <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}><Film size={26} className="opacity-40" /></span>
                )}
                {partMode ? (
                    // Ô tích chọn từng video (góc trái) — số = thứ tự phát.
                    <span
                        className="absolute top-1.5 left-1.5 grid place-items-center w-6 h-6 rounded-md text-white"
                        style={{
                            borderWidth: 2,
                            borderStyle: 'solid',
                            borderColor: selected ? 'var(--kb-accent)' : 'rgba(255,255,255,0.75)',
                            background: selected ? 'var(--kb-accent)' : 'rgba(0,0,0,0.4)',
                        }}
                    >
                        {selected ? (order ? <span className="text-kb-xs font-bold">{order}</span> : <Check size={14} />) : null}
                    </span>
                ) : selected ? (
                    <span
                        className="absolute top-1.5 right-1.5 grid place-items-center w-6 h-6 rounded-full text-white"
                        style={{ background: 'var(--kb-accent)' }}
                    >
                        <Check size={14} />
                    </span>
                ) : null}
            </div>
            <span className="px-2 py-1 text-kb-xs truncate w-full text-[var(--kb-text)]">{file.name}</span>
        </button>
    );
};

const SourcePickerModal: React.FC<Props> = ({
    open, isDarkMode, mode, files, initialTags, initialSlot, onSavePart, onSaveSegment, onClose,
}) => {
    const { t, i18n } = useTranslation();
    const [selected, setSelected] = useState<string[]>([]);
    const [single, setSingle] = useState<string>('');
    const [query, setQuery] = useState('');
    const locale = i18n.resolvedLanguage?.startsWith('en') ? 'en-US' : 'vi-VN';
    const sourceNameCollator = useMemo(
        () => new Intl.Collator(locale, { numeric: true, sensitivity: 'base' }),
        [locale],
    );

    useEffect(() => {
        if (!open) return;
        setSelected(initialTags ? [...initialTags] : []);
        setSingle(initialSlot?.sourceTag || '');
        setQuery('');
    }, [open, initialTags, initialSlot]);

    useEffect(() => {
        if (!open) return;
        const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onEsc);
        return () => document.removeEventListener('keydown', onEsc);
    }, [open, onClose]);

    const toggle = (name: string) => {
        setSelected((prev) => (prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]));
    };

    const orderOf = useMemo(() => {
        const m = new Map<string, number>();
        selected.forEach((n, i) => m.set(n, i + 1));
        return m;
    }, [selected]);

    const visualFiles = useMemo(
        () => files.filter((file) => file.kind !== 'other')
            .sort((left, right) => sourceNameCollator.compare(left.name, right.name)),
        [files],
    );
    const mediaFiles = useMemo(() => {
        const normalizedQuery = query.trim().toLocaleLowerCase(locale);
        return normalizedQuery
            ? visualFiles.filter((file) => file.name.toLocaleLowerCase(locale).includes(normalizedQuery))
            : visualFiles;
    }, [locale, query, visualFiles]);

    const partMode = mode === 'part';
    const canSave = partMode ? true : !!single;

    const save = () => {
        if (partMode) onSavePart?.(selected);
        else if (single) onSaveSegment?.({ sourceTag: single });
        onClose();
    };

    if (!open || typeof document === 'undefined') return null;
    const theme = isDarkMode ? 'dark' : 'light';

    return createPortal(
        <div className="kg-topaz-scope fixed inset-0 z-[1000] flex items-center justify-center p-4" data-theme={theme}>
            <div className="absolute inset-0 bg-[var(--kb-overlay-hard)]" onClick={onClose} aria-hidden />
            <div
                role="dialog"
                aria-modal
                className="relative flex w-[760px] max-w-full max-h-[82vh] flex-col overflow-hidden rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface-modal)] text-[var(--kb-text)] shadow-[var(--kb-shadow-modal)]"
                onMouseDown={(e) => e.stopPropagation()}
            >
                <div className="flex items-center gap-2 border-b border-[var(--kb-border-subtle)] px-3 py-2.5">
                    <span className="grid size-7 place-items-center rounded-md bg-[var(--kb-accent-soft)] text-[var(--kb-accent)]">
                        <Film size={15} strokeWidth={1.75} />
                    </span>
                    <h3 className="text-kb-sm font-semibold text-[var(--kb-text)]">
                        {t(partMode ? 'scriptStudio.picker.partTitle' : 'scriptStudio.picker.title')}
                    </h3>
                    <button type="button" className="ml-auto flex size-7 items-center justify-center rounded-md text-[var(--kb-text-muted)] transition-colors hover:bg-[var(--kb-surface-raised)] hover:text-[var(--kb-text)]" onClick={onClose} title={t('scriptStudio.picker.close')}>
                        <X size={15} />
                    </button>
                </div>

                <div className="flex items-center gap-2 border-b border-[var(--kb-border-subtle)] px-3 py-2">
                    <input
                        type="search"
                        aria-label={t('scriptStudio.picker.searchAria')}
                        value={query}
                        onChange={(event) => setQuery(event.currentTarget.value)}
                        placeholder={t('scriptStudio.picker.searchPlaceholder')}
                        className="h-8 min-w-0 flex-1 rounded-md border border-[var(--kb-border)] bg-[var(--kb-surface)] px-2.5 text-kb-xs text-[var(--kb-text)] outline-none focus:border-[var(--kb-accent)]"
                    />
                    <span className="shrink-0 text-kb-xs text-[var(--kb-text-muted)]">
                        {t('scriptStudio.picker.fileCount', { shown: mediaFiles.length, total: visualFiles.length })}
                    </span>
                </div>

                {mediaFiles.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-1 px-4 py-10 text-kb-xs text-[var(--kb-text-muted)]">
                        <div className="mb-1 flex size-9 items-center justify-center rounded-md border border-[var(--kb-border-subtle)] bg-[var(--kb-surface-raised)]">
                            <Film size={19} className="opacity-50" />
                        </div>
                        <p className="font-medium text-[var(--kb-text)]">{t(visualFiles.length ? 'scriptStudio.picker.noMatch' : 'scriptStudio.picker.empty')}</p>
                        <p>{t(visualFiles.length ? 'scriptStudio.picker.noMatchHint' : 'scriptStudio.picker.emptyHint')}</p>
                    </div>
                ) : (
                    <div className="source-picker-scroll grid min-h-0 flex-1 grid-cols-2 gap-2 overflow-y-auto px-3 py-2" style={{ alignContent: 'start' }}>
                        {mediaFiles.map((f) => {
                            const isSel = partMode ? selected.includes(f.name) : single === f.name;
                            return (
                                <PreviewCard
                                    key={f.path}
                                    file={f}
                                    selected={isSel}
                                    partMode={partMode}
                                    order={partMode ? orderOf.get(f.name) : undefined}
                                    onClick={() => (partMode ? toggle(f.name) : setSingle(f.name))}
                                />
                            );
                        })}
                    </div>
                )}

                <div className="flex justify-end gap-2 border-t border-[var(--kb-border-subtle)] bg-[var(--kb-surface-raised)] px-3 py-2">
                    <button
                        type="button"
                        className="h-8 rounded-md border border-[var(--kb-border)] px-3 text-kb-xs font-medium text-[var(--kb-text-muted)] transition-colors hover:bg-[var(--kb-surface)] hover:text-[var(--kb-text)]"
                        onClick={onClose}
                    >
                        {t('scriptStudio.picker.cancel')}
                    </button>
                    <button
                        type="button"
                        className="h-8 rounded-md bg-[var(--kb-accent)] px-3 text-kb-xs font-semibold text-[var(--kb-accent-solid-fg)] transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
                        disabled={!canSave}
                        onClick={save}
                    >
                        {partMode
                            ? t('scriptStudio.picker.save', { count: selected.length ? ` (${selected.length})` : '' })
                            : t('scriptStudio.picker.assign')}
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default SourcePickerModal;
