import { useEffect, useRef, useState } from 'react';
import { Icon } from '@ui/features/overlayPanels/panels/libraryTopazIcons';
import { CreatorFilePreview } from './CreatorFilePreview';
import { libraryAssetUrl, revealLibraryAsset } from './studioHost';
import type { CreatorLibraryViewItem } from './creatorLibraryViewModel';

function statusLabel(item: CreatorLibraryViewItem): string {
  if (item.catalogKind === 'source') return item.mediaKind === 'other' ? 'Tệp nguồn' : 'Nguồn media';
  if (item.catalogKind === 'generated-voice') return item.status === 'current' ? 'Giọng AI hiện tại' : 'Giọng AI lịch sử';
  return item.status === 'current' ? 'Video xuất hiện tại' : 'Video xuất lịch sử';
}

function formatBytes(value?: number): string {
  if (value === undefined) return '—';
  if (value < 1_024) return `${value} B`;
  if (value < 1_048_576) return `${(value / 1_024).toFixed(1)} KB`;
  if (value < 1_073_741_824) return `${(value / 1_048_576).toFixed(1)} MB`;
  return `${(value / 1_073_741_824).toFixed(1)} GB`;
}

function mediaLabel(item: CreatorLibraryViewItem): string {
  const labels = { image: 'Ảnh', video: 'Video', audio: 'Âm thanh', other: 'Tệp' } as const;
  const dot = item.name.lastIndexOf('.');
  const extension = dot > 0 ? item.name.slice(dot + 1).toLocaleUpperCase('vi-VN') : '';
  return extension ? `${labels[item.mediaKind]} · ${extension}` : labels[item.mediaKind];
}

