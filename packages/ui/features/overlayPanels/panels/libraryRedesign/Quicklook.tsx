import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../libraryTopazIcons';
import { mediaType, TYPE_META, cssVars, formatSize, sizeOf, formatDate, DOC_EXTS } from './types';
import { Thumb } from './Thumb';
import type { LibraryEntry } from '@ui/features/mediaStudio/library/useCreatorLibrary';

/** Tách tên thành { base, ext } — ext gồm cả dấu chấm ('.mp4'); không có đuôi → ext rỗng. */
function splitName(name: string): { base: string; ext: string } {
  const i = name.lastIndexOf('.');
  return i > 0 ? { base: name.slice(0, i), ext: name.slice(i) } : { base: name, ext: '' };
}

export function Quicklook({
  entry,
  thumb,
  folderLabel,
  getFileUrl,
  openLabel,
  onClose,
  onOpen,
  onRename,
}: {
  entry: LibraryEntry;
  thumb?: string;
  folderLabel: string;
  getFileUrl: (path: string) => Promise<string | null>;
  openLabel?: string;
  onClose: () => void;
  onOpen: () => void;
  /** Đổi tên file thật; trả về true nếu thành công (caller cập nhật entry). */
  onRename?: (newName: string) => Promise<boolean>;
}) {
  const { t: tr, i18n } = useTranslation();
  // onClose qua ref — tránh gỡ+gắn listener theo render (key bị nuốt giữa dispatch).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [editing, setEditing] = useState(false);
  const editingRef = useRef(false);
  editingRef.current = editing;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      // Đang sửa tên → Esc thuộc về ô nhập (huỷ sửa), KHÔNG đóng xem nhanh.
      if (e.key === 'Escape' && !editingRef.current) onCloseRef.current();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  const kind = mediaType(entry);
  const meta = TYPE_META[kind];
  const typeLabel = tr({
    image: 'libraryPanel.sidebar.images',
    video: 'libraryPanel.sidebar.videos',
    audio: 'libraryPanel.sidebar.audio',
    other: 'libraryPanel.sidebar.documents',
  }[kind]);
  const { base: baseName, ext: extName } = splitName(entry.name);
  // Tài liệu/mã/html/pdf (DOC_EXTS) xem nhanh bằng iframe (html→trang, pdf→trình PDF,
  // text/code→nguồn). Đuôi lạ ngoài DOC_EXTS → chỉ icon (không có gì để render).
  const isDoc = kind === 'other' && DOC_EXTS.has(extName.toLowerCase());
  // Ảnh/video/âm thanh/tài liệu: nạp file THẬT để xem ngay (ảnh/video đúng tỉ lệ gốc, không dùng thumbnail).
  const needsPreviewUrl = kind === 'image' || kind === 'video' || kind === 'audio' || isDoc;
  const [fullUrl, setFullUrl] = useState<string | null>(null);
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  useEffect(() => {
    let alive = true;
    setFullUrl(null);
    if (needsPreviewUrl) void getFileUrl(entry.path).then((u) => { if (alive) setFullUrl(u); });
    return () => { alive = false; };
  }, [entry.path, needsPreviewUrl, getFileUrl]);

  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const startEdit = () => { setDraft(baseName); setEditing(true); };
  const submitRename = async () => {
    if (busy) return;
    const next = draft.trim();
    setEditing(false);
    if (!onRename || !next || next === baseName) return;
    setBusy(true);
    // Tháo media khỏi <video>/<audio> trước khi đổi tên → nhả handle, tránh khoá file (Windows).
    const v = mediaRef.current;
    try { if (v) { v.pause(); v.removeAttribute('src'); v.load(); } } catch { /* ignore */ }
    setFullUrl(null);
    const ok = await onRename(next);
    setBusy(false);
    if (!ok && needsPreviewUrl) {
      // Đổi tên hỏng → nạp lại media ở path cũ (entry.path không đổi).
      const u = await getFileUrl(entry.path);
      setFullUrl(u);
    }
    // ok → entry.path đổi qua parent → effect ở trên tự nạp lại media path mới.
  };

  return (
    <div className="ql-scrim" onClick={onClose}>
      <div className="ql" onClick={(e) => e.stopPropagation()}>
        <div className="ql-head">
          <span className="insp-eyebrow" style={cssVars({ '--tc': meta.color })}>
            <Icon name={meta.icon} size={13} /> {typeLabel}
          </span>
          {editing ? (
            <span className="ql-rename">
              <input
                className="ql-rename-input"
                value={draft}
                autoFocus
                spellCheck={false}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); void submitRename(); }
                  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setEditing(false); }
                }}
                onBlur={() => void submitRename()}
              />
              {extName && <span className="ql-rename-ext">{extName}</span>}
            </span>
          ) : (
            <button
              type="button"
              className="ql-name ql-name-btn"
              title={tr('libraryPanel.quicklook.rename')}
              disabled={!onRename || busy}
              onClick={startEdit}
            >
              <span className="ql-name-text">{entry.name}</span>
              {onRename && <Icon name="pen-line" size={13} />}
            </button>
          )}
          <button className="btn btn-ghost ql-close" onClick={onClose} title={tr('libraryPanel.quicklook.close')}>
            <Icon name="x" size={16} /> {tr('libraryPanel.quicklook.closeLabel')}
          </button>
        </div>
        <div className="ql-stage">
          {kind === 'image' ? (
            fullUrl
              ? <img src={fullUrl} alt={entry.name} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-lg)' }} />
              : <div className="empty-state"><p>{tr('libraryPanel.quicklook.loadingImage')}</p></div>
          ) : kind === 'video' ? (
            fullUrl
              /* autoPlay: Space = muốn XEM ngay (chuẩn macOS Quicklook), khỏi bấm play lần 2 */
              ? <video ref={(el) => { mediaRef.current = el; }} src={fullUrl} controls autoPlay style={{ maxWidth: '100%', maxHeight: '100%', background: '#000', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-lg)' }} />
              : <div className="empty-state"><p>{tr('libraryPanel.quicklook.loadingVideo')}</p></div>
          ) : kind === 'audio' ? (
            fullUrl
              ? <audio ref={(el) => { mediaRef.current = el; }} src={fullUrl} controls autoPlay style={{ width: 'min(560px, 92%)' }} />
              : <div className="empty-state"><p>{tr('libraryPanel.quicklook.loadingAudio')}</p></div>
          ) : isDoc ? (
            // html → render thành TRANG; pdf → trình PDF Chromium; text/mã → nguồn (xem nội dung).
            fullUrl
              ? <iframe title={entry.name} src={fullUrl} style={{ width: '100%', height: '100%', border: 0, background: '#fff', borderRadius: 'var(--radius-lg)' }} />
              : <div className="empty-state"><p>{tr('libraryPanel.quicklook.openingDocument')}</p></div>
          ) : (
            <Thumb entry={entry} thumb={thumb} big />
          )}
        </div>
        <div className="ql-foot">
          <div className="ql-meta">
            <span>{folderLabel}</span>
            <span className="dot-sep" />
            <span>{formatSize(sizeOf(entry))}</span>
            <span className="dot-sep" />
            <span>{formatDate(entry.mtime, i18n.language)}</span>
          </div>
          <button className="btn btn-primary" onClick={onOpen}>
            <Icon name="arrow-up-right" size={15} /> {openLabel || tr('libraryPanel.quicklook.open')}
          </button>
        </div>
      </div>
    </div>
  );
}
