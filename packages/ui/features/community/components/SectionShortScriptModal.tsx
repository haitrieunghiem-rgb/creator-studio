import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles } from '@ui/icons/lucide';
import {
    countShortScriptWords,
    estimateShortScriptReadDurationSec,
    flowingTextToVoiceoverLines,
    SHORT_VOICEOVER_MAX_WORDS,
    SHORT_VOICEOVER_MIN_WORDS,
    SHORT_VOICEOVER_TARGET_SEC,
    voiceoverLinesToFlowingText,
} from '@core/services/autoEdit/shortScriptVoiceover';
import { fetchShortScriptOptions, type ShortScriptTextOption } from '../scriptView/shortScriptAi';
import type { ShortScriptSectionPayload } from '../scriptView/shortScriptContext';

const EMPTY_SHORT_OPTIONS: ShortScriptTextOption[] = [];

interface Props {
    open: boolean;
    sectionIndex: number;
    sectionTitle: string;
    payload: ShortScriptSectionPayload | null;
    value: string;
    initialOptions?: ShortScriptTextOption[];
    initialSelectedIndex?: number;
    allowAi?: boolean;
    aiOptionCount?: number;
    splitIntro?: boolean;
    fetchOptions?: typeof fetchShortScriptOptions;
    onSave: (text: string, selection?: {
        options: ShortScriptTextOption[];
        selectedIndex: number;
    }) => void;
    onClose: () => void;
}

/**
 * Modal soạn kịch bản short — sidebar phương án + editor voiceover (~60s).
 * Editor giữ text thô khi gõ; chỉ tách dòng khi lưu / đổi phương án.
 */
