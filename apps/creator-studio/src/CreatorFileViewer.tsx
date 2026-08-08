import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { convertFileSrc } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { revealItemInDir } from '@tauri-apps/plugin-opener';
import MacWindowControls from '@ui/components/MacWindowControlsBase';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderOpen,
  Image,
  Music,
  Play,
} from '@ui/icons/lucide';
import {
  startCreatorOpenIntentBridge,
  type CreatorFilesIntent,
} from './creatorOpenIntent';
import { CreatorFilePreview } from './CreatorFilePreview';
import './creatorFileViewer.css';

export function CreatorFileViewerApp() {
  const [intent, setIntent] = useState<CreatorFilesIntent | null>(null);
  const [error, setError] = useState('');
  const closeWindow = () => {
    void getCurrentWindow().close().catch(() => setError('Không đóng được cửa sổ viewer.'));
  };

  useEffect(() => {
    let cancelled = false;
    let stop: (() => void) | undefined;
    void startCreatorOpenIntentBridge((incoming) => {
      if (!cancelled && incoming.kind === 'files') setIntent(incoming);
    }).then((cleanup) => {
      if (cancelled) cleanup();
      else stop = cleanup;
    }).catch((reason) => {
      if (!cancelled) setError(reason instanceof Error ? reason.message : String(reason));
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  if (intent) return <CreatorFileViewer intent={intent} onClose={closeWindow} />;
  return (
    <section className="creator-file-viewer is-loading" aria-label="Trình xem tệp Creator Studio">
      <header className="creator-file-viewer__bar" data-tauri-drag-region="">
        <MacWindowControls
          layout="inline"
          onClose={closeWindow}
          onMinimize={() => void getCurrentWindow().minimize()}
          onMaximize={() => void getCurrentWindow().toggleMaximize()}
        />
        <div className="creator-file-viewer__title"><strong>Creator Viewer</strong></div>
      </header>
      <div className="creator-file-viewer__stage">
        <div className="creator-file-viewer__loading" role={error ? 'alert' : 'status'}>
          {error || 'Đang mở tệp…'}
        </div>
      </div>
    </section>
  );
}

export function CreatorFileViewer({ intent, onClose, onReveal }: {
  intent: CreatorFilesIntent;
  onClose: () => void;
  onReveal?: (path: string) => void | Promise<void>;
}) {
  const [index, setIndex] = useState(intent.index);
  const [error, setError] = useState('');
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const item = intent.items[index] ?? intent.items[0];
  const count = intent.items.length;
  const fileUrl = item ? convertFileSrc(item.path) : '';

  useEffect(() => {
    setIndex(Math.min(Math.max(intent.index, 0), Math.max(intent.items.length - 1, 0)));
    setError('');
  }, [intent]);

  const previous = () => {
    setIndex((current) => count ? (current - 1 + count) % count : current);
    setError('');
  };
  const next = () => {
    setIndex((current) => count ? (current + 1) % count : current);
    setError('');
  };

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowLeft' && count > 1) {
        event.preventDefault();
        previous();
      } else if (event.key === 'ArrowRight' && count > 1) {
        event.preventDefault();
        next();
      } else if (event.key === ' ' && mediaRef.current) {
        event.preventDefault();
        if (mediaRef.current.paused) void mediaRef.current.play();
        else mediaRef.current.pause();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [count, onClose]);

  if (!item) return null;
  const TypeIcon = item.kind === 'image' ? Image
    : item.kind === 'video' ? Play
      : item.kind === 'audio' ? Music
        : FileText;
  const reveal = () => {
    try {
      const operation = onReveal ? onReveal(item.path) : revealItemInDir(item.path);
      void Promise.resolve(operation).catch(() => setError('Không mở được thư mục chứa tệp.'));
    } catch {
      setError('Không mở được thư mục chứa tệp.');
    }
  };

  return createPortal(
    <section className="creator-file-viewer" aria-label="Trình xem tệp Creator Studio">
      <header className="creator-file-viewer__bar" data-tauri-drag-region="">
        <MacWindowControls
          layout="inline"
          onClose={onClose}
          onMinimize={() => void getCurrentWindow().minimize().catch(() => setError('Không thu nhỏ được cửa sổ.'))}
          onMaximize={() => void getCurrentWindow().toggleMaximize().catch(() => setError('Không đổi được kích thước cửa sổ.'))}
        />
        <div className="creator-file-viewer__title">
          <TypeIcon size={16} />
          <strong title={item.name}>{item.name}</strong>
          {count > 1 ? <span>{index + 1}/{count}</span> : null}
        </div>
        <div className="creator-file-viewer__actions">
          <button
            type="button"
            title="Hiện trong thư mục"
            aria-label="Hiện trong thư mục"
            onClick={reveal}
          >
            <FolderOpen size={16} />
          </button>
        </div>
      </header>

      <div className="creator-file-viewer__stage">
        {count > 1 ? (
          <button type="button" className="creator-file-viewer__nav is-left" aria-label="Tệp trước" onClick={previous}>
            <ChevronLeft size={24} />
          </button>
        ) : null}

        {error ? <div className="creator-file-viewer__error" role="alert">{error}</div> : (
          <div className="creator-file-viewer__content">
            <CreatorFilePreview
              item={item}
              fileUrl={fileUrl}
              mediaRef={mediaRef}
              onError={setError}
            />
          </div>
        )}

        {count > 1 ? (
          <button type="button" className="creator-file-viewer__nav is-right" aria-label="Tệp tiếp theo" onClick={next}>
            <ChevronRight size={24} />
          </button>
        ) : null}
      </div>
    </section>,
    document.body,
  );
}
