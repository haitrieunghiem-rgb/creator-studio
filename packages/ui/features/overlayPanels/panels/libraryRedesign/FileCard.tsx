import React from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../libraryTopazIcons';
import { mediaType, TYPE_META, cssVars, formatSize, sizeOf, formatDate } from './types';
import type { LayoutKey } from './types';
import { Thumb } from './Thumb';
import type { LibraryEntry } from '@ui/features/mediaStudio/library/useCreatorLibrary';

export function FileCard({
  entry,
  thumb,
  layout,
  selected,
  active,
  fav,
  itemId,
  preview,
  onOpen,
  onSelect,
  onToggle,
  onContextMenu,
  onKeyDown,
}: {
  entry: LibraryEntry;
  thumb?: string;
  layout: LayoutKey;
  selected: boolean;
  active: boolean;
  fav: boolean;
  itemId?: string;
  preview?: React.ReactNode;
  onOpen: () => void;
  onSelect: (e: React.MouseEvent) => void;
  onToggle: (e: React.MouseEvent) => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void;
}) {
  const { t, i18n } = useTranslation();
  const kind = mediaType(entry);
  const meta = TYPE_META[kind];
  const typeLabel = t({
    image: 'libraryPanel.sidebar.images',
    video: 'libraryPanel.sidebar.videos',
    audio: 'libraryPanel.sidebar.audio',
    other: 'libraryPanel.sidebar.documents',
  }[kind]);
  const cardLayout = layout === 'gallery' ? 'gallery' : 'grid';
  return (
    <div
      className={'card' + (selected ? ' is-selected' : '') + (active ? ' is-active' : '')}
      data-layout={cardLayout}
      onClick={onSelect}
      onDoubleClick={onOpen}
      onContextMenu={onContextMenu}
      onKeyDown={onKeyDown}
      data-library-item={itemId}
      role="button"
      aria-label={`${typeLabel}: ${entry.name}`}
      tabIndex={0}
    >
      <div className="card-thumb">
        {preview ?? <Thumb entry={entry} thumb={thumb} />}
        <button
          className={'card-check' + (selected ? ' on' : '')}
          onClick={(e) => { e.stopPropagation(); onToggle(e); }}
          title={t('libraryPanel.file.select')}
          aria-label={t('libraryPanel.file.select')}
        >
          {selected && <Icon name="check" size={13} />}
        </button>
        {fav && (
          <span className="card-fav">
            <Icon name="star" size={14} />
          </span>
        )}
        <span className="card-typebadge" style={cssVars({ '--tc': meta.color })}>
          <Icon name={meta.icon} size={12} />
        </span>
      </div>
      <div className="card-body">
        <div className="card-name" title={entry.name}>{entry.name}</div>
        <div className="card-meta">
          <span>{formatSize(sizeOf(entry))}</span>
          <span className="dot-sep" />
          <span>{formatDate(entry.mtime, i18n.language).split(' ')[0]}</span>
        </div>
      </div>
    </div>
  );
}
