import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../libraryTopazIcons';
import { formatSize, sizeOf } from '../types';
import type { LibraryEntry } from '@ui/features/mediaStudio/library/useCreatorLibrary';
import { ViewerBar } from './ViewerBar';

export function MergeView({ list: initial, onClose, onDone, onMerge }: {
  list: LibraryEntry[];
  onClose: () => void;
  onDone: () => void;
  onMerge?: (paths: string[]) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [list, setList] = useState<LibraryEntry[]>(initial);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const move = (idx: number, dir: -1 | 1) => setList((cur) => {
    const n = cur.slice();
    const j = idx + dir;
    if (j < 0 || j >= n.length) return cur;
    [n[idx], n[j]] = [n[j], n[idx]];
    return n;
  });
  const remove = (idx: number) => setList((cur) => (cur.length > 2 ? cur.filter((_, i) => i !== idx) : cur));
  const submit = async () => {
    if (submitting) return;
    const api = (globalThis as any).creator;
    if (!onMerge && !api?.video?.concat) { api?.ui?.toast?.(t('libraryPanel.viewer.bridgeUnavailable'), 'error'); return; }
    setSubmitting(true);
    setError('');
    try {
      if (onMerge) {
        await onMerge(list.map((video) => video.path));
        onDone();
        return;
      }
      const r = await api.video.concat(list.map((v) => v.path));
      if (r?.jobId) { api?.ui?.toast?.(t('libraryPanel.viewer.mergeSubmitted', { count: list.length }), 'success'); onDone(); }
      else api?.ui?.toast?.(r?.error || t('libraryPanel.viewer.mergeJobFailed'), 'error');
    } catch (e: unknown) {
      const message = e instanceof Error
        ? e.message
        : typeof e === 'string' && e.trim() ? e : t('libraryPanel.viewer.mergeFailed');
      setError(message);
      api?.ui?.toast?.(message, 'error');
    } finally { setSubmitting(false); }
  };
  const iconBtn = (disabled: boolean): React.CSSProperties => ({ opacity: disabled ? 0.3 : 1, cursor: disabled ? 'default' : 'pointer' });
  return (
    <div className="viewer">
      <ViewerBar file={list[0]}>
        <button className="btn btn-ghost" onClick={onClose}>{t('libraryPanel.viewer.cancel')}</button>
        <button className="btn btn-primary" onClick={submit} disabled={submitting || list.length < 2}>
          <Icon name="folder-symlink" size={16} /> {t(submitting ? 'libraryPanel.viewer.merging' : 'libraryPanel.viewer.merge')}
        </button>
      </ViewerBar>
      <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 760, width: '100%', margin: '0 auto' }}>
        {list.map((v, idx) => (
          <div key={v.path} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 10, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 600, color: 'var(--accent)', flex: 'none', minWidth: 18 }}>{idx + 1}</span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--fg1)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{v.name}</div>
              <div style={{ fontSize: 11.5, color: 'var(--fg3)', fontFamily: 'var(--font-mono)' }}>{formatSize(sizeOf(v))}</div>
            </div>
            <div style={{ display: 'flex', gap: 6, flex: 'none' }}>
              <button className="ghost-btn icon-only sm" onClick={() => move(idx, -1)} disabled={idx === 0} style={iconBtn(idx === 0)} title={t('libraryPanel.viewer.up')} aria-label={t('libraryPanel.viewer.up')}><Icon name="chevron-down" size={14} style={{ transform: 'rotate(180deg)' }} /></button>
              <button className="ghost-btn icon-only sm" onClick={() => move(idx, 1)} disabled={idx === list.length - 1} style={iconBtn(idx === list.length - 1)} title={t('libraryPanel.viewer.down')} aria-label={t('libraryPanel.viewer.down')}><Icon name="chevron-down" size={14} /></button>
              <button className="ghost-btn icon-only sm" onClick={() => remove(idx)} disabled={list.length <= 2} style={iconBtn(list.length <= 2)} title={t('libraryPanel.viewer.remove')} aria-label={t('libraryPanel.viewer.remove')}><Icon name="x" size={14} /></button>
            </div>
          </div>
        ))}
        {error ? <div role="alert" style={{ fontSize: 12, color: 'var(--danger)', marginTop: 4 }}>{error}</div> : null}
        <div style={{ fontSize: 12, color: 'var(--fg3)', marginTop: 4 }}>{t('libraryPanel.viewer.mergeHint')}</div>
      </div>
    </div>
  );
}