export default function SectionShortScriptModal({
    open,
    sectionIndex,
    sectionTitle,
    payload,
    value,
    initialOptions = EMPTY_SHORT_OPTIONS,
    initialSelectedIndex,
    allowAi = true,
    aiOptionCount = 3,
    splitIntro = false,
    fetchOptions = fetchShortScriptOptions,
    onSave,
    onClose,
}: Props) {
    const { t } = useTranslation();
    /** Text trong ô soạn (đoạn chảy — không convert mỗi keystroke). */
    const [editorText, setEditorText] = useState('');
    const [options, setOptions] = useState<ShortScriptTextOption[]>([]);
    const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
    const [aiLoading, setAiLoading] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);

    useEffect(() => {
        if (open) {
            setEditorText(splitIntro ? value : voiceoverLinesToFlowingText(value));
            setOptions(initialOptions);
            setSelectedIdx(initialOptions.length > 0
                ? Math.max(0, Math.min(initialSelectedIndex ?? 0, initialOptions.length - 1))
                : null);
            setAiError(null);
        }
    }, [open, value, sectionIndex, initialOptions, initialSelectedIndex, splitIntro]);

    const runAi = useCallback(async () => {
        if (!payload?.sectionScript?.trim()) {
            setAiError(t('scriptStudio.shortEditor.missingNarration'));
            return;
        }
        setAiLoading(true);
        setAiError(null);
        try {
            const list = await fetchOptions({
                sectionTitle: sectionTitle || t('scriptStudio.shortEditor.sectionFallback', { count: sectionIndex + 1 }),
                sectionScript: payload.sectionScript,
                targetDurationSec: SHORT_VOICEOVER_TARGET_SEC,
                peakLabel: payload.peakLabel,
                selectedExcerpt: payload.selectedExcerpt,
            });
            setOptions(list);
            setSelectedIdx(0);
            setEditorText(splitIntro ? (list[0]?.text || '') : voiceoverLinesToFlowingText(list[0]?.text || ''));
        } catch (e: unknown) {
            setAiError(e instanceof Error ? e.message : t('scriptStudio.shortEditor.aiError'));
            setOptions([]);
        } finally {
            setAiLoading(false);
        }
    }, [payload, sectionTitle, sectionIndex, fetchOptions, splitIntro, t]);

    const pickOption = (idx: number) => {
        setSelectedIdx(idx);
        const opt = options[idx];
        if (opt?.text) setEditorText(splitIntro ? opt.text : voiceoverLinesToFlowingText(opt.text));
    };

    const readHint = useMemo(() => {
        const words = countShortScriptWords(editorText);
        if (words === 0) {
            return {
                text: t('scriptStudio.shortEditor.readHint.target', {
                    target: SHORT_VOICEOVER_TARGET_SEC,
                    min: SHORT_VOICEOVER_MIN_WORDS,
                    max: SHORT_VOICEOVER_MAX_WORDS,
                }),
                short: false,
            };
        }
        const seconds = estimateShortScriptReadDurationSec(editorText);
        const delta = seconds - SHORT_VOICEOVER_TARGET_SEC;
        const status = Math.abs(delta) <= 5
            ? t('scriptStudio.shortEditor.readHint.match', { target: SHORT_VOICEOVER_TARGET_SEC })
            : delta < 0
                ? t('scriptStudio.shortEditor.readHint.short', { seconds: -delta })
                : t('scriptStudio.shortEditor.readHint.long', { seconds: delta });
        return {
            text: t('scriptStudio.shortEditor.readHint.summary', { seconds, words, status }),
            short: delta < -5,
        };
    }, [editorText, t]);

    const handleSave = () => {
        const text = splitIntro ? editorText.trim() : flowingTextToVoiceoverLines(editorText);
        if (selectedIdx !== null && options[selectedIdx]) {
            const nextOptions = options.map((option, index) => (
                index === selectedIdx ? { ...option, text } : option
            ));
            onSave(text, { options: nextOptions, selectedIndex: selectedIdx });
        } else {
            onSave(text);
        }
        onClose();
    };

    if (!open) return null;

    const hasOptions = options.length > 0;
    const theme = (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme')) === 'dark' ? 'dark' : 'light';

    return (
        <div
            className="kg-topaz-scope fixed inset-0 z-[200] flex items-center justify-center bg-black/55 p-4"
            data-theme={theme}
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
            <div className="flex max-h-[92vh] w-[min(94vw,64rem)] flex-col overflow-hidden rounded-kb-card border border-[var(--kb-border)] bg-[var(--kb-surface)] shadow-[var(--kb-shadow-md)]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--kb-border-subtle)] px-4 py-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="text-kb-md font-semibold text-[var(--kb-text)]">
                            {t('scriptStudio.shortEditor.title', {
                                section: sectionTitle || t('scriptStudio.shortEditor.sectionFallback', { count: sectionIndex + 1 }),
                            })}
                        </h2>
                        <p className="mt-0.5 text-kb-2xs text-[var(--kb-text-muted)]">
                            {splitIntro
                                ? t('scriptStudio.shortEditor.splitSummary')
                                : t('scriptStudio.shortEditor.voiceoverSummary', { seconds: SHORT_VOICEOVER_TARGET_SEC })} ·{' '}
                            <code className="font-mono">
                                {splitIntro ? t('scriptStudio.shortEditor.splitFlow') : `short ${sectionIndex + 1}.wav`}
                            </code>
                            {' · '}
                            <span className={readHint.short ? 'text-[var(--kb-warning)]' : ''}>
                                {readHint.text}
                            </span>
                        </p>
                    </div>
                    {allowAi ? <button
                        type="button"
                        onClick={() => { void runAi(); }}
                        disabled={aiLoading || !payload}
                        className="kb-focus inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[var(--kb-accent)]/40 bg-[var(--kb-accent-soft)] px-2.5 py-1.5 text-kb-xs font-medium text-[var(--kb-accent)] hover:bg-[var(--kb-accent)] hover:text-white disabled:opacity-50 transition-colors"
                    >
                        <Sparkles size={14} className={aiLoading ? 'animate-pulse' : ''} />
                        {aiLoading
                            ? t('scriptStudio.shortEditor.generating')
                            : t('scriptStudio.shortEditor.aiOptions', { count: aiOptionCount })}
                    </button> : null}
                </div>

                {aiError ? (
                    <div className="mx-5 mt-3 rounded-md border border-[var(--kb-danger)]/30 bg-[var(--kb-danger-soft)] px-3 py-2 text-kb-xs text-[var(--kb-danger)]">
                        {aiError}
                    </div>
                ) : null}

                <div className="flex min-h-[min(62vh,460px)] w-full min-w-0 flex-1 flex-row overflow-hidden">
                    {hasOptions ? (
                        <aside
                            className="flex w-[72px] shrink-0 flex-col gap-1 border-r border-[var(--kb-border-subtle)] bg-[var(--kb-surface-alt)]/50 p-1.5"
                            aria-label={t('scriptStudio.shortEditor.optionsAria')}
                        >
                            {options.map((opt, i) => {
                                const active = selectedIdx === i;
                                return (
                                    <button
                                        key={`${opt.style}-${i}`}
                                        type="button"
                                        onClick={() => pickOption(i)}
                                        className={`kb-focus rounded-md px-2 py-2 text-center text-kb-2xs font-medium leading-tight transition-colors ${
                                            active
                                                ? 'bg-[var(--kb-accent)] text-white'
                                                : 'text-[var(--kb-text-muted)] hover:bg-[var(--kb-accent-soft)] hover:text-[var(--kb-accent)]'
                                        }`}
                                    >
                                        {t('scriptStudio.shortEditor.option', { count: i + 1 })}
                                    </button>
                                );
                            })}
                        </aside>
                    ) : null}

                    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col self-stretch w-full bg-[var(--kb-surface-alt)]/30">
                        {splitIntro ? <SplitIntroEditor value={editorText} onChange={setEditorText} /> : <textarea
                            className="box-border block h-full min-h-0 w-full max-w-none flex-1 resize-none border-none bg-transparent px-5 py-3.5 text-kb-sm leading-[1.65] text-[var(--kb-text)] outline-none placeholder:text-[var(--kb-text-faint)]"
                            value={editorText}
                            onChange={(e) => setEditorText(e.target.value)}
                            placeholder={
                                hasOptions
                                    ? t('scriptStudio.shortEditor.optionPlaceholder')
                                    : t('scriptStudio.shortEditor.emptyPlaceholder', { count: aiOptionCount })
                            }
                            spellCheck={false}
                        />}
                    </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-[var(--kb-border-subtle)] px-4 py-2.5">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-md border border-[var(--kb-border)] px-3 py-1.5 text-kb-xs hover:bg-[var(--kb-accent-soft)] hover:text-[var(--kb-accent)]"
                    >
                        {t('common.cancel')}
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        className="rounded-md bg-[var(--kb-accent)] px-3 py-1.5 text-kb-xs font-medium text-white hover:opacity-90"
                    >
                        {t('scriptStudio.shortEditor.save')}
                    </button>
                </div>
            </div>
        </div>
    );
}

