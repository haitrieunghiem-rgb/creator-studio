import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Grid } from 'react-window';
import { Icon } from '@ui/features/overlayPanels/panels/libraryTopazIcons';
import type { LayoutKey } from '@ui/features/overlayPanels/panels/libraryRedesign/types';
import { AudioViewer } from '@ui/features/overlayPanels/panels/libraryRedesign/viewers/AudioViewer';
import type { CollageSeedImage } from '@ui/features/overlayPanels/panels/libraryRedesign/collage/types';
import type { CreatorProject, MediaAsset } from './contracts';
import { CreatorLibraryBatchBar } from './CreatorLibraryBatchBar';
import { CreatorLibraryCollageHost } from './CreatorLibraryCollageHost';
import { CreatorLibraryGridCell, type CreatorLibraryCellData } from './CreatorLibraryGridCell';
import { CreatorLibraryInspectorHost } from './CreatorLibraryInspectorHost';
import { CreatorLibraryPreview } from './CreatorLibraryPreview';
import { CreatorLibrarySidebar } from './CreatorLibrarySidebar';
import { CreatorLibraryTopazToolbar } from './CreatorLibraryTopazToolbar';
import { toLibraryEntry } from './creatorLibraryEntry';
import { creatorHost } from './creatorHost';
import {
  buildCreatorLibraryView, buildSharedLibraryView, countCreatorLibraryKinds, filterCreatorLibraryView,
  type CreatorLibraryFilter, type CreatorLibrarySort, type CreatorLibraryViewItem,
} from './creatorLibraryViewModel';
import { getSharedLibraryRoot } from './sharedLibrary';
import { libraryAssetUrl, revealLibraryAsset, setCreatorLibraryEditorRoot } from './studioHost';
import { useCreatorSharedLibraryActions } from './useCreatorSharedLibraryActions';
import { useCreatorLibraryContextMenu } from './useCreatorLibraryContextMenu';
import './creatorLibrary.css';

const LazyCreatorLibraryMergeHost = lazy(async () => ({ default: (await import('./CreatorLibraryMergeHost')).CreatorLibraryMergeHost }));
const LazyCreatorLibraryVideoCutterHost = lazy(async () => ({ default: (await import('./CreatorLibraryVideoCutterHost')).CreatorLibraryVideoCutterHost }));

function projectOwnsItem(project: CreatorProject | null, item: CreatorLibraryViewItem | null): boolean {
  if (!project || !item) return false;
  if (item.catalogKind === 'source') return project.assets.some((asset) => asset.id === item.sourceAssetId);
  if (item.catalogKind === 'export') return project.exportRecords.some((record) => record.path === item.path);
  return false;
}

