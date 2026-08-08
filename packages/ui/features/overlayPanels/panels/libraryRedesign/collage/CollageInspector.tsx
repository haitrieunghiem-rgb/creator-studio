import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../libraryTopazIcons';
import { useCollageStore } from './useCollageStore';
import { COLOR_SWATCHES, FONT_FAMILIES } from './presets';
import { addCustomFontFromFile, ensureCustomFontsLoaded, listCustomFonts } from './customFonts';
import type { ImageLayer, ShapeLayer, TextLayer } from './types';

function toast(msg: string, kind?: string) {
  try {
    const r = (globalThis as { creator?: { ui?: { toast?: (m: string, k?: string) => unknown } } }).creator?.ui?.toast?.(msg, kind);
    if (r && typeof (r as Promise<unknown>).catch === 'function') (r as Promise<unknown>).catch(() => {});
  } catch { /* bỏ qua */ }
}

function Swatches({ value, onPick }: { value: string; onPick: (c: string) => void }) {
  const { t } = useTranslation();
  return (
    <div className="collage-swatches">
      {COLOR_SWATCHES.map((c) => (
        <button
          key={c}
          type="button"
          className={'collage-swatch' + (value?.toLowerCase() === c.toLowerCase() ? ' on' : '')}
          style={{ background: c }}
          onClick={() => onPick(c)}
          title={c}
        />
      ))}
      <label className="collage-swatch custom" title={t('libraryPanel.collage.customColor')}>
        <input type="color" value={/^#([0-9a-f]{6})$/i.test(value) ? value : '#000000'} onChange={(e) => onPick(e.target.value)} />
        <Icon name="plus" size={12} />
      </label>
    </div>
  );
}

export function CollageInspector({
  onRemoveBg, bgBusyId, onOpenAiEdit,
}: {
  onRemoveBg: (layerId: string) => void;
  bgBusyId: string | null;
  onOpenAiEdit: (layerId: string) => void;
}) {
  const { t } = useTranslation();
  const layers = useCollageStore((s) => s.layers);
  const selectedId = useCollageStore((s) => s.selectedId);
  const canvas = useCollageStore((s) => s.canvas);
  const update = useCollageStore((s) => s.updateLayer);
  const begin = useCollageStore((s) => s.beginInteraction);
  const remove = useCollageStore((s) => s.removeLayer);
  const duplicate = useCollageStore((s) => s.duplicateLayer);
  const reorder = useCollageStore((s) => s.reorder);
  const setCanvas = useCollageStore((s) => s.setCanvas);
  const setCropId = useCollageStore((s) => s.setCropId);

  const [customFonts, setCustomFonts] = useState<string[]>(() => listCustomFonts().map((f) => f.family));
  useEffect(() => { void ensureCustomFontsLoaded().then((l) => setCustomFonts(l.map((f) => f.family))); }, []);
  const fontOptions = Array.from(new Set([...FONT_FAMILIES, ...customFonts]));

  const layer = layers.find((l) => l.id === selectedId) || null;
  const setT = (patch: Partial<typeof layer & object>) => layer && update(layer.id, patch, { transient: true });

  const onUploadFont = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const family = await addCustomFontFromFile(file, {
        read: t('libraryPanel.collage.fontReadFailed'),
        invalid: t('libraryPanel.collage.fontInvalid'),
      });
      setCustomFonts((prev) => (prev.includes(family) ? prev : [...prev, family]));
      if (layer?.type === 'text') update(layer.id, { fontFamily: family });
      toast(t('libraryPanel.collage.fontUploaded', { family }), 'success');
    } catch (err) {
      toast((err as Error)?.message || t('libraryPanel.collage.fontUploadFailed'), 'error');
    }
  };

  return (
    <aside className="collage-inspector">
      {!layer ? (
        <div className="collage-insp-empty">
          <Icon name="mouse-pointer-click" size={22} />
          <p>{t('libraryPanel.collage.selectLayer')}</p>
        </div>
      ) : (
        <>
          <div className="collage-insp-head">
            <Icon name={layer.type === 'image' ? 'image' : layer.type === 'text' ? 'type' : 'square'} size={15} />
            <span>{t(layer.type === 'image' ? 'libraryPanel.collage.image' : layer.type === 'text' ? 'libraryPanel.collage.text' : 'libraryPanel.collage.shape')}</span>
          </div>

          {layer.type === 'image' && (
            <section className="collage-insp-sec">
              <button
                type="button"
                className="collage-bigbtn ghost"
                onClick={() => {
                  if (layer.rotation !== 0) { toast(t('libraryPanel.collage.cropRotationUnsupported'), 'error'); return; }
                  setCropId(layer.id);
                }}
              >
                <Icon name="crop" size={15} /> {t('libraryPanel.collage.cropImage')}
              </button>
              <button
                type="button"
                className="collage-bigbtn"
                disabled={bgBusyId === layer.id}
                onClick={() => onRemoveBg(layer.id)}
              >
                <Icon name="eraser" size={16} />
                {t(bgBusyId === layer.id ? 'libraryPanel.collage.removingBackground' : 'libraryPanel.collage.removeBackground')}
              </button>
              {(layer as ImageLayer).bgRemoved && (
                <button type="button" className="collage-linkbtn" onClick={() => update(layer.id, { src: (layer as ImageLayer).originalSrc, bgRemoved: false })}>
                  <Icon name="rotate-ccw" size={13} /> {t('libraryPanel.collage.restoreBackground')}
                </button>
              )}
              <button type="button" className="collage-bigbtn ghost" onClick={() => onOpenAiEdit(layer.id)}>
                <Icon name="pen-line" size={15} /> {t('libraryPanel.collage.openAiEdit')}
              </button>
            </section>
          )}

          {layer.type === 'text' && (
            <section className="collage-insp-sec">
              <textarea
                className="collage-input ta"
                value={(layer as TextLayer).text}
                onFocus={begin}
                onChange={(e) => setT({ text: e.target.value })}
              />
              <select className="collage-input" value={(layer as TextLayer).fontFamily} onChange={(e) => update(layer.id, { fontFamily: e.target.value })}>
                {fontOptions.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
              <label className="collage-linkbtn" title={t('libraryPanel.collage.uploadFontTitle')}>
                <Icon name="plus" size={13} /> {t('libraryPanel.collage.uploadFont')}
                <input type="file" accept=".ttf,.otf,.woff,.woff2,font/*" style={{ display: 'none' }} onChange={onUploadFont} />
              </label>
              <div className="collage-row">
                <label className="collage-num">{t('libraryPanel.collage.fontSize')}
                  <input type="number" min={6} max={400} value={Math.round((layer as TextLayer).fontSize)} onFocus={begin} onChange={(e) => setT({ fontSize: Math.max(6, +e.target.value || 6) })} />
                </label>
                <div className="collage-seg">
                  {(['bold', 'italic'] as const).map((st) => {
                    const cur = (layer as TextLayer).fontStyle;
                    const on = cur.includes(st);
                    return (
                      <button key={st} type="button" className={'collage-segbtn' + (on ? ' on' : '')} onClick={() => {
                        const bold = st === 'bold' ? !cur.includes('bold') : cur.includes('bold');
                        const italic = st === 'italic' ? !cur.includes('italic') : cur.includes('italic');
                        // Thứ tự CSS shorthand: italic trước, bold sau.
                        const next = `${italic ? 'italic' : ''} ${bold ? 'bold' : ''}`.trim() || 'normal';
                        update(layer.id, { fontStyle: next });
                      }}>{st === 'bold' ? 'B' : 'I'}</button>
                    );
                  })}
                </div>
              </div>
              <div className="collage-seg full">
                {(['left', 'center', 'right'] as const).map((a) => (
                  <button key={a} type="button" className={'collage-segbtn' + ((layer as TextLayer).align === a ? ' on' : '')} onClick={() => update(layer.id, { align: a })}>
                    {a === 'left' ? '⟸' : a === 'center' ? '≡' : '⟹'}
                  </button>
                ))}
              </div>
              <div className="collage-sublabel">{t('libraryPanel.collage.textColor')}</div>
              <Swatches value={(layer as TextLayer).fill} onPick={(c) => update(layer.id, { fill: c })} />
            </section>
          )}

          {layer.type === 'shape' && (
            <section className="collage-insp-sec">
              <div className="collage-sublabel">{t('libraryPanel.collage.fillColor')}</div>
              <Swatches value={(layer as ShapeLayer).fill} onPick={(c) => update(layer.id, { fill: c })} />
              <div className="collage-sublabel">{t('libraryPanel.collage.strokeColor')}</div>
              <Swatches value={(layer as ShapeLayer).stroke} onPick={(c) => update(layer.id, { stroke: c })} />
              <div className="collage-row">
                <label className="collage-num">{t('libraryPanel.collage.strokeWidth')}
                  <input type="number" min={0} max={80} value={Math.round((layer as ShapeLayer).strokeWidth)} onFocus={begin} onChange={(e) => setT({ strokeWidth: Math.max(0, +e.target.value || 0) })} />
                </label>
                {(layer as ShapeLayer).shape === 'rect' && (
                  <label className="collage-num">{t('libraryPanel.collage.cornerRadius')}
                    <input type="number" min={0} max={400} value={Math.round((layer as ShapeLayer).cornerRadius)} onFocus={begin} onChange={(e) => setT({ cornerRadius: Math.max(0, +e.target.value || 0) })} />
                  </label>
                )}
              </div>
            </section>
          )}

          <section className="collage-insp-sec">
            <div className="collage-sublabel">{t('libraryPanel.collage.opacity')} <b>{Math.round(layer.opacity * 100)}%</b></div>
            <input type="range" min={0} max={1} step={0.01} value={layer.opacity} onPointerDown={begin} onChange={(e) => setT({ opacity: +e.target.value })} />
          </section>

          <section className="collage-insp-sec">
            <div className="collage-sublabel">{t('libraryPanel.collage.layerOrder')}</div>
            <div className="collage-seg full">
              <button type="button" className="collage-segbtn" title={t('libraryPanel.collage.toTop')} aria-label={t('libraryPanel.collage.toTop')} onClick={() => reorder(layer.id, 'top')}><Icon name="chevrons-right" size={14} style={{ transform: 'rotate(-90deg)' }} /></button>
              <button type="button" className="collage-segbtn" title={t('libraryPanel.collage.up')} aria-label={t('libraryPanel.collage.up')} onClick={() => reorder(layer.id, 'up')}><Icon name="chevron-down" size={14} style={{ transform: 'rotate(180deg)' }} /></button>
              <button type="button" className="collage-segbtn" title={t('libraryPanel.collage.down')} aria-label={t('libraryPanel.collage.down')} onClick={() => reorder(layer.id, 'down')}><Icon name="chevron-down" size={14} /></button>
              <button type="button" className="collage-segbtn" title={t('libraryPanel.collage.toBottom')} aria-label={t('libraryPanel.collage.toBottom')} onClick={() => reorder(layer.id, 'bottom')}><Icon name="chevrons-right" size={14} style={{ transform: 'rotate(90deg)' }} /></button>
            </div>
            <div className="collage-row gap">
              <button type="button" className="collage-bigbtn ghost" onClick={() => duplicate(layer.id)}><Icon name="copy" size={15} /> {t('libraryPanel.collage.duplicate')}</button>
              <button type="button" className="collage-bigbtn danger" onClick={() => remove(layer.id)}><Icon name="trash-2" size={15} /> {t('libraryPanel.collage.delete')}</button>
            </div>
          </section>
        </>
      )}

      <section className="collage-insp-sec canvas-sec">
        <div className="collage-sublabel">{t('libraryPanel.collage.canvasBackground')}</div>
        <Swatches value={canvas.background} onPick={(c) => setCanvas({ background: c })} />
        <button type="button" className={'collage-linkbtn' + (canvas.background === 'transparent' ? ' on' : '')} onClick={() => setCanvas({ background: 'transparent' })}>
          <Icon name="square" size={13} /> {t('libraryPanel.collage.transparent')}
        </button>
      </section>
    </aside>
  );
}
