import React from 'react';
import { useTranslation } from 'react-i18next';
import { StatusBadge, ProgressBar, RowActions, type RowActionHandlers } from './scriptListBits';
import { fmtNum, fmtDurSec, relDate, type ScriptCard, type ScriptSortKey, type SortDir } from './scriptListModel';

interface ViewProps {
  items: ScriptCard[];
  onOpen: (id: string) => void;
  actionsFor: (id: string) => RowActionHandlers;
  isSelected?: (id: string) => boolean;
  statusLabels?: { done: string; draft: string };
}

const idxLabel = (i: number) => String(i + 1).padStart(2, '0');

const rowKeyOpen = (e: React.KeyboardEvent, open: () => void) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
};

/** Bảng — cột Tên / Cảnh / Chữ / Thời lượng / Trạng thái / Cập nhật, header sort được. */
export const TableView: React.FC<ViewProps & {
  sortKey: ScriptSortKey; sortDir: SortDir; onSort: (k: ScriptSortKey) => void;
}> = React.memo(({ items, onOpen, actionsFor, isSelected, statusLabels, sortKey, sortDir, onSort }) => {
  const { t, i18n } = useTranslation();
  const arr = (k: ScriptSortKey) => (sortKey !== k ? '' : sortDir === 'asc' ? '↑' : '↓');
  return (
    <div>
      <div className="qlkb-th">
        <div className="s" onClick={() => onSort('title')}>{t('communityScript.table.name')}<span className="arr">{arr('title')}</span></div>
        <div className="s r" onClick={() => onSort('scenes')}>{t('communityScript.table.scenes')}<span className="arr">{arr('scenes')}</span></div>
        <div className="s r" onClick={() => onSort('words')}>{t('communityScript.table.words')}<span className="arr">{arr('words')}</span></div>
        <div className="s r" onClick={() => onSort('dur')}>{t('communityScript.table.duration')}<span className="arr">{arr('dur')}</span></div>
        <div className="c">{t('communityScript.table.status')}</div>
        <div className="s r" onClick={() => onSort('updated')}>{t('communityScript.table.updated')}<span className="arr">{arr('updated')}</span></div>
      </div>
      {items.map((it, i) => (
        <div
          key={it.id}
          className={`qlkb-tr${isSelected?.(it.id) ? ' sel' : ''}`}
          data-script-project-id={it.id}
          onClick={() => onOpen(it.id)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => rowKeyOpen(e, () => onOpen(it.id))}
        >
          <div className="qlkb-tr-name">
            <span className="qlkb-idx">{idxLabel(i)}</span>
            <div style={{ minWidth: 0 }}>
              <div className="qlkb-title">{it.title}</div>
              <div className="qlkb-sub">{it.preview || t('communityScript.emptyPreview')}</div>
            </div>
          </div>
          <div className="qlkb-num">{it.scenes}</div>
          <div className="qlkb-num">{fmtNum(it.words, i18n.language)}</div>
          <div className="qlkb-num dim">{fmtDurSec(it.durSec, i18n.language)}</div>
          <div className="qlkb-cellc">
            <StatusBadge
              done={it.completed}
              doneLabel={statusLabels?.done ?? t('communityScript.status.done')}
              draftLabel={statusLabels?.draft ?? t('communityScript.status.draft')}
            />
          </div>
          <div className="qlkb-date">{relDate(it.updatedAt, Date.now(), i18n.language)}</div>
          <RowActions done={it.completed} {...actionsFor(it.id)} />
        </div>
      ))}
    </div>
  );
});
TableView.displayName = 'TableView';

/** Thẻ — mỗi kịch bản 1 card, có chips + tiến độ bên phải. */
export const CardView: React.FC<ViewProps> = React.memo(({ items, onOpen, actionsFor, isSelected, statusLabels }) => {
  const { t, i18n } = useTranslation();
  return (
    <div className="qlkb-cards">
      {items.map((it, i) => (
      <div
        key={it.id}
        className={`qlkb-card${isSelected?.(it.id) ? ' sel' : ''}`}
        data-script-project-id={it.id}
        onClick={() => onOpen(it.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => rowKeyOpen(e, () => onOpen(it.id))}
      >
        <div className="qlkb-card-row">
          <div className="qlkb-card-idx">{idxLabel(i)}</div>
          <div className="qlkb-card-main">
            <div className="qlkb-card-head">
              <span className="qlkb-card-title">{it.title}</span>
              <StatusBadge
                done={it.completed}
                doneLabel={statusLabels?.done ?? t('communityScript.status.done')}
                draftLabel={statusLabels?.draft ?? t('communityScript.status.draft')}
              />
            </div>
            <div className="qlkb-card-meta">
              {it.preview ? it.preview.slice(0, 88) : t('communityScript.noContent')} ·{' '}
              {t('communityScript.updatedAt', { date: relDate(it.updatedAt, Date.now(), i18n.language) })}
            </div>
            <div className="qlkb-chips">
              <span className="qlkb-chip">{t('communityScript.table.scenes')} <b>{it.scenes}</b></span>
              <span className="qlkb-chip">{t('communityScript.table.words')} <b>{fmtNum(it.words, i18n.language)}</b></span>
              <span className="qlkb-chip">{t('communityScript.table.duration')} <b>{fmtDurSec(it.durSec, i18n.language)}</b></span>
            </div>
          </div>
          <div className="qlkb-card-prog">
            <div className="v">{it.progress}%</div>
            <ProgressBar pct={it.progress} done={it.completed} />
            <div className="lbl">{t('communityScript.progress')}</div>
          </div>
        </div>
        <RowActions done={it.completed} {...actionsFor(it.id)} />
      </div>
      ))}
    </div>
  );
});
CardView.displayName = 'CardView';

/** Gọn — bảng mono dày đặc, 1 dòng / kịch bản. */
export const CompactView: React.FC<ViewProps> = React.memo(({ items, onOpen, actionsFor, isSelected, statusLabels }) => {
  const { t, i18n } = useTranslation();
  return (
    <div className="qlkb-compact">
      {items.map((it, i) => (
      <div
        key={it.id}
        className={`qlkb-cr${isSelected?.(it.id) ? ' sel' : ''}`}
        data-script-project-id={it.id}
        onClick={() => onOpen(it.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => rowKeyOpen(e, () => onOpen(it.id))}
      >
        <span className="i">{idxLabel(i)}</span>
        <span className="t">{it.title}</span>
        <span className="r">{t('communityScript.compactScenes', { count: it.scenes })}</span>
        <span className="r">{fmtNum(it.words, i18n.language)}</span>
        <span className="r">{fmtDurSec(it.durSec, i18n.language)}</span>
        <span className="st">
          <span className="d" style={{ background: it.completed ? 'var(--qlkb-accent)' : 'var(--qlkb-amber)' }} />
          <span style={{ color: it.completed ? 'var(--qlkb-accent)' : 'var(--qlkb-amber)' }}>
            {it.completed
              ? (statusLabels?.done ?? t('communityScript.status.done'))
              : (statusLabels?.draft ?? t('communityScript.status.draft'))}
          </span>
        </span>
        <span className="r qlkb-cr-date">{relDate(it.updatedAt, Date.now(), i18n.language)}</span>
        <RowActions done={it.completed} {...actionsFor(it.id)} />
      </div>
      ))}
    </div>
  );
});
CompactView.displayName = 'CompactView';
