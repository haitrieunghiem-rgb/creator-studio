import { useEffect, useState, type MutableRefObject } from 'react';
import { Archive, FileText, Music } from '@ui/icons/lucide';
import type { CreatorFileItem } from './creatorOpenIntent';
import './creatorFilePreview.css';

const MAX_INLINE_BYTES = 2 * 1024 * 1024;
const MAX_HEX_BYTES = 256;
const WEBVIEW_IMAGE_EXTENSIONS = new Set([
  'avif', 'bmp', 'gif', 'ico', 'jpeg', 'jpg', 'png', 'svg', 'webp',
]);

type DocumentPreview =
  | { kind: 'loading' }
  | { kind: 'text'; encoding: string; text: string }
  | { kind: 'binary'; hex: string }
  | { kind: 'large' }
  | { kind: 'error' };

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLocaleLowerCase('vi-VN') : '';
}

function displayType(name: string): string {
  return extensionOf(name).toLocaleUpperCase('vi-VN') || 'FILE';
}

function looksLikeText(value: string): boolean {
  if (value.includes('\0')) return false;
  let controls = 0;
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (code < 32 && character !== '\n' && character !== '\r' && character !== '\t') controls += 1;
  }
  return controls <= Math.max(1, Math.floor(value.length * 0.01));
}

function decodeText(bytes: Uint8Array): { encoding: string; text: string } | null {
  if (bytes.length === 0) return { encoding: 'UTF-8', text: '' };
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return looksLikeText(text) ? { encoding: 'UTF-8', text } : null;
  } catch {
    return null;
  }
}

function formatHex(bytes: Uint8Array): string {
  const rows: string[] = [];
  const sample = bytes.slice(0, MAX_HEX_BYTES);
  for (let offset = 0; offset < sample.length; offset += 16) {
    const values = [...sample.slice(offset, offset + 16)]
      .map((value) => value.toString(16).padStart(2, '0').toUpperCase())
      .join(' ');
    rows.push(`${offset.toString(16).padStart(8, '0').toUpperCase()}  ${values}`);
  }
  return rows.join('\n');
}

function DocumentContent({ item, fileUrl }: { item: CreatorFileItem; fileUrl: string }) {
  const [preview, setPreview] = useState<DocumentPreview>({ kind: 'loading' });

  useEffect(() => {
    if (item.sizeBytes > MAX_INLINE_BYTES) {
      setPreview({ kind: 'large' });
      return;
    }
    let cancelled = false;
    setPreview({ kind: 'loading' });
    void fetch(fileUrl)
      .then(async (response) => {
        if (!response.ok) throw new Error('read-failed');
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.byteLength > MAX_INLINE_BYTES) return { kind: 'large' } as const;
        const decoded = decodeText(bytes);
        return decoded
          ? { kind: 'text', ...decoded } as const
          : { kind: 'binary', hex: formatHex(bytes) } as const;
      })
      .then((result) => { if (!cancelled) setPreview(result); })
      .catch(() => { if (!cancelled) setPreview({ kind: 'error' }); });
    return () => { cancelled = true; };
  }, [fileUrl, item.path, item.sizeBytes]);

  if (preview.kind === 'loading') {
    return <div className="creator-file-preview__message" role="status">Đang đọc tệp…</div>;
  }
  if (preview.kind === 'large') {
    return (
      <div className="creator-file-preview__message" data-preview-kind="binary">
        <Archive size={36} />
        <strong>Tệp lớn</strong>
        <span>Creator không nạp toàn bộ tệp lớn hơn 2 MB vào bộ nhớ.</span>
      </div>
    );
  }
  if (preview.kind === 'error') {
    return <div className="creator-file-preview__message" role="alert">Creator không đọc được byte của tệp này.</div>;
  }
  if (preview.kind === 'binary') {
    return (
      <section className="creator-file-preview" data-preview-kind="binary">
        <header><Archive size={15} /><strong>{displayType(item.name)}</strong><span>Tệp nhị phân · 256 byte đầu</span></header>
        <pre>{preview.hex || 'Tệp trống'}</pre>
      </section>
    );
  }
  return (
    <section className="creator-file-preview" data-preview-kind="text">
      <header><FileText size={15} /><strong>{displayType(item.name)}</strong><span>{preview.encoding}</span></header>
      <pre><code>{preview.text || 'Tệp trống'}</code></pre>
    </section>
  );
}

export function CreatorFilePreview({
  item,
  fileUrl,
  mediaRef,
  onError,
}: {
  item: CreatorFileItem;
  fileUrl: string;
  mediaRef: MutableRefObject<HTMLMediaElement | null>;
  onError: (message: string) => void;
}) {
  const extension = extensionOf(item.name);
  const mediaError = () => onError('Creator Studio không đọc được tệp này hoặc codec chưa được hỗ trợ.');

  if (WEBVIEW_IMAGE_EXTENSIONS.has(extension)) {
    return <img src={fileUrl} alt={item.name} onError={mediaError} />;
  }
  if (item.kind === 'video') {
    return (
      <video
        key={item.path}
        ref={(element) => { mediaRef.current = element; }}
        src={fileUrl}
        controls
        autoPlay
        playsInline
        onError={mediaError}
      />
    );
  }
  if (item.kind === 'audio') {
    return (
      <div className="creator-file-viewer__audio">
        <Music size={42} />
        <strong>{item.name}</strong>
        <audio
          key={item.path}
          ref={(element) => { mediaRef.current = element; }}
          src={fileUrl}
          controls
          autoPlay
          onError={mediaError}
        />
      </div>
    );
  }
  if (extension === 'pdf') {
    return <iframe title={item.name} src={fileUrl} onError={mediaError} />;
  }
  return <DocumentContent key={item.path} item={item} fileUrl={fileUrl} />;
}
