/* ============================================================
   Ghép ảnh (Canva) — orchestrator: toolbar + stage + inspector.
   Tách nền client-side (Transformers.js). Lưu PNG vào Thư viện
   qua saveEditedImage (neo bằng ảnh thư viện đầu tiên).
   ============================================================ */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useCollageStore } from './useCollageStore';
import { CollageToolbar } from './CollageToolbar';
import { useChromeToolbarSlot } from '../chromeToolbar';
import { CollageInspector } from './CollageInspector';
import { CollageStage, type CollageStageHandle } from './CollageStage';
import { CollageErrorBoundary } from './CollageErrorBoundary';
import { ImageAiEditModal } from './aiEdit/ImageAiEditModal';
import { loadAndPrepImage } from './imageIntake';
import { removeImageBackground } from './bgRemoval';
import { ensureCustomFontsLoaded } from './customFonts';
import { CANVAS_PRESETS, DEFAULT_CANVAS } from './presets';
import type { CollageSeedImage, ImageLayer } from './types';
import './collage.css';

type Toast = (msg: string, kind?: string) => void;

interface CreatorLibApi {
  readAsDataUrl?: (path: string) => Promise<string>;
  pickExternalFile?: () => Promise<{ path?: string; name?: string; isImage?: boolean; canceled?: boolean } | null>;
  saveEditedImage?: (a: { sourcePath: string; dataUrl: string; ext: string; customName?: string }) => Promise<{ outputPath?: string }>;
}

function lib(): CreatorLibApi | null { return (globalThis as { creator?: { library?: CreatorLibApi } }).creator?.library ?? null; }
function toast(): Toast {
  const fn = (globalThis as { creator?: { ui?: { toast?: (m: string, k?: string) => unknown } } }).creator?.ui?.toast;
  // Nuốt lỗi (vd thiếu quyền) để KHÔNG spam uncaught promise rejection.
  return (msg: string, kind?: string) => {
    try {
      const r = fn?.(msg, kind);
      if (r && typeof (r as Promise<unknown>).catch === 'function') (r as Promise<unknown>).catch(() => {});
    } catch { /* bỏ qua */ }
  };
}