export function CreatorLibraryInspector({
  item,
  onClose,
  busy,
  onQuickCut,
  onTrim,
  onOpen,
  onOpenExternal,
  onToggleFavorite,
  onRename,
  onSoftDelete,
}: {
  item: CreatorLibraryViewItem | null;
  onClose: () => void;
  busy: boolean;
  onQuickCut?: (assetId: string) => void | Promise<void>;
  onTrim?: (item: CreatorLibraryViewItem) => void;
  onOpen: (item: CreatorLibraryViewItem) => void;
  onOpenExternal?: (item: CreatorLibraryViewItem) => void | Promise<void>;
  onToggleFavorite: (path: string) => void;
  onRename?: (item: CreatorLibraryViewItem, newName: string) => Promise<void>;
  onSoftDelete?: (item: CreatorLibraryViewItem) => Promise<void>;
}) {
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [operationError, setOperationError] = useState('');
  const [operating, setOperating] = useState(false);
  const [mediaMeta, setMediaMeta] = useState<{ width?: number; height?: number; duration?: number }>({});
  useEffect(() => {
    setEditingName(false);
    setConfirmDelete(false);
    setOperationError('');
    setNewName(item?.name ?? '');
    setMediaMeta({});
  }, [item?.id, item?.name]);
  if (!item) {
    return (
      <aside className="inspector empty">
        <div className="insp-empty"><Icon name="mouse-pointer-click" size={22} /><p>Chọn tệp để xem chi tiết</p></div>
      </aside>
    );
  }
  const source = libraryAssetUrl(item.path);
  const quickCutAssetId = item.catalogKind === 'source' && item.mediaKind === 'video'
    ? item.sourceAssetId
    : undefined;
  return (
    <aside className="inspector creator-library-inspector">
      <div className="insp-head">
        <span className="insp-eyebrow">{statusLabel(item)}</span>
        <button className="ghost-btn icon-only sm" onClick={onClose} aria-label="Đóng chi tiết"><Icon name="x" size={15} /></button>
      </div>
      <div className="creator-library-inspector-media">
        {item.mediaKind === 'image' ? <img src={source} alt={item.name} onLoad={(event) => setMediaMeta({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} /> : null}
        {item.mediaKind === 'video' ? <video src={source} controls preload="metadata" onLoadedMetadata={(event) => setMediaMeta({ width: event.currentTarget.videoWidth, height: event.currentTarget.videoHeight, duration: event.currentTarget.duration })} /> : null}
        {item.mediaKind === 'audio' ? <audio src={source} controls preload="metadata" onLoadedMetadata={(event) => setMediaMeta({ duration: event.currentTarget.duration })} /> : null}
        {item.mediaKind === 'other' ? (
          <CreatorFilePreview
            item={{
              path: item.path,
              name: item.name,
              kind: 'document',
              sizeBytes: item.sizeBytes ?? 0,
              modifiedAtMs: item.createdAtMs ?? 0,
            }}
            fileUrl={source}
            mediaRef={mediaRef}
            onError={setOperationError}
          />
        ) : null}
      </div>
      <div className="insp-name" title={item.name}>{item.name}</div>
      {editingName && onRename ? (
        <form
          className="creator-library-rename"
          onSubmit={(event) => {
            event.preventDefault();
            setOperating(true);
            setOperationError('');
            void onRename(item, newName)
              .then(() => setEditingName(false))
              .catch((reason: unknown) => setOperationError(reason instanceof Error ? reason.message : String(reason)))
              .finally(() => setOperating(false));
          }}
        >
          <input aria-label="Tên tệp mới" value={newName} onChange={(event) => setNewName(event.target.value)} maxLength={160} autoFocus />
          <button className="btn btn-primary" type="submit" disabled={operating || !newName.trim()}>Lưu tên</button>
          <button className="btn btn-ghost" type="button" disabled={operating} onClick={() => setEditingName(false)}>Huỷ</button>
        </form>
      ) : null}
      <div className="creator-library-primary-actions">
        {item.mediaKind === 'video' && onTrim ? (
          <button className="btn btn-primary" disabled={busy} onClick={() => onTrim(item)}>
            <Icon name="scissors" size={16} /> Cắt video
          </button>
        ) : null}
        {quickCutAssetId && onQuickCut ? (
          <button
            className="btn btn-ghost"
            disabled={busy}
            onClick={() => void onQuickCut(quickCutAssetId)}
          >
            <Icon name="scissors" size={16} /> Chỉnh sửa trong Studio
          </button>
        ) : null}
        {item.mediaKind !== 'video' ? (
          <button className="btn btn-primary" onClick={() => onOpen(item)}>
            <Icon name={item.mediaKind === 'audio' ? 'play' : 'maximize-2'} size={16} /> {item.mediaKind === 'audio' ? 'Phát âm thanh' : 'Xem tệp'}
          </button>
        ) : null}
      </div>
      <div className="creator-library-file-actions">
        <button className="btn btn-ghost icon-only" title={item.favorite ? 'Bỏ yêu thích' : 'Yêu thích'} aria-label={item.favorite ? 'Bỏ yêu thích' : 'Yêu thích'} onClick={() => onToggleFavorite(item.path)}>
          <Icon name="star" size={16} />
        </button>
        <button className="btn btn-ghost icon-only" title="Hiện trong thư mục" aria-label="Hiện trong thư mục" onClick={() => void revealLibraryAsset(item.path)}>
          <Icon name="folder-open" size={16} />
        </button>
        {onOpenExternal ? (
          <button className="btn btn-ghost icon-only" title="Mở bằng ứng dụng mặc định" aria-label="Mở bằng ứng dụng mặc định" onClick={() => void onOpenExternal(item)}>
            <Icon name="arrow-up-right" size={16} />
          </button>
        ) : null}
        {item.catalogKind === 'source' && onRename ? (
          <button className="btn btn-ghost icon-only" title="Đổi tên" aria-label="Đổi tên" disabled={busy || operating} onClick={() => setEditingName(true)}>
            <Icon name="pen-line" size={16} />
          </button>
        ) : null}
      </div>
      {confirmDelete && onSoftDelete ? (
        <div className="creator-library-delete-confirm" role="alertdialog" aria-label="Xác nhận xoá tệp">
          <strong>Chuyển “{item.name}” vào thùng rác Library?</strong>
          <span>File sẽ rời catalog nhưng vẫn có thể lấy lại trong thư mục .creator-trash.</span>
          <div>
            <button className="btn btn-ghost" disabled={operating} onClick={() => setConfirmDelete(false)}>Huỷ</button>
            <button
              className="btn btn-primary"
              disabled={operating}
              onClick={() => {
                setOperating(true);
                setOperationError('');
                void onSoftDelete(item)
                  .catch((reason: unknown) => setOperationError(reason instanceof Error ? reason.message : String(reason)))
                  .finally(() => setOperating(false));
              }}
            >Chuyển vào thùng rác</button>
          </div>
        </div>
      ) : null}
      {operationError ? <div className="creator-library-operation-error" role="alert">{operationError}</div> : null}
      <div className="insp-meta">
        <div className="insp-row"><span>Loại</span><b>{mediaLabel(item)}</b></div>
        <div className="insp-row"><span>Kích thước</span><b>{formatBytes(item.sizeBytes)}</b></div>
        {mediaMeta.width && mediaMeta.height ? <div className="insp-row"><span>Độ phân giải</span><b>{mediaMeta.width} × {mediaMeta.height} px</b></div> : null}
        <div className="insp-row"><span>Trạng thái</span><b>{statusLabel(item)}</b></div>
        {mediaMeta.duration || item.durationSec ? <div className="insp-row"><span>Thời lượng</span><b>{(mediaMeta.duration ?? item.durationSec ?? 0).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giây</b></div> : null}
        {item.createdAtMs ? <div className="insp-row"><span>Ngày tạo</span><b>{new Date(item.createdAtMs).toLocaleString('vi-VN')}</b></div> : null}
        <div className="insp-row creator-library-path-row"><span>Đường dẫn</span><b title={item.path}>{item.path}</b></div>
      </div>
      {item.catalogKind === 'source' && onSoftDelete ? (
        <div className="insp-foot">
          <button className="link-danger creator-library-delete" disabled={busy || operating} onClick={() => setConfirmDelete(true)}>
            <Icon name="trash-2" size={14} /> Xoá khỏi Library
          </button>
        </div>
      ) : null}
    </aside>
  );
}