function SplitIntroEditor({
    value,
    onChange,
}: {
    value: string;
    onChange: (value: string) => void;
}) {
    const { t } = useTranslation();
    const lines = value.replace(/\r\n?/g, '\n').split('\n').filter((line) => line.trim());
    const opening = lines.slice(0, 2).join('\n');
    const afterIntro = lines.slice(2).join('\n');
    const join = (nextOpening: string, nextAfterIntro: string) => (
        [nextOpening.trim(), nextAfterIntro.trim()].filter(Boolean).join('\n')
    );
    return (
        <div className="grid min-h-0 flex-1 grid-rows-[auto_auto_minmax(0,1fr)] gap-2 p-3">
            <label className="grid gap-1 text-kb-2xs text-[var(--kb-text-muted)]">
                {t('scriptStudio.shortEditor.opening')}
                <textarea
                    className="min-h-16 resize-none rounded-md border border-[var(--kb-border)] bg-[var(--kb-surface)] p-2.5 text-kb-sm text-[var(--kb-text)]"
                    value={opening}
                    onChange={(event) => onChange(join(
                        event.target.value.replace(/\r\n?/g, '\n').split('\n').slice(0, 2).join('\n'),
                        afterIntro,
                    ))}
                />
            </label>
            <div className="border-l-2 border-[var(--kb-accent)] bg-[var(--kb-surface-alt)] px-2.5 py-1.5 text-kb-xs">
                {t('scriptStudio.shortEditor.fixedIntro')}
            </div>
            <label className="grid min-h-0 gap-1 text-kb-2xs text-[var(--kb-text-muted)]">
                {t('scriptStudio.shortEditor.afterIntro')}
                <textarea
                    className="min-h-0 resize-none rounded-md border border-[var(--kb-border)] bg-[var(--kb-surface)] p-2.5 text-kb-sm text-[var(--kb-text)]"
                    value={afterIntro}
                    onChange={(event) => onChange(join(opening, event.target.value))}
                />
            </label>
        </div>
    );
}
