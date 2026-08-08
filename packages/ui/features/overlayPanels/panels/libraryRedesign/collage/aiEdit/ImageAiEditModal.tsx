import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../../libraryTopazIcons';
import { useMaskPaint } from './useMaskPaint';
import { aiEditImage } from './aiEditClient';
import { eraseInMask, restoreInMask } from './maskComposite';
import './imageAiEdit.css';

function toast(msg: string, kind?: string) {
  try {
    const r = (globalThis as { creator?: { ui?: { toast?: (m: string, k?: string) => unknown } } }).creator?.ui?.toast?.(msg, kind);
    if (r && typeof (r as Promise<unknown>).catch === 'function') (r as Promise<unknown>).catch(() => {});
  } catch { /* bỏ qua */ }
}

const MAX_W = 560;
const MAX_H = 500;

export function ImageAiEditModal({ src, originalSrc, onApply, onClose }: {
  src: string;
  originalSrc: string;
  onApply: (newSrc: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [working, setWorking] = useState(src);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState<'' | 'ai' | 'erase' | 'restore'>('');

  useEffect(() => {
    const i = new Image();
    i.onload = () => setNat({ w: i.naturalWidth, h: i.naturalHeight });
    i.src = src;
  }, [src]);

  const scale = nat ? Math.min(MAX_W / nat.w, MAX_H / nat.h, 1) : 1;
  const dispW = nat ? Math.round(nat.w * scale) : MAX_W;
  const dispH = nat ? Math.round(nat.h * scale) : MAX_H;
  const mask = useMaskPaint(dispW, dispH);

  const busyLabel = busy === 'ai'
    ? t('libraryPanel.collage.ai.workingAi')
    : busy === 'erase'
      ? t('libraryPanel.collage.ai.workingErase')
      : busy === 'restore' ? t('libraryPanel.collage.ai.workingRestore') : '';

  const runAi = async () => {
    if (!nat || busy) return;
    if (!prompt.trim()) { toast(t('libraryPanel.collage.ai.promptRequired'), 'error'); return; }
    setBusy('ai');
    try {
      const maskUrl = mask.exportMask(nat.w, nat.h);
      const out = await aiEditImage(
        { imageBase64: working, prompt: prompt.trim(), maskBase64: maskUrl ?? undefined },
        {
          unavailable: t('libraryPanel.collage.ai.bridgeUnavailable'),
          missingResult: t('libraryPanel.collage.ai.missingResult'),
        },
      );
      setWorking(out); // dùng thẳng output → đồng nhất, không seam
      mask.clear();
      toast(t(maskUrl ? 'libraryPanel.collage.ai.regionEdited' : 'libraryPanel.collage.ai.imageEdited'), 'success');
    } catch (e) { toast((e as Error)?.message || t('libraryPanel.collage.ai.editFailed'), 'error'); }
    finally { setBusy(''); }
  };

  const runLocal = async (kind: 'erase' | 'restore') => {
    if (!nat || busy) return;
    const maskUrl = mask.exportMask(nat.w, nat.h);
    if (!maskUrl) { toast(t('libraryPanel.collage.ai.maskRequired'), 'error'); return; }
    setBusy(kind);
    try {
      const loadError = t('libraryPanel.collage.ai.compositeLoadFailed');
      const out = kind === 'erase'
        ? await eraseInMask(working, maskUrl, loadError)
        : await restoreInMask(working, originalSrc, maskUrl, loadError);
      setWorking(out);
      mask.clear();
    } catch (e) { toast((e as Error)?.message || t('libraryPanel.collage.ai.localFailed'), 'error'); }
    finally { setBusy(''); }
  };

  return (
    <div className="aiedit-backdrop" onMouseDown={onClose}>
      <div className="aiedit-modal" onMouseDown={(e) => e.stopPropagation()}>
        <header className="aiedit-head">
          <span><Icon name="pen-line" size={16} /> {t('libraryPanel.collage.ai.title')}</span>
          <button type="button" className="aiedit-x" onClick={onClose} title={t('libraryPanel.collage.ai.close')} aria-label={t('libraryPanel.collage.ai.close')}><Icon name="x" size={16} /></button>
        </header>

        <div className="aiedit-body">
          <div className="aiedit-stage" style={{ width: dispW, height: dispH }}>
            <img src={working} alt="" width={dispW} height={dispH} className="aiedit-img" draggable={false} />
            <canvas
              ref={mask.canvasRef}
              width={dispW}
              height={dispH}
              className="aiedit-maskcanvas"
              {...mask.handlers}
            />
            {busy && <div className="aiedit-busy"><span className="aiedit-spin" /> {busyLabel}</div>}
          </div>

          <aside className="aiedit-controls">
            <div className="aiedit-hint">{t('libraryPanel.collage.ai.hint')}</div>

            <div className="collage-sublabel">{t('libraryPanel.collage.ai.brushSize')} <b>{mask.brushSize}px</b></div>
            <input type="range" min={8} max={140} value={mask.brushSize} onChange={(e) => mask.setBrushSize(+e.target.value)} />
            <button type="button" className="collage-linkbtn" onClick={mask.clear} disabled={!mask.hasMask}>
              <Icon name="rotate-ccw" size={13} /> {t('libraryPanel.collage.ai.clearMask')}
            </button>

            <div className="aiedit-sep" />

            <div className="collage-sublabel">{t('libraryPanel.collage.ai.prompt')}</div>
            <textarea
              className="collage-input ta"
              placeholder={t('libraryPanel.collage.ai.promptPlaceholder')}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
            <button type="button" className="collage-bigbtn" disabled={!!busy} onClick={runAi}>
              <Icon name="pen-line" size={15} /> {t('libraryPanel.collage.ai.edit')}
            </button>

            <div className="aiedit-sep" />
            <div className="collage-sublabel">{t('libraryPanel.collage.ai.manual')}</div>
            <div className="collage-row gap">
              <button type="button" className="collage-bigbtn ghost" disabled={!!busy} onClick={() => runLocal('erase')}>
                <Icon name="eraser" size={15} /> {t('libraryPanel.collage.ai.erase')}
              </button>
              <button type="button" className="collage-bigbtn ghost" disabled={!!busy} onClick={() => runLocal('restore')}>
                <Icon name="rotate-ccw" size={15} /> {t('libraryPanel.collage.ai.restore')}
              </button>
            </div>
          </aside>
        </div>

        <footer className="aiedit-foot">
          <button type="button" className="collage-bigbtn ghost" onClick={onClose}>{t('libraryPanel.collage.ai.cancel')}</button>
          <button type="button" className="collage-bigbtn" disabled={!!busy} onClick={() => { onApply(working); onClose(); }}>
            <Icon name="save" size={15} /> {t('libraryPanel.collage.ai.apply')}
          </button>
        </footer>
      </div>
    </div>
  );
}
