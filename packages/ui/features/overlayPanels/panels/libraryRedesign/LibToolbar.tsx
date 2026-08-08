import React, { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../libraryTopazIcons';
import type { SortKey, LayoutKey, LibIconName } from './types';
import { LibAnchoredPopover } from './LibAnchoredPopover';

export function LibToolbar({
  query,
  setQuery,
  sort,
  setSort,
  layout,
  setLayout,
  onRefresh,
  refreshDisabled = false,
  inspectorOpen,
  onToggleInspector,
  theme,
  tweaks,
  setTweak,
  extraControls,
  leadingControls,
  showInspectorToggle = true,
  address,
}: {
  query: string;
  setQuery: (v: string) => void;
  sort: SortKey;
  setSort: (s: SortKey) => void;
  layout: LayoutKey;
  setLayout: (l: LayoutKey) => void;
  onRefresh: () => void;
  refreshDisabled?: boolean;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  theme: 'dark' | 'light';
  tweaks: { accent: string; cols: number; radius: number };
  setTweak: (patch: Partial<{ accent: string; cols: number; radius: number }>) => void;
  extraControls?: React.ReactNode;
  leadingControls?: React.ReactNode;
  showInspectorToggle?: boolean;
  address?: string;
}) {
  const { t } = useTranslation();
  const [sortOpen, setSortOpen] = useState(false);
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [tweakOpen, setTweakOpen] = useState(false);
  const sortBtnRef = useRef<HTMLButtonElement>(null);
  const layoutBtnRef = useRef<HTMLButtonElement>(null);
  const tweakBtnRef = useRef<HTMLButtonElement>(null);
  const SORTS: { value: SortKey; label: string }[] = [
    { value: 'date', label: t('libraryPanel.toolbar.sortNewest') },
    { value: 'name', label: t('libraryPanel.toolbar.sortName') },
    { value: 'size', label: t('libraryPanel.toolbar.sortSize') },
    { value: 'type', label: t('libraryPanel.toolbar.sortType') },
  ];
  const LAYOUTS: { value: LayoutKey; icon: LibIconName; title: string }[] = [
    { value: 'grouped', icon: 'rows-3', title: t('libraryPanel.toolbar.layoutGrouped') },
    { value: 'grid', icon: 'layout-grid', title: t('libraryPanel.toolbar.layoutGrid') },
    { value: 'gallery', icon: 'gallery-horizontal-end', title: t('libraryPanel.toolbar.layoutGallery') },
  ];
  const trailControls = (
    <>
      {extraControls}
      <div className="sort-wrap">
        <button
          ref={sortBtnRef}
          type="button"
          className="ghost-btn icon-only"
          title={t('libraryPanel.toolbar.sort', { value: SORTS.find((s) => s.value === sort)?.label })}
          onClick={() => { setLayoutOpen(false); setTweakOpen(false); setSortOpen((v) => !v); }}
        >
          <Icon name="arrow-up-down" size={16} />
        </button>
        <LibAnchoredPopover open={sortOpen} onClose={() => setSortOpen(false)} anchorRef={sortBtnRef} theme={theme}>
          {SORTS.map((s) => (
            <button
              key={s.value}
              type="button"
              className={'pop-item' + (sort === s.value ? ' on' : '')}
              onClick={() => { setSort(s.value); setSortOpen(false); }}
            >
              <span>{s.label}</span>
              {sort === s.value && <Icon name="check" size={15} />}
            </button>
          ))}
        </LibAnchoredPopover>
      </div>

      <div className="sort-wrap">
        <button
          ref={layoutBtnRef}
          type="button"
          className="ghost-btn icon-only"
          title={t('libraryPanel.toolbar.layout', { value: LAYOUTS.find((l) => l.value === layout)?.title })}
          onClick={() => { setSortOpen(false); setTweakOpen(false); setLayoutOpen((v) => !v); }}
        >
          <Icon name={LAYOUTS.find((l) => l.value === layout)?.icon ?? 'layout-grid'} size={16} />
        </button>
        <LibAnchoredPopover open={layoutOpen} onClose={() => setLayoutOpen(false)} anchorRef={layoutBtnRef} theme={theme}>
          {LAYOUTS.map((o) => (
            <button
              key={o.value}
              type="button"
              className={'pop-item' + (layout === o.value ? ' on' : '')}
              onClick={() => { setLayout(o.value); setLayoutOpen(false); }}
            >
              <span>{o.title}</span>
              {layout === o.value && <Icon name="check" size={15} />}
            </button>
          ))}
        </LibAnchoredPopover>
      </div>

      <div className="sort-wrap">
        <button
          ref={tweakBtnRef}
          type="button"
          className="ghost-btn icon-only"
          title={t('libraryPanel.toolbar.displayOptions')}
          onClick={() => { setSortOpen(false); setLayoutOpen(false); setTweakOpen((v) => !v); }}
        >
          <Icon name="sliders-horizontal" size={16} />
        </button>
        <LibAnchoredPopover
          open={tweakOpen}
          onClose={() => setTweakOpen(false)}
          anchorRef={tweakBtnRef}
          theme={theme}
          style={{ minWidth: 230, padding: 14 }}
        >
          {/* Màu nhấn theo Cài đặt app (V2 12/06) — bỏ picker accent riêng của Thư viện */}
          <div className="slider-row">
            <div className="slider-head"><span>{t('libraryPanel.toolbar.columns')}</span><b>{tweaks.cols}</b></div>
            <input type="range" min={3} max={7} step={1} value={tweaks.cols} onChange={(e) => setTweak({ cols: +e.target.value })} />
          </div>
          <div className="slider-row" style={{ marginBottom: 0 }}>
            <div className="slider-head"><span>{t('libraryPanel.toolbar.cardRadius')}</span><b>{tweaks.radius}px</b></div>
            <input type="range" min={0} max={22} step={1} value={tweaks.radius} onChange={(e) => setTweak({ radius: +e.target.value })} />
          </div>
        </LibAnchoredPopover>
      </div>
      <button
        type="button"
        className="ghost-btn icon-only"
        disabled={refreshDisabled}
        onClick={onRefresh}
        title={t('libraryPanel.toolbar.refresh')}
      >
        <Icon name="refresh-cw" size={16} />
      </button>
    </>
  );

  return (
    <div className="libbar">
      <div className="libbar-primary kg-chrome-toolbar-row">
        <div className="libbar-search-zone">
          {leadingControls}
          {address ? (
            <div className="libbar-search libbar-path" aria-label={t('libraryPanel.toolbar.address')} title={address}>
              <span>{address}</span>
            </div>
          ) : (
            <div className="libbar-search">
              <Icon name="search" size={14} color="var(--fg3)" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('libraryPanel.toolbar.search')} />
              {query && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setQuery('')}
                  title={t('libraryPanel.toolbar.clearSearch')}
                  aria-label={t('libraryPanel.toolbar.clearSearch')}
                >
                  <Icon name="x" size={13} />
                </button>
              )}
            </div>
          )}
        </div>
        {!inspectorOpen && <div className="libbar-trail">{trailControls}</div>}
      </div>
      <div className={'libbar-insp-rail' + (inspectorOpen ? ' is-open' : '')}>
        {inspectorOpen && <div className="libbar-trail">{trailControls}</div>}
        {showInspectorToggle ? (
          <button
            type="button"
            className={'ghost-btn icon-only insp-rail-toggle' + (inspectorOpen ? ' is-on' : '')}
            onClick={onToggleInspector}
            title={t(inspectorOpen ? 'libraryPanel.toolbar.hideInspector' : 'libraryPanel.toolbar.showInspector')}
            aria-label={t(inspectorOpen ? 'libraryPanel.toolbar.hideInspector' : 'libraryPanel.toolbar.showInspector')}
            aria-pressed={inspectorOpen}
          >
            <Icon name="panel-right-open" size={16} />
          </button>
        ) : null}
      </div>
    </div>
  );
}
