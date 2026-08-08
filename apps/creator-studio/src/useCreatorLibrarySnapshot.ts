import { useCallback, useEffect, useRef, useState } from 'react';
import { open } from '@tauri-apps/plugin-dialog';
import { creatorHost } from './creatorHost';

export function useCreatorLibrarySnapshot(sourceRoot: string) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const inFlightRef = useRef(false);
  const sourceRootRef = useRef(sourceRoot);
  sourceRootRef.current = sourceRoot;

  useEffect(() => {
    setMessage('');
    setFailed(false);
  }, [sourceRoot]);

  const createSnapshot = useCallback(async () => {
    if (inFlightRef.current) return;
    const requestedRoot = sourceRoot;
    inFlightRef.current = true;
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        recursive: true,
        title: 'Chọn thư mục Google Drive để lưu snapshot',
      });
      if (typeof selected !== 'string') return;
      if (sourceRootRef.current === requestedRoot) setMessage('Đang sao lưu Library…');
      const result = await creatorHost.snapshotSharedLibrary({
        sourceRoot: requestedRoot,
        targetRoot: selected,
      });
      if (sourceRootRef.current === requestedRoot) {
        setMessage(`Đã sao lưu ${result.fileCount.toLocaleString('vi-VN')} tệp`);
      }
    } catch (reason) {
      if (sourceRootRef.current === requestedRoot) {
        setFailed(true);
        setMessage(reason instanceof Error ? reason.message : String(reason));
      }
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }, [sourceRoot]);

  return { busy, message, failed, createSnapshot };
}
