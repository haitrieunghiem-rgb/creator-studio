import React from 'react';
import { Icon } from '../libraryTopazIcons';
import { mediaType, TYPE_META, cssVars } from './types';
import type { LibraryEntry } from '@ui/features/mediaStudio/library/useCreatorLibrary';

export function Thumb({ entry, thumb, big }: { entry: LibraryEntry; thumb?: string; big?: boolean }) {
  const t = mediaType(entry);
  const meta = TYPE_META[t];
  return (
    <div className="thumb-art" data-kind={t}>
      {thumb ? (
        <img
          src={thumb}
          alt=""
          draggable={false}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
        />
      ) : (
        <div
          className="fx fx-blank"
          style={{
            alignItems: 'center',
            justifyContent: 'center',
            background: `color-mix(in srgb, ${meta.color} 12%, var(--surface-2))`,
            color: meta.color,
          }}
        >
          <Icon name={meta.icon} size={big ? 40 : 26} />
        </div>
      )}
      {t === 'video' && (
        <span className="thumb-play">
          <Icon name="play" size={big ? 26 : 16} />
        </span>
      )}
    </div>
  );
}