function useTheme(): 'dark' | 'light' {
  const [t, setT] = useState<'dark' | 'light'>(() => (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'));
  useEffect(() => {
    const read = () => setT(document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);
  return t;
}

export function CollageEditor({ seeds, onClose, onSaved, toolbarPlacement = 'chrome' }: {
  seeds: CollageSeedImage[];
  onClose: () => void;
  onSaved: () => void;
  toolbarPlacement?: 'chrome' | 'inline';
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const chromeSlot = useChromeToolbarSlot();
  const reset = useCollageStore((s) => s.reset);
  const addImageLayer = useCollageStore((s) => s.addImageLayer);
  const addTextLayer = useCollageStore((s) => s.addTextLayer);
  const addShapeLayer = useCollageStore((s) => s.addShapeLayer);
  const setCanvas = useCollageStore((s) => s.setCanvas);
  const updateLayer = useCollageStore((s) => s.updateLayer);
  const undo = useCollageStore((s) => s.undo);
  const redo = useCollageStore((s) => s.redo);
  const canvas = useCollageStore((s) => s.canvas);
  const layers = useCollageStore((s) => s.layers);
  const pastLen = useCollageStore((s) => s.past.length);
  const futureLen = useCollageStore((s) => s.future.length);

  const stageRef = useRef<CollageStageHandle>(null);
  const [saving, setSaving] = useState(false);
  const [bgBusyId, setBgBusyId] = useState<string | null>(null);
  const [loadingSeeds, setLoadingSeeds] = useState(seeds.length > 0);
  const [aiEditId, setAiEditId] = useState<string | null>(null);
  const seededRef = useRef(false);

  const aiEditLayer = aiEditId ? (layers.find((l) => l.id === aiEditId && l.type === 'image') as ImageLayer | undefined) : undefined;

  const addImageFromPath = async (path: string, name: string) => {
    const api = lib();
    if (!api?.readAsDataUrl) throw new Error(t('libraryPanel.collage.sdkUnavailable'));
    const dataUrl = await api.readAsDataUrl(path);
    const prepped = await loadAndPrepImage(dataUrl, t('libraryPanel.collage.imageLoadFailed'));
    addImageLayer({ src: prepped.src, sourcePath: path, name, naturalW: prepped.w, naturalH: prepped.h });
  };

  const addImageFromBlob = async (blob: Blob, name: string) => {
    const dataUrl: string = await new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result));
      fr.onerror = () => rej(new Error(t('libraryPanel.collage.pasteReadFailed')));
      fr.readAsDataURL(blob);
    });
    const prepped = await loadAndPrepImage(dataUrl, t('libraryPanel.collage.imageLoadFailed'));
    addImageLayer({ src: prepped.src, name, naturalW: prepped.w, naturalH: prepped.h });
  };

  // Khởi tạo: reset store + nạp ảnh seed.
  useEffect(() => {
    if (seededRef.current) return;
    seededRef.current = true;
    void ensureCustomFontsLoaded();
    reset({ width: DEFAULT_CANVAS.width, height: DEFAULT_CANVAS.height, background: '#FFFFFF' }, []);
    (async () => {
      for (const s of seeds) {
        try { await addImageFromPath(s.path, s.name); }
        catch (e) { toast()((e as Error)?.message || t('libraryPanel.collage.seedLoadFailed', { name: s.name }), 'error'); }
      }
      setLoadingSeeds(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dán ảnh từ clipboard (Ctrl+V) → thêm layer ảnh (không sourcePath).
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i += 1) {
        const it = items[i];
        if (it.type.startsWith('image/')) {
          const file = it.getAsFile();
          if (file) {
            e.preventDefault();
            void addImageFromBlob(file, t('libraryPanel.collage.pastedImage')).then(() => toast()(t('libraryPanel.collage.pasteSuccess'), 'success'))
              .catch((err) => toast()((err as Error)?.message || t('libraryPanel.collage.pasteFailed'), 'error'));
          }
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [t]);

  // Phím tắt: Delete/Backspace xoá lớp đang chọn; Ctrl+Z/Y hoàn tác/làm lại; Esc bỏ chọn.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return;
      const st = useCollageStore.getState();
      if (st.cropId) return; // chế độ cắt tự quản phím (CollageStage)
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (st.selectedId) { e.preventDefault(); st.removeLayer(st.selectedId); }
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (e.shiftKey) st.redo(); else st.undo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault(); st.redo();
      } else if (e.key === 'Escape') {
        if (st.selectedId) { e.preventDefault(); st.select(null); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onAddImage = async () => {
    const api = lib();
    if (!api?.pickExternalFile) return;
    try {
      const r = await api.pickExternalFile();
      if (!r || r.canceled || !r.path) return;
      if (r.isImage === false) { toast()(t('libraryPanel.collage.imageOnly'), 'error'); return; }
      await addImageFromPath(r.path, r.name || t('libraryPanel.collage.defaultImage'));
    } catch (e) { toast()((e as Error)?.message || t('libraryPanel.collage.addImageFailed'), 'error'); }
  };

  const onSetPreset = (key: string) => {
    const p = CANVAS_PRESETS.find((x) => x.key === key);
    if (p) setCanvas({ width: p.width, height: p.height });
  };

  const onRemoveBg = async (layerId: string) => {
    const layer = layers.find((l) => l.id === layerId) as ImageLayer | undefined;
    if (!layer || layer.type !== 'image' || bgBusyId) return;
    setBgBusyId(layerId);
    let notifiedLoading = false;
    try {
      const out = await removeImageBackground(layer.src, (st) => {
        if (st.phase === 'loading-model' && !notifiedLoading) {
          notifiedLoading = true;
          toast()(t('libraryPanel.collage.backgroundModelLoading'), 'info');
        }
      }, {
        readResult: t('libraryPanel.collage.backgroundReadFailed'),
        invalidResult: t('libraryPanel.collage.backgroundInvalidResult'),
        noResult: t('libraryPanel.collage.backgroundNoResult'),
      });
      updateLayer(layerId, { src: out, bgRemoved: true });
      toast()(t('libraryPanel.collage.backgroundRemoved'), 'success');
    } catch (e) {
      toast()((e as Error)?.message || t('libraryPanel.collage.backgroundRemoveFailed'), 'error');
    } finally {
      setBgBusyId(null);
    }
  };

  const onExport = async () => {
    if (saving) return;
    const anchor = layers.find((l): l is ImageLayer => l.type === 'image' && !!l.sourcePath);
    if (!anchor?.sourcePath) {
      toast()(t('libraryPanel.collage.anchorRequired'), 'error');
      return;
    }
    const dataUrl = stageRef.current?.exportDataUrl(1);
    if (!dataUrl) { toast()(t('libraryPanel.collage.exportFailed'), 'error'); return; }
    setSaving(true);
    try {
      const api = lib();
      const res = await api?.saveEditedImage?.({ sourcePath: anchor.sourcePath, dataUrl, ext: '.png', customName: 'ghep-anh' });
      if (!res?.outputPath) throw new Error(t('libraryPanel.collage.outputMissing'));
      toast()(t('libraryPanel.collage.saved', { path: res.outputPath }), 'success');
      onSaved();
    } catch (e) {
      toast()((e as Error)?.message || t('libraryPanel.collage.saveFailed'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const sizeLabel = `${canvas.width}×${canvas.height}`;

  // Host có chrome riêng có thể giữ toolbar ngay trong workspace.
  const toolbarEl = (
    <CollageToolbar
      sizeLabel={sizeLabel}
      onClose={onClose}
      onAddImage={onAddImage}
      onAddText={addTextLayer}
      onAddShape={addShapeLayer}
      onSetPreset={onSetPreset}
      onUndo={undo}
      onRedo={redo}
      canUndo={pastLen > 0}
      canRedo={futureLen > 0}
      onExport={onExport}
      saving={saving}
    />
  );

  return (
    <div className="collage-editor" data-theme={theme}>
      {chromeSlot && toolbarPlacement === 'chrome'
        ? createPortal(
            <div className="creator-library kg-lib-chrome-toolbar-root collage-chrome" data-theme={theme}>
              {toolbarEl}
            </div>,
            chromeSlot,
          )
        : toolbarEl}
      <CollageErrorBoundary
        errorTitle={t('libraryPanel.collage.errorTitle')}
        retryLabel={t('libraryPanel.collage.retry')}
        onReset={() => reset({ width: canvas.width, height: canvas.height, background: canvas.background }, [])}
      >
        <div className="collage-body">
          <CollageStage ref={stageRef} />
          <CollageInspector onRemoveBg={onRemoveBg} bgBusyId={bgBusyId} onOpenAiEdit={setAiEditId} />
        </div>
      </CollageErrorBoundary>
      {loadingSeeds && (
        <div className="collage-loading"><p>{t('libraryPanel.collage.loadingImages')}</p></div>
      )}
      {aiEditLayer && (
        <ImageAiEditModal
          src={aiEditLayer.src}
          originalSrc={aiEditLayer.originalSrc}
          onApply={(newSrc) => updateLayer(aiEditLayer.id, { src: newSrc })}
          onClose={() => setAiEditId(null)}
        />
      )}
    </div>
  );
}
