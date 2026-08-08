import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MoreVertical, Plus } from '@ui/icons/lucide';
import { ContextMenu, useContextMenu, type ContextMenuItem } from '@ui/components/contextMenu';
import { fmtDur, estimateDurSec, type Scene } from './sceneModel';
import './studioOutlineControls.css';

interface Props {
  allowShortScript?: boolean;
  scenes: Scene[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onAdd: (title: string) => void;
  totalDur: number;
  totalWords: number;
  target: number;
  sectionHasShort: boolean[];
  onEditShortScript: (index: number) => void;
  onDelete: (id: string) => void;
  allowSectionManagement?: boolean;
  onRename: (id: string, title: string) => void;
  onMove: (id: string, targetIndex: number) => void;
  onDuplicate?: (id: string) => void;
}

const StudioOutline: React.FC<Props> = ({
  scenes, activeId, onSelect, onAdd, totalDur, totalWords, target, sectionHasShort, onEditShortScript, onDelete,
  onRename, onMove, onDuplicate,
  allowShortScript = true,
  allowSectionManagement = false,
}) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const [renameState, setRenameState] = useState<{ id: string; title: string } | null>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const sectionMenu = useContextMenu();

  useEffect(() => {
    if (!renameState) return;
    renameInputRef.current?.focus({ preventScroll: true });
    renameInputRef.current?.select();
  }, [renameState]);

  useEffect(() => {
    if (renameState && !scenes.some((scene) => scene.id === renameState.id)) setRenameState(null);
  }, [renameState, scenes]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = draft.trim();
    if (!v) return;
    onAdd(v);
    setDraft('');
  };
  const pct = target > 0 ? Math.min(100, Math.round((totalWords / target) * 100)) : 0;

  const beginRename = useCallback((id: string, title: string) => {
    setRenameState({ id, title });
  }, []);

  const sectionMenuItems = useCallback((index: number, scene: Scene): ContextMenuItem[] => {
    const items: ContextMenuItem[] = [];
    if (allowSectionManagement) {
      items.push(
        { label: t('scriptStudio.outline.rename'), shortcut: 'F2', onClick: () => beginRename(scene.id, scene.title) },
        ...(onDuplicate ? [{ label: t('scriptStudio.outline.duplicate'), onClick: () => onDuplicate(scene.id) } satisfies ContextMenuItem] : []),
        { separator: true },
        { label: t('scriptStudio.outline.moveUp'), shortcut: 'Alt+↑', disabled: index === 0, onClick: () => onMove(scene.id, index - 1) },
        { label: t('scriptStudio.outline.moveDown'), shortcut: 'Alt+↓', disabled: index === scenes.length - 1, onClick: () => onMove(scene.id, index + 1) },
        { separator: true },
      );
    }
    if (allowShortScript) items.push({ label: t('scriptStudio.outline.short'), onClick: () => onEditShortScript(index) });
    items.push({ label: t('scriptStudio.outline.delete'), danger: true, onClick: () => onDelete(scene.id) });
    return items;
  }, [allowSectionManagement, allowShortScript, beginRename, onDelete, onDuplicate, onEditShortScript, onMove, scenes.length, t]);

  const openSectionMenu = useCallback((e: React.MouseEvent, index: number, scene: Scene) => {
    e.preventDefault();
    e.stopPropagation();
    sectionMenu.open(e.clientX, e.clientY, sectionMenuItems(index, scene));
  }, [sectionMenu, sectionMenuItems]);

