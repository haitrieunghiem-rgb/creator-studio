import { useState } from 'react';
import { MixerView } from '@v3/components/editor/panels/assets/views/mixer-view';
import { EffectsView } from '@v3/effects/components/assets-view';
import { StudioLuminaInspectorView } from './StudioLuminaInspectorView';
import { StudioLuminaLayersView } from './StudioLuminaLayersView';

export type StudioLuminaRightPanel = 'layers' | 'inspector' | 'color' | 'audio';

export const STUDIO_LUMINA_RIGHT_PANELS: Array<{ id: StudioLuminaRightPanel; label: string }> = [
  { id: 'layers', label: 'Lớp' },
  { id: 'inspector', label: 'Thuộc tính' },
  { id: 'color', label: 'Màu sắc' },
  { id: 'audio', label: 'Âm thanh' },
];

export function StudioLuminaRightSidebar({
  panel: controlledPanel,
  onPanelChange,
  showTabs = true,
}: {
  panel?: StudioLuminaRightPanel;
  onPanelChange?: (panel: StudioLuminaRightPanel) => void;
  showTabs?: boolean;
}) {
  const [localPanel, setLocalPanel] = useState<StudioLuminaRightPanel>('inspector');
  const panel = controlledPanel ?? localPanel;
  const setPanel = onPanelChange ?? setLocalPanel;

  return (
    <aside className="studio-lumina-inspector flex h-full min-h-0 flex-col overflow-hidden">
      {showTabs ? <div className="studio-lumina-inspector__tabs" role="tablist" aria-label="Inspector Studio">
        {STUDIO_LUMINA_RIGHT_PANELS.map(({ id, label }) => (
          <button
            type="button"
            role="tab"
            key={id}
            className="studio-lumina-inspector__tab"
            aria-selected={panel === id}
            data-active={panel === id ? 'true' : undefined}
            onClick={() => setPanel(id)}
          >
            {label}
          </button>
        ))}
      </div> : null}
      <div className="min-h-0 flex-1 overflow-hidden">
        {panel === 'layers' ? <StudioLuminaLayersView /> : null}
        {panel === 'inspector' ? <StudioLuminaInspectorView /> : null}
        {panel === 'color' ? <EffectsView initialCategory="color" /> : null}
        {panel === 'audio' ? <MixerView /> : null}
      </div>
    </aside>
  );
}
