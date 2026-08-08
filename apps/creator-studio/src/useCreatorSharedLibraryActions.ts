import { useCallback } from 'react';
import { creatorHost } from './creatorHost';
import { exportCreatorLibraryPsdToPng } from './libraryEditorHost';
import type { CreatorLibraryViewItem } from './creatorLibraryViewModel';

export function useCreatorSharedLibraryActions({
  root,
  favoritePaths,
  onFavoritePathsChange,
  scanLibrary,
}: {
  root: string;
  favoritePaths: string[];
  onFavoritePathsChange?: (paths: string[]) => void;
  scanLibrary: () => Promise<void>;
}) {
  const openExternal = useCallback((item: CreatorLibraryViewItem) => (
    creatorHost.openSharedLibraryAsset({ root, path: item.path })
  ), [root]);

  const rename = useCallback(async (item: CreatorLibraryViewItem, newName: string) => {
    const result = await creatorHost.renameSharedLibraryAsset({ root, path: item.path, newName });
    if (favoritePaths.includes(item.path)) {
      onFavoritePathsChange?.(favoritePaths.map((path) => path === item.path ? result.path : path));
    }
    await scanLibrary();
    return result;
  }, [favoritePaths, onFavoritePathsChange, root, scanLibrary]);

  const trash = useCallback(async (items: CreatorLibraryViewItem[]) => {
    const paths = items.map((item) => item.path);
    const result = await creatorHost.trashSharedLibraryAssets({ root, paths });
    const removed = new Set(paths);
    onFavoritePathsChange?.(favoritePaths.filter((path) => !removed.has(path)));
    await scanLibrary();
    return result;
  }, [favoritePaths, onFavoritePathsChange, root, scanLibrary]);

  const exportPsd = useCallback(async (item: CreatorLibraryViewItem) => {
    const result = await exportCreatorLibraryPsdToPng(item.path);
    await scanLibrary();
    return result;
  }, [scanLibrary]);

  return { openExternal, rename, trash, exportPsd };
}