export function CreatorLibraryWorkspace({
  project,
  assets,
  favoritePaths,
  libraryRoot, chooseLibraryFolder, scanLibrary,
  busy,
  status,
  onProjectChange,
  onProjectCommitted,
  onFavoritePathsChange,
}: {
  project: CreatorProject | null;
  assets?: MediaAsset[];
  favoritePaths?: string[];
  libraryRoot?: string;
  chooseLibraryFolder: () => Promise<void>;
  switchLibraryFolder?: (folder: string) => Promise<void>;
  scanLibrary: () => Promise<void>;
  busy: boolean;
  status: string;
  onProjectChange?: (patch: Partial<CreatorProject>) => void;
  onProjectCommitted?: (project: CreatorProject) => void;
  onFavoritePathsChange?: (paths: string[]) => void;
}) {
  const [filter, setFilter] = useState<CreatorLibraryFilter>('all');
  const [sort, setSort] = useState<CreatorLibrarySort>('date');
  const [layout, setLayout] = useState<LayoutKey>('gallery');
  const [tweaks, setTweaks] = useState({ accent: '#35C1E8', cols: 5, radius: 6 });
  const [selectedId, setSelectedId] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [selectionAnchorId, setSelectionAnchorId] = useState('');
  const [quicklookItem, setQuicklookItem] = useState<CreatorLibraryViewItem | null>(null);
  const [audioItem, setAudioItem] = useState<CreatorLibraryViewItem | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchError, setBatchError] = useState('');
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [cutterItem, setCutterItem] = useState<CreatorLibraryViewItem | null>(null);
  const [collageSeeds, setCollageSeeds] = useState<CollageSeedImage[] | null>(null);
  const [mergeItems, setMergeItems] = useState<CreatorLibraryViewItem[] | null>(null);
  const scanInFlightRef = useRef<Promise<void> | null>(null);
  const sharedLibraryRoot = libraryRoot ?? getSharedLibraryRoot();
  useEffect(() => {
    setCreatorLibraryEditorRoot(sharedLibraryRoot);
    return () => setCreatorLibraryEditorRoot(null);
  }, [sharedLibraryRoot]);
  const contextKey = `${project?.id ?? 'shared'}:${sharedLibraryRoot}`;
  const projectContextRef = useRef(contextKey);
  useEffect(() => {
    if (projectContextRef.current === contextKey) return;
    projectContextRef.current = contextKey;
    setSelectedId(''); setSelectedIds(new Set()); setSelectionAnchorId('');
    setQuicklookItem(null); setAudioItem(null); setCutterItem(null); setCollageSeeds(null); setMergeItems(null);
    setInspectorOpen(false); setBatchError('');
  }, [contextKey]);
  const resolvedFavorites = favoritePaths ?? project?.library?.favoritePaths ?? [];
  const {
    openExternal: openSharedLibraryAsset,
    rename: renameSharedLibraryAsset,
    trash: trashSharedLibraryAssets,
    exportPsd: exportSharedLibraryPsd,
  } = useCreatorSharedLibraryActions({
    root: sharedLibraryRoot,
    favoritePaths: resolvedFavorites,
    onFavoritePathsChange,
    scanLibrary,
  });
  const items = useMemo(() => assets
    ? buildSharedLibraryView(assets, resolvedFavorites)
    : project ? buildCreatorLibraryView(project) : [], [assets, project, resolvedFavorites]);
  const availableItems = items;
  const counts = useMemo(() => countCreatorLibraryKinds(availableItems), [availableItems]);
  const visibleItems = useMemo(() => filterCreatorLibraryView(availableItems, {
    filter,
    query: '',
    sort: layout === 'grouped' ? 'type' : sort,
  }), [availableItems, filter, layout, sort]);
  const hasActiveFilter = filter !== 'all';
  const selected = availableItems.find((item) => item.id === selectedId) ?? null;
  const keyboardSelected = selected;
  const selectedBelongsToProject = projectOwnsItem(project, selected);
  const batchItems = availableItems.filter((item) => selectedIds.has(item.id));
  const batchSourceIds = batchItems.flatMap((item) => item.sourceAssetId ? [item.sourceAssetId] : []);
  const batchBelongsToProject = batchSourceIds.every((id) => project?.assets.some((asset) => asset.id === id));
  const canConcat = batchItems.length >= 2 && batchItems.length <= 20
    && batchItems.every((item) => item.mediaKind === 'video')
    && (Boolean(assets && sharedLibraryRoot) || (
      Boolean(project) && batchBelongsToProject && batchSourceIds.length === batchItems.length
    ));
  const canCollage = batchItems.length >= 2
    && batchItems.every((item) => item.mediaKind === 'image');
  const toggleFavorite = useCallback((path: string) => {
    const current = new Set(resolvedFavorites);
    if (current.has(path)) current.delete(path);
    else current.add(path);
    const next = [...current];
    if (onFavoritePathsChange) onFavoritePathsChange(next);
    else onProjectChange?.({ library: { favoritePaths: next } });
  }, [onFavoritePathsChange, onProjectChange, resolvedFavorites]);
  const favoriteSelected = useCallback(() => {
    const current = new Set(resolvedFavorites);
    batchItems.forEach((item) => current.add(item.path));
    const next = [...current];
    if (onFavoritePathsChange) onFavoritePathsChange(next);
    else onProjectChange?.({ library: { favoritePaths: next } });
  }, [batchItems, onFavoritePathsChange, onProjectChange, resolvedFavorites]);
  const columns = Math.max(2, tweaks.cols - (layout === 'gallery' ? 1 : 0));
  const select = useCallback((id: string, additive: boolean, range: boolean) => {
    setSelectedId(id);
    if (range && selectionAnchorId) {
      const ids = visibleItems.map((item) => item.id);
      const anchorIndex = ids.indexOf(selectionAnchorId);
      const targetIndex = ids.indexOf(id);
      if (anchorIndex >= 0 && targetIndex >= 0) {
        setSelectedIds(new Set(ids.slice(Math.min(anchorIndex, targetIndex), Math.max(anchorIndex, targetIndex) + 1)));
        setInspectorOpen(true);
        return;
      }
    }
    setSelectedIds((current) => {
      if (!additive) return new Set([id]);
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
    setSelectionAnchorId(id);
    if (!additive) setInspectorOpen(true);
  }, [selectionAnchorId, visibleItems]);
  const open = useCallback((item: CreatorLibraryViewItem) => {
    if (item.mediaKind === 'video' && (assets || projectOwnsItem(project, item))) setCutterItem(item);
    else if (item.mediaKind === 'audio') setAudioItem(item);
    else if (item.mediaKind === 'image') setCollageSeeds([{ path: item.path, name: item.name }]);
    else setQuicklookItem(item);
  }, [assets, project]);
  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    setSelectedId('');
    setSelectionAnchorId('');
    setInspectorOpen(false);
  }, []);
  const trashSharedItems = useCallback(async (targets: CreatorLibraryViewItem[]) => {
    if (!assets || batchBusy || !targets.length) return;
    setBatchBusy(true);
    setBatchError('');
    try {
      await trashSharedLibraryAssets(targets);
      clearSelection();
    } catch (reason) {
      setBatchError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBatchBusy(false);
    }
  }, [assets, batchBusy, clearSelection, trashSharedLibraryAssets]);
  const { open: openFileContextMenu, portals: contextMenuPortals } = useCreatorLibraryContextMenu({
    sharedCatalog: Boolean(assets),
    selectedIds,
    selectedItems: batchItems,
    onSelect: (item) => {
      setSelectedId(item.id);
      setSelectedIds((current) => current.has(item.id) ? current : new Set([item.id]));
    },
    onReveal: revealLibraryAsset,
    onOpenExternal: openSharedLibraryAsset,
    onEditImages: (targets) => setCollageSeeds(targets.map(({ path, name }) => ({ path, name }))),
    onTrimVideo: setCutterItem,
    onExportPsd: exportSharedLibraryPsd,
    onTrash: trashSharedItems,
    onError: setBatchError,
  });
  const refreshLibrary = useCallback(() => {
    if (busy || !sharedLibraryRoot || scanInFlightRef.current) return;
    const operation = scanLibrary();
    scanInFlightRef.current = operation;
    void operation.finally(() => {
      if (scanInFlightRef.current === operation) scanInFlightRef.current = null;
    });
  }, [busy, scanLibrary, sharedLibraryRoot]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (collageSeeds) return;
      if (cutterItem) {
        if (event.key === 'Escape') setCutterItem(null);
        return;
      }
      if (audioItem) {
        if (event.key === 'Escape') setAudioItem(null);
        return;
      }
      if (quicklookItem) {
        if (event.key === 'Escape') setQuicklookItem(null);
        return;
      }
      if (event.key === ' ' && keyboardSelected) {
        event.preventDefault();
        setQuicklookItem(keyboardSelected);
      } else if (event.key === 'Enter' && keyboardSelected) {
        event.preventDefault();
        open(keyboardSelected);
      } else if (event.key === 'Escape') {
        setSelectedIds(new Set());
        setSelectedId('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [audioItem, collageSeeds, cutterItem, keyboardSelected, open, quicklookItem]);
  const cellProps = useMemo<CreatorLibraryCellData>(() => ({
    columns,
    items: visibleItems,
    libraryRoot: sharedLibraryRoot,
    selectedIds,
    onSelect: select,
    onOpen: open,
    onContextMenu: openFileContextMenu,
  }), [columns, open, openFileContextMenu, select, selectedIds, sharedLibraryRoot, visibleItems]);

  if (mergeItems) {
    return (
      <section className="creator-library-root creator-library kg-topaz-scope" data-theme="dark">
        <Suspense fallback={<div className="creator-workspace-loading" role="status">Đang mở trình ghép video…</div>}>
          <LazyCreatorLibraryMergeHost
            project={project}
            sharedCatalog={Boolean(assets)}
            libraryRoot={sharedLibraryRoot}
            items={mergeItems}
            scanLibrary={scanLibrary}
            onClose={() => setMergeItems(null)}
            onDone={() => { setMergeItems(null); clearSelection(); }}
          />
        </Suspense>
      </section>
    );
  }

  if (collageSeeds) {
    return (
      <section className="creator-library-root creator-library kg-topaz-scope" data-theme="dark">
        <CreatorLibraryCollageHost
          seeds={collageSeeds}
          onClose={() => setCollageSeeds(null)}
          onSaved={() => {
            setCollageSeeds(null);
            setSelectedIds(new Set());
            setSelectedId('');
            if (sharedLibraryRoot) void scanLibrary();
          }}
        />
      </section>
    );
  }

  if (cutterItem) {
    return (
      <section className="creator-library-root creator-library kg-topaz-scope" data-theme="dark">
        <Suspense fallback={<div className="creator-workspace-loading" role="status">Đang mở trình cắt video…</div>}>
          <LazyCreatorLibraryVideoCutterHost
            project={project}
            item={cutterItem}
            libraryRoot={sharedLibraryRoot}
            scanLibrary={scanLibrary}
            onClose={() => setCutterItem(null)}
          />
        </Suspense>
      </section>
    );
  }

  if (audioItem) {
    return (
      <section className="creator-library-root creator-library kg-topaz-scope" data-theme="dark">
        <AudioViewer
          entry={toLibraryEntry(audioItem)}
          queue={items.filter((item) => item.mediaKind === 'audio').map(toLibraryEntry)}
          getFileUrl={async (path) => libraryAssetUrl(path)}
          onClose={() => setAudioItem(null)}
          onReveal={() => void revealLibraryAsset(audioItem.path)}
          onPick={(entry) => setAudioItem(items.find((item) => item.path === entry.path) ?? audioItem)}
        />
      </section>
    );
  }

  return (
    <section
      className="creator-library-root creator-library kg-topaz-scope"
      data-theme="dark"
      style={{ '--card-radius': `${tweaks.radius}px` } as CSSProperties}
    >
      <CreatorLibraryTopazToolbar
        root={sharedLibraryRoot}
        address={sharedLibraryRoot}
        sort={sort}
        layout={layout}
        busy={busy}
        picker={false}
        inspectorOpen={inspectorOpen}
        onSortChange={setSort}
        onLayoutChange={setLayout}
        onRefresh={refreshLibrary}
        onToggleInspector={() => setInspectorOpen((current) => !current)}
        tweaks={tweaks}
        onTweak={(patch) => setTweaks((current) => ({ ...current, ...patch }))}
      />
      <div className="app-body">
        <CreatorLibrarySidebar
          filter={filter}
          counts={counts}
          items={availableItems}
          sharedLibraryRoot={sharedLibraryRoot}
          status={status}
          onFilter={(value) => { setFilter(value); clearSelection(); }}
          onChooseFolder={() => void chooseLibraryFolder()}
          onOpenRoot={() => void creatorHost.openSharedLibraryRoot(sharedLibraryRoot).catch((reason) => setBatchError(reason instanceof Error ? reason.message : String(reason)))}
        />
        <main className="content"><div className="content-main">
          <CreatorLibraryBatchBar
            count={batchItems.length}
            selectionKey={batchItems.map((item) => item.id).join('|')}
            canConcat={canConcat}
            canCollage={canCollage}
            canTrash={Boolean(assets)}
            busy={batchBusy}
            onConcat={() => setMergeItems(batchItems)}
            onCollage={() => setCollageSeeds(batchItems.map(({ path, name }) => ({ path, name })))}
            onFavorite={favoriteSelected}
            onTrash={() => void trashSharedItems(batchItems)}
            onClear={clearSelection}
          />
          {batchError ? <div className="creator-library-operation-error" role="alert">{batchError}</div> : null}
          {visibleItems.length ? (
            <div className="creator-library-grid-shell">
              <Grid
                className="creator-library-virtual-grid"
                cellComponent={CreatorLibraryGridCell}
                cellProps={cellProps}
                columnCount={columns}
                columnWidth={`${100 / columns}%`}
                rowCount={Math.ceil(visibleItems.length / columns)}
                rowHeight={layout === 'gallery' ? 225 : 205}
                overscanCount={2}
                defaultHeight={720}
                defaultWidth={1_100}
                style={{ width: '100%', height: '100%' }}
              />
            </div>
          ) : (
            <div className="creator-library-empty">
              <Icon name="layers" size={32} />
              <strong>{hasActiveFilter
                ? 'Không có tệp phù hợp'
                : sharedLibraryRoot ? 'Thư mục chưa có tệp' : 'Library chưa có tệp'}</strong>
              <span>{hasActiveFilter
                ? 'Thử từ khoá khác hoặc xóa bộ lọc hiện tại.'
                : sharedLibraryRoot
                  ? 'Quét lại catalog nếu vừa thêm file vào thư mục này.'
                  : 'Chọn một thư mục để Creator lập catalog tệp.'}</span>
              {hasActiveFilter ? (
                <button className="btn btn-primary" onClick={() => setFilter('all')}>Xóa bộ lọc</button>
              ) : sharedLibraryRoot ? (
                <button className="btn btn-primary" disabled={busy} onClick={refreshLibrary}>Quét lại catalog</button>
              ) : (
                <button className="btn btn-primary" disabled={busy} onClick={() => void chooseLibraryFolder()}>Chọn folder khác</button>
              )}
            </div>
          )}
        </div></main>
        {inspectorOpen ? (
          <CreatorLibraryInspectorHost
            item={selected}
            project={project}
            sharedCatalog={Boolean(assets)}
            selectedBelongsToProject={selectedBelongsToProject}
            busy={busy}
            onTrim={setCutterItem}
            onOpen={open}
            onOpenExternal={openSharedLibraryAsset}
            onToggleFavorite={toggleFavorite}
            onRenameShared={renameSharedLibraryAsset}
            onTrashShared={trashSharedLibraryAssets}
            onProjectCommitted={onProjectCommitted}
            onClose={clearSelection}
          />
        ) : null}
      </div>
      {quicklookItem ? (
        <CreatorLibraryPreview
          item={quicklookItem}
          items={availableItems}
          onClose={() => setQuicklookItem(null)}
          onOpen={open}
          onReveal={revealLibraryAsset}
        />
      ) : null}
      {contextMenuPortals}
    </section>
  );
}