  const openSectionMenuFromButton = useCallback((e: React.MouseEvent, index: number, scene: Scene) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    sectionMenu.open(rect.right, rect.bottom + 4, sectionMenuItems(index, scene));
  }, [sectionMenu, sectionMenuItems]);

  const commitRename = useCallback(() => {
    if (!renameState) return;
    const title = renameState.title.trim();
    const current = scenes.find((scene) => scene.id === renameState.id);
    if (title && current && title !== current.title) onRename(renameState.id, title);
    setRenameState(null);
  }, [onRename, renameState, scenes]);

  return (
    <aside className="outline">
      <div className="outline-head">
        <span className="lbl">{t('scriptStudio.outline.title')}</span>
        <span className="count">{scenes.length}</span>
      </div>
      <div className="outline-list">
        {scenes.map((s, i) => {
          const kindCls = s.kind === 'hook' ? ' hook' : s.kind === 'end' ? ' end' : '';
          if (renameState?.id === s.id) {
            return (
              <form
                key={s.id}
                className="sec sec-edit"
                onSubmit={(event) => { event.preventDefault(); commitRename(); }}
              >
                <span className="sec-num">{i + 1}</span>
                <input
                  ref={renameInputRef}
                  aria-label={t('scriptStudio.outline.nameAria', { count: i + 1 })}
                  value={renameState.title}
                  maxLength={512}
                  onChange={(event) => setRenameState({ id: s.id, title: event.target.value })}
                  onBlur={commitRename}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      event.preventDefault();
                      setRenameState(null);
                    }
                  }}
                />
              </form>
            );
          }
          return (
            <div key={s.id} className="sec-row">
              <button
                type="button"
                className={'sec' + (s.id === activeId ? ' is-active' : '')}
                onClick={() => onSelect(s.id)}
                onDoubleClick={() => { if (allowSectionManagement) beginRename(s.id, s.title); }}
                onContextMenu={(e) => openSectionMenu(e, i, s)}
                onKeyDown={(event) => {
                  if (!allowSectionManagement) return;
                  if (event.key === 'F2') {
                    event.preventDefault();
                    beginRename(s.id, s.title);
                  } else if (event.altKey && event.key === 'ArrowUp' && i > 0) {
                    event.preventDefault();
                    onMove(s.id, i - 1);
                  } else if (event.altKey && event.key === 'ArrowDown' && i < scenes.length - 1) {
                    event.preventDefault();
                    onMove(s.id, i + 1);
                  }
                }}
                aria-keyshortcuts={allowSectionManagement ? 'F2 Alt+ArrowUp Alt+ArrowDown' : undefined}
              >
                <span className="sec-num">{i + 1}</span>
                <span className="sec-body">
                  <span className="sec-title">{s.title?.trim() || t('scriptStudio.outline.untitled')}</span>
                  <span className="sec-meta">
                    <span className={'sec-kind' + kindCls}>{t(`scriptStudio.outline.kind.${s.kind}`)}</span>
                    <span>·</span>
                    <span className="sec-dur">{fmtDur(estimateDurSec(s.narrationHtml))}</span>
                    {sectionHasShort[i] ? <span className="sec-dot" title={t('scriptStudio.outline.shortReady')} /> : null}
                  </span>
                </span>
              </button>
              {allowSectionManagement ? (
                <button
                  type="button"
                  className="sec-more"
                  aria-label={t('scriptStudio.outline.toolsAria', { count: i + 1, title: s.title?.trim() || t('scriptStudio.outline.untitled') })}
                  aria-haspopup="menu"
                  title={t('scriptStudio.outline.manageTitle')}
                  onClick={(event) => openSectionMenuFromButton(event, i, s)}
                >
                  <MoreVertical size={15} />
                </button>
              ) : null}
            </div>
          );
        })}
        <form className="add-part" onSubmit={submit}>
          <Plus size={16} />
          <input
            value={draft}
            placeholder={t('scriptStudio.outline.addPlaceholder')}
            onChange={(e) => setDraft(e.target.value)}
          />
        </form>
      </div>
      <div className="outline-foot">
        <div className="stat-row">
          <span className="k">{t('scriptStudio.outline.duration')}</span>
          <span className="v">{fmtDur(totalDur)}</span>
        </div>
        <div className="stat-row">
          <span className="k">{t('scriptStudio.outline.wordTarget', { percent: pct })}</span>
          <span className="v">{totalWords}</span>
        </div>
        <div className="meter"><span style={{ width: `${pct}%` }} /></div>
      </div>
      <ContextMenu state={sectionMenu.state} onClose={sectionMenu.close} />
    </aside>
  );
};

export default StudioOutline;
