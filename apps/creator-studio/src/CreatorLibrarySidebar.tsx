import { Icon, type LibIconName } from '@ui/features/overlayPanels/panels/libraryTopazIcons';
import {
  type CreatorLibraryCounts,
  type CreatorLibraryFilter,
  type CreatorLibraryViewItem,
} from './creatorLibraryViewModel';

const FILTERS: Array<{
  id: CreatorLibraryFilter;
  label: string;
  icon: LibIconName;
}> = [
  { id: 'all', label: 'Tất cả', icon: 'layers' },
  { id: 'favorite', label: 'Yêu thích', icon: 'star' },
  { id: 'recent', label: 'Gần đây', icon: 'clock' },
  { id: 'image', label: 'Ảnh', icon: 'image' },
  { id: 'video', label: 'Video', icon: 'video' },
  { id: 'audio', label: 'Âm thanh', icon: 'audio-lines' },
  { id: 'other', label: 'Tài liệu', icon: 'file-text' },
];

export function CreatorLibrarySidebar({
  filter,
  counts,
  items,
  sharedLibraryRoot,
  status,
  onFilter,
  onChooseFolder,
  onOpenRoot,
}: {
  filter: CreatorLibraryFilter;
  counts: CreatorLibraryCounts;
  items: CreatorLibraryViewItem[];
  sharedLibraryRoot: string;
  status: string;
  onFilter: (filter: CreatorLibraryFilter) => void;
  onChooseFolder: () => void;
  onOpenRoot: () => void;
}) {
  return (
    <aside className="sidebar creator-library-explorer-sidebar" aria-label="Điều hướng Library">
        <div className="side-scroll">
          <div className="side-label-row">
            <span className="side-label">Vị trí</span>
            <button
              type="button"
              className="side-add-btn"
              aria-label="Thêm thư mục"
              title="Chọn folder Library khác"
              onClick={onChooseFolder}
            >
              <Icon name="plus" size={14} />
            </button>
          </div>
          <div className="side-group">
            <button
              type="button"
              className="nav-item folder-item is-on"
              data-library-location="root"
              aria-current="location"
              title={sharedLibraryRoot}
            >
              <Icon name="folder-open" size={16} />
              <span className="nav-label">Creator Library</span>
            </button>
          </div>

          <div className="side-label">Bộ lọc</div>
          <div className="side-group">
            {FILTERS.map((item) => (
              <button
                type="button"
                className={`nav-item${filter === item.id ? ' is-on' : ''}`}
                key={item.id}
                onClick={() => onFilter(item.id)}
              >
                <Icon name={item.icon} size={16} />
                <span className="nav-label">{item.label}</span>
                <span className="nav-count">{counts[item.id]}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="side-foot">
          <button type="button" className="nav-item folder-open" onClick={onOpenRoot}>
            <Icon name="folder-open" size={15} />
            <span className="nav-label">Mở Creator Library</span>
          </button>
          <div className="creator-library-scan-status" role="status">{status}</div>
          <div className="storage-txt">{items.length.toLocaleString('vi-VN')} tệp</div>
        </div>
    </aside>
  );
}
