import React from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Circle, Copy, Trash2 } from '@ui/icons/lucide';

/** Pill trạng thái Hoàn thành / Nháp — dùng chung table/card. */
export const StatusBadge: React.FC<{
  done: boolean;
  doneLabel?: string;
  draftLabel?: string;
}> = ({ done, doneLabel, draftLabel }) => {
  const { t } = useTranslation();
  return (
    <span className={'qlkb-badge ' + (done ? 'done' : 'draft')}>
      <span className="dot" />
      {done
        ? (doneLabel ?? t('communityScript.status.done'))
        : (draftLabel ?? t('communityScript.status.draft'))}
    </span>
  );
};

/** Thanh tiến độ — màu accent khi xong, amber khi nháp. */
export const ProgressBar: React.FC<{ pct: number; done: boolean; className?: string }> = ({ pct, done, className }) => (
  <div className={className || 'qlkb-bar-track'}>
    <div
      className="qlkb-bar-fill"
      style={{ width: Math.max(0, Math.min(100, pct)) + '%', background: done ? 'var(--qlkb-accent)' : 'var(--qlkb-amber)' }}
    />
  </div>
);

export interface RowActionHandlers {
  onToggle?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
}

/** Cụm nút hiện khi rê chuột lên dòng/thẻ — đánh dấu xong · sao chép · xoá. */
export const RowActions: React.FC<{ done: boolean } & RowActionHandlers> = ({ done, onToggle, onDuplicate, onDelete }) => {
  const { t } = useTranslation();
  return (
    <div className="qlkb-rowact" onClick={(e) => e.stopPropagation()}>
      {onToggle ? <button
        type="button"
        title={done ? t('communityScript.actions.markDraft') : t('communityScript.actions.markDone')}
        onClick={(e) => { e.stopPropagation(); onToggle(); }}
      >
        {done ? <Circle size={15} /> : <CheckCircle2 size={15} />}
      </button> : null}
      {onDuplicate ? <button
        type="button"
        title={t('communityScript.actions.duplicate')}
        onClick={(e) => { e.stopPropagation(); onDuplicate(); }}
      >
        <Copy size={15} />
      </button> : null}
      {onDelete ? <button
        type="button"
        className="danger"
        title={t('communityScript.actions.delete')}
        onClick={(e) => { e.stopPropagation(); onDelete(); }}
      >
        <Trash2 size={15} />
      </button> : null}
    </div>
  );
};
