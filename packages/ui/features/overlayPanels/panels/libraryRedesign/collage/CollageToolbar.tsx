import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, type LibIconName } from '../../libraryTopazIcons';
import { LibAnchoredPopover } from '../LibAnchoredPopover';
import { CANVAS_PRESETS, SHAPE_KINDS } from './presets';
import type { ShapeKind } from './types';

function ToolBtn({ icon, label, onClick, disabled }: { icon: LibIconName; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="collage-tbtn" onClick={onClick} disabled={disabled} title={label}>
      <Icon name={icon} size={16} />
      <span>{label}</span>
    </button>
  );
}

/** Dropdown qua LibAnchoredPopover — portal body, fixed, kính kg-glass-pop, z cao.
 *  (Cần thiết khi toolbar nằm trên titlebar: menu inline absolute bị overflow/ layer đè.) */
function Dropdown({ icon, label, children }: { icon: LibIconName; label: string; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  return (
    <div className="collage-dd">
      <button ref={btnRef} type="button" className="collage-tbtn" onClick={() => setOpen((v) => !v)} title={label}>
        <Icon name={icon} size={16} /><span>{label}</span><Icon name="chevron-down" size={13} />
      </button>
      <LibAnchoredPopover open={open} onClose={() => setOpen(false)} anchorRef={btnRef} theme="dark" align="left">
        {children(() => setOpen(false))}
      </LibAnchoredPopover>
    </div>
  );
}

export function CollageToolbar({
  onClose, onAddImage, onAddText, onAddShape, onSetPreset,
  onUndo, onRedo, canUndo, canRedo, onExport, saving, sizeLabel,
}: {
  onClose: () => void;
  onAddImage: () => void;
  onAddText: () => void;
  onAddShape: (s: ShapeKind) => void;
  onSetPreset: (key: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onExport: () => void;
  saving: boolean;
  sizeLabel: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="collage-toolbar">
      <div className="collage-tb-group">
        <button type="button" className="collage-tbtn ghost" onClick={onClose} title={t('libraryPanel.collage.close')}><Icon name="x" size={16} /><span>{t('libraryPanel.collage.close')}</span></button>
        <span className="collage-title">{t('libraryPanel.collage.title')}</span>
      </div>

      <div className="collage-tb-group center">
        <ToolBtn icon="image-plus" label={t('libraryPanel.collage.image')} onClick={onAddImage} />
        <ToolBtn icon="type" label={t('libraryPanel.collage.text')} onClick={onAddText} />
        <Dropdown icon="square" label={t('libraryPanel.collage.shape')}>
          {(close) => SHAPE_KINDS.map((s) => (
            <button key={s.kind} type="button" className="collage-menu-item" onClick={() => { onAddShape(s.kind); close(); }}>
              {t(`libraryPanel.collage.shapes.${s.kind}`)}
            </button>
          ))}
        </Dropdown>
        <Dropdown icon="maximize" label={sizeLabel}>
          {(close) => CANVAS_PRESETS.map((p) => (
            <button key={p.key} type="button" className="collage-menu-item" onClick={() => { onSetPreset(p.key); close(); }}>
              <span>{t(`libraryPanel.collage.presets.${p.key}`)}</span>
              <small>{p.width}×{p.height}</small>
            </button>
          ))}
        </Dropdown>
      </div>

      <div className="collage-tb-group">
        <button type="button" className="collage-tbtn icon" onClick={onUndo} disabled={!canUndo} title={t('libraryPanel.collage.undo')} aria-label={t('libraryPanel.collage.undo')}><Icon name="undo-2" size={16} /></button>
        <button type="button" className="collage-tbtn icon" onClick={onRedo} disabled={!canRedo} title={t('libraryPanel.collage.redo')} aria-label={t('libraryPanel.collage.redo')}><Icon name="redo-2" size={16} /></button>
        <button type="button" className="collage-tbtn primary" onClick={onExport} disabled={saving} title={t('libraryPanel.collage.saveLibrary')}>
          <Icon name="save" size={16} /><span>{t(saving ? 'libraryPanel.collage.saving' : 'libraryPanel.collage.save')}</span>
        </button>
      </div>
    </div>
  );
}
