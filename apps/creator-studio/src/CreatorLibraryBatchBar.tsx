import { useEffect, useState } from 'react';
import { Icon } from '@ui/features/overlayPanels/panels/libraryTopazIcons';

export function CreatorLibraryBatchBar({
  count,
  selectionKey,
  canConcat,
  canCollage,
  canTrash,
  busy,
  onConcat,
  onCollage,
  onFavorite,
  onTrash,
  onClear,
}: {
  count: number;
  selectionKey: string;
  canConcat: boolean;
  canCollage: boolean;
  canTrash: boolean;
  busy: boolean;
  onConcat: () => void;
  onCollage: () => void;
  onFavorite: () => void;
  onTrash: () => void;
  onClear: () => void;
}) {
  const [confirmingTrash, setConfirmingTrash] = useState(false);
  useEffect(() => setConfirmingTrash(false), [selectionKey]);
  if (count < 2) return null;

  return (
    <div className="creator-library-batch-bar" role="toolbar" aria-label="Thao tác nhiều media">
      {confirmingTrash ? (
        <>
          <span>Chuyển {count} mục vào thùng rác Library?</span>
          <button className="btn btn-ghost" disabled={busy} onClick={() => setConfirmingTrash(false)}>Huỷ</button>
          <button className="btn btn-primary" disabled={busy} onClick={onTrash}>
            <Icon name="trash-2" size={15} /> Xác nhận
          </button>
        </>
      ) : (
        <>
          <span>{count} mục đã chọn <small>Ctrl+click để chọn thêm</small></span>
          <button className="btn btn-ghost" disabled={!canConcat || busy} onClick={onConcat}>
            <Icon name="video" size={15} /> Ghép video
          </button>
          <button className="btn btn-ghost" disabled={!canCollage || busy} onClick={onCollage}>
            <Icon name="gallery-horizontal-end" size={15} /> Tạo collage
          </button>
          <button className="btn btn-ghost" disabled={busy} onClick={onFavorite}>
            <Icon name="star" size={15} /> Yêu thích
          </button>
          <button className="btn btn-ghost" disabled={!canTrash || busy} onClick={() => setConfirmingTrash(true)}>
            <Icon name="trash-2" size={15} /> Xoá
          </button>
          <button className="ghost-btn icon-only sm" disabled={busy} aria-label="Bỏ chọn tất cả" onClick={onClear}>
            <Icon name="x" size={14} />
          </button>
        </>
      )}
    </div>
  );
}
