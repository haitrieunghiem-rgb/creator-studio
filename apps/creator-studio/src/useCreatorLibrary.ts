import { useCallback, useEffect, useRef, useState } from 'react';
import type { MediaAsset } from './contracts';
import { creatorHost } from './creatorHost';
import {
  getSharedLibraryFavorites,
  getSharedLibraryRoot,
  setSharedLibraryRoot,
  setSharedLibraryFavorites,
} from './sharedLibrary';
import { pickLibraryFolder } from './studioHost';

const CATALOG_LIMIT = 25_000;

export function useCreatorLibrary({ enabled = true }: { enabled?: boolean } = {}) {
  const [root, setRoot] = useState(getSharedLibraryRoot);
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [favoritePaths, setFavoritePaths] = useState(getSharedLibraryFavorites);
  const [busy, setBusy] = useState(true);
  const [status, setStatus] = useState('Đang quét Creator Library…');
  const [error, setError] = useState('');
  const requestRef = useRef(0);
  const catalogRootRef = useRef('');
  const scanFolder = useCallback(async (folder: string) => {
    const request = ++requestRef.current;
    if (catalogRootRef.current !== folder) setAssets([]);
    setBusy(true);
    setError('');
    setStatus('Đang quét Creator Library…');
    try {
      const scanned = await creatorHost.scanLibraryDetailed({ folder, limit: CATALOG_LIMIT });
      if (request !== requestRef.current) return;
      catalogRootRef.current = folder;
      setAssets(scanned.assets);
      const shown = scanned.assets.length.toLocaleString('vi-VN');
      const total = scanned.totalEntries.toLocaleString('vi-VN');
      const count = scanned.truncatedEntries ? `${shown} / ${total}` : shown;
      const warning = scanned.skippedEntries
        ? ` — bỏ qua ${scanned.skippedEntries.toLocaleString('vi-VN')} lỗi`
        : '';
      setStatus(`${count} mục trong Creator Library${warning}`);
    } catch (reason) {
      if (request !== requestRef.current) return;
      setError(reason instanceof Error ? reason.message : String(reason));
      setStatus('Không quét được Creator Library');
    } finally {
      if (request === requestRef.current) setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      requestRef.current += 1;
      catalogRootRef.current = '';
      setAssets([]);
      setBusy(false);
      setStatus('');
      setError('');
      return undefined;
    }
    void scanFolder(root);
    return () => { requestRef.current += 1; };
  }, [enabled, root, scanFolder]);

  const chooseFolder = useCallback(async () => {
    const selected = await pickLibraryFolder();
    if (!selected) return;
    if (selected === root) await scanFolder(selected);
    else setRoot(selected);
  }, [root, scanFolder]);

  const scan = useCallback(() => scanFolder(root), [root, scanFolder]);
  const switchFolder = useCallback(async (folder: string) => {
    const selected = setSharedLibraryRoot(folder);
    if (selected === root) await scanFolder(selected);
    else setRoot(selected);
  }, [root, scanFolder]);
  const updateFavoritePaths = useCallback((paths: string[]) => {
    setFavoritePaths(setSharedLibraryFavorites(paths));
  }, []);

  return {
    root,
    assets,
    favoritePaths,
    busy,
    status,
    error,
    chooseFolder,
    switchFolder,
    scan,
    updateFavoritePaths,
  };
}
