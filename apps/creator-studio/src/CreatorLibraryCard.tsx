import { useEffect, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react';
import { Icon } from '@ui/features/overlayPanels/panels/libraryTopazIcons';
import { FileCard } from '@ui/features/overlayPanels/panels/libraryRedesign/FileCard';
import {
  mediaType,
  TYPE_META,
} from '@ui/features/overlayPanels/panels/libraryRedesign/types';
import type { LibraryEntry } from '@ui/features/mediaStudio/library/useCreatorLibrary';
import { libraryAssetUrl } from './studioHost';
import { readCreatorLibraryImage } from './libraryEditorHost';
import type { CreatorLibraryViewItem } from './creatorLibraryViewModel';
import { TimelineThumbnailCache } from '@v3/services/timeline-thumbnail-cache/service';

const creatorLibraryThumbnailCache = new TimelineThumbnailCache(256);

function toLibraryEntry(item: CreatorLibraryViewItem): LibraryEntry {
  return {
    path: item.path,
    name: item.name,
    ext: item.name.includes('.') ? `.${item.name.split('.').pop()}` : '',
    size: item.sizeBytes,
    sizeBytes: item.sizeBytes,
    mtime: item.createdAtMs,
    isImage: item.mediaKind === 'image',
    isVideo: item.mediaKind === 'video',
  };
}

export function CreatorLibraryCard({
  item,
  selected,
  style,
  libraryRoot,
  onSelect,
  onOpen,
  onContextMenu,
}: {
  item: CreatorLibraryViewItem;
  selected: boolean;
  style?: CSSProperties;
  libraryRoot: string;
  onSelect: (additive: boolean, range: boolean) => void;
  onOpen: () => void;
  onContextMenu: (event: MouseEvent) => void;
}) {
  const entry = toLibraryEntry(item);
  const meta = TYPE_META[mediaType(entry)];
  const isPsd = item.mediaKind === 'image' && item.name.toLocaleLowerCase('vi-VN').endsWith('.psd');
  const [psdSource, setPsdSource] = useState('');
  const [videoThumbnail, setVideoThumbnail] = useState('');
  useEffect(() => {
    if (!isPsd) { setPsdSource(''); return undefined; }
    let active = true;
    void readCreatorLibraryImage(item.path, libraryRoot)
      .then((source) => { if (active) setPsdSource(source); })
      .catch(() => { if (active) setPsdSource(''); });
    return () => { active = false; };
  }, [isPsd, item.path, libraryRoot]);
  const source = isPsd ? psdSource : item.mediaKind === 'image' || item.mediaKind === 'video'
    ? libraryAssetUrl(item.path)
    : '';
  useEffect(() => {
    setVideoThumbnail('');
    if (item.mediaKind !== 'video' || !source) return undefined;
    let active = true;
    void creatorLibraryThumbnailCache.get({
      sourceKey: `${item.path}:${item.sizeBytes ?? 0}`,
      url: source,
    }).then((thumbnail) => {
      if (active) setVideoThumbnail(thumbnail);
    }).catch(() => {
      if (active) setVideoThumbnail('');
    });
    return () => { active = false; };
  }, [item.mediaKind, item.path, item.sizeBytes, source]);
  const activate = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onSelect(false, false);
  };

  const preview = (
    <div className="thumb-art" data-kind={item.mediaKind}>
      {item.mediaKind === 'image' && source ? (
            <img className="creator-library-media" src={source} alt="" draggable={false} loading="lazy" />
          ) : item.mediaKind === 'video' && videoThumbnail ? (
            <img className="creator-library-media" src={videoThumbnail} alt="" draggable={false} />
        ) : (
          <span className="creator-library-placeholder" style={{ color: meta.color }}>
            <Icon name={meta.icon} size={30} />
            {isPsd ? <small>PSD</small> : null}
          </span>
        )}
      {item.mediaKind === 'video' && <span className="thumb-play"><Icon name="play" size={16} /></span>}
    </div>
  );

  return (
    <div style={style} className="creator-library-cell">
      <FileCard
        entry={entry}
        layout="gallery"
        selected={selected}
        active={selected}
        fav={item.favorite}
        itemId={item.id}
        preview={preview}
        onOpen={onOpen}
        onSelect={(event) => onSelect(event.ctrlKey || event.metaKey, event.shiftKey)}
        onToggle={() => onSelect(true, false)}
        onContextMenu={onContextMenu}
        onKeyDown={activate}
      />
    </div>
  );
}
