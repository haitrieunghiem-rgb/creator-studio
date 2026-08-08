import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { ArrowLeftRight, Brush, MousePointer, Plus, Rows3, Scissors, Settings, Type, Wand2 } from '@ui/icons/lucide';
import { HandGripIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@v3/compat/hugeicons';
import { invokeAction } from '@v3/actions';
import {
  ASSETS_TAB_LABELS_VI,
  AssetsPanelBody,
} from '@v3/components/editor/panels/assets';
import {
  type Tab,
  VISIBLE_TAB_KEYS,
  useAssetsPanelStore,
} from '@v3/components/editor/panels/assets/assets-panel-store';
import { TIMELINE_ZOOM_MAX } from '@v3/timeline/scale';
import { useTimelineStore } from '@v3/timeline/timeline-store';
import { useEditor } from '@v3/editor/use-editor';
import { getPropertiesConfig } from '@v3/components/editor/panels/properties/registry';
import { usePropertiesStore } from '@v3/components/editor/panels/properties/stores/properties-store';
import { useStudioLuminaToolStore } from './studio-lumina-tool-store';
import {
  STUDIO_LUMINA_RIGHT_PANELS,
  type StudioLuminaRightPanel,
  StudioLuminaRightSidebar,
} from './StudioLuminaRightSidebar';
import { mediaTime, mediaTimeToSeconds, TICKS_PER_SECOND } from '@v3/wasm';
import {
  buildVideoSourceSlipPatch,
  resolveVideoSourceTiming,
} from '@v3/timeline/source-timing';
import { QuickToolsPanel } from '@v3/quick-tools/QuickToolsPalette';
import { useQuickToolStore } from '@v3/quick-tools/quick-tool-store';

export type StudioLuminaSidebarSurface = 'assets' | 'inspector';

export function StudioLuminaAssetsSidebar({
  surface = 'assets',
  panel,
  onRightPanelChange,
  onSurfaceChange,
}: {
  surface?: StudioLuminaSidebarSurface;
  panel?: StudioLuminaRightPanel;
  onRightPanelChange?: (panel: StudioLuminaRightPanel) => void;
  onSurfaceChange?: (surface: StudioLuminaSidebarSurface) => void;
}) {
  const activeTab = useAssetsPanelStore((state) => state.activeTab);
  const setActiveTab = useAssetsPanelStore((state) => state.setActiveTab);
  const quickToolsOpen = useQuickToolStore((state) => state.panelOpen);
  const setQuickToolsOpen = useQuickToolStore((state) => state.setPanelOpen);
  const setQuickToolsHostAvailable = useQuickToolStore((state) => state.setPanelHostAvailable);
  const [dockSide, setDockSide] = useState<'left' | 'right'>('left');

  useEffect(() => {
    setQuickToolsHostAvailable(true);
    return () => setQuickToolsHostAvailable(false);
  }, [setQuickToolsHostAvailable]);

  const selectedPanel = quickToolsOpen
    ? 'quick-tools'
    : surface === 'inspector'
      ? `inspector:${panel ?? 'inspector'}`
      : `asset:${activeTab}`;

  return (
    <aside
      id="studio-lumina-sidebar"
      className="studio-lumina-assets min-h-0 min-w-0 overflow-hidden"
      data-dock-side={dockSide}
    >
      <StudioLuminaToolRail
        activeTab={activeTab}
        onOpenAssets={(tab) => {
          setActiveTab(tab);
          onSurfaceChange?.('assets');
        }}
        onRightPanelChange={onRightPanelChange}
        onShowInspector={() => onSurfaceChange?.('inspector')}
        quickToolsOpen={quickToolsOpen}
        onToggleQuickTools={() => setQuickToolsOpen(!quickToolsOpen)}
      />
      <div className="studio-lumina-assets__body">
        <div className="studio-lumina-assets__panelbar">
          <select
            aria-label="Bảng đang mở"
            value={selectedPanel}
            onChange={(event) => {
              const value = event.target.value;
              if (value === 'quick-tools') {
                setQuickToolsOpen(true);
                return;
              }
              setQuickToolsOpen(false);
              if (value.startsWith('asset:')) {
                setActiveTab(value.slice(6) as Tab);
                onSurfaceChange?.('assets');
                return;
              }
              const rightPanel = value.slice('inspector:'.length) as StudioLuminaRightPanel;
              onRightPanelChange?.(rightPanel);
              onSurfaceChange?.('inspector');
            }}
          >
            <optgroup label="Tư liệu và công cụ">
              {VISIBLE_TAB_KEYS.map((tab) => (
                <option value={`asset:${tab}`} key={tab}>{ASSETS_TAB_LABELS_VI[tab]}</option>
              ))}
              <option value="quick-tools">Công cụ nhanh</option>
            </optgroup>
            <optgroup label="Chỉnh sửa">
              {STUDIO_LUMINA_RIGHT_PANELS.map(({ id, label }) => (
                <option value={`inspector:${id}`} key={id}>{label}</option>
              ))}
            </optgroup>
          </select>
          <select
            aria-label="Vị trí bảng"
            value={dockSide}
            onChange={(event) => setDockSide(event.target.value as 'left' | 'right')}
          >
            <option value="left">Bên trái</option>
            <option value="right">Bên phải</option>
          </select>
        </div>
        {quickToolsOpen ? <QuickToolsPanel /> : surface === 'assets' ? <AssetsPanelBody /> : (
          <StudioLuminaRightSidebar panel={panel} onPanelChange={onRightPanelChange} showTabs={false} />
        )}
      </div>
    </aside>
  );
}

function StudioLuminaToolRail({
  activeTab,
  onOpenAssets,
  onRightPanelChange,
  onShowInspector,
  quickToolsOpen,
  onToggleQuickTools,
}: {
  activeTab: Tab;
  onOpenAssets: (tab: Tab) => void;
  onRightPanelChange?: (panel: StudioLuminaRightPanel) => void;
  onShowInspector: () => void;
  quickToolsOpen: boolean;
  onToggleQuickTools: () => void;
}) {
  const editor = useEditor();
  const activeTool = useStudioLuminaToolStore((state) => state.activeTool);
  const setActiveTool = useStudioLuminaToolStore((state) => state.setActiveTool);
  const setPropertiesTab = usePropertiesStore((state) => state.setActiveTab);
  const mediaAssets = useEditor((value) => value.media.getAssets());
  const rippleEditingEnabled = useTimelineStore((state) => state.rippleEditingEnabled);
  const timelineChrome = useTimelineStore((state) => state.timelineChrome);
  const toggleRippleEditing = useTimelineStore((state) => state.toggleRippleEditing);
  const selectedElements = useEditor((value) => value.selection.getSelectedElements());
  const selectedWithTrack = selectedElements.length === 1
    ? editor.timeline.getElementsWithTracks({ elements: selectedElements })[0]
    : null;
  const selectedElement = selectedWithTrack?.element ?? null;
  const selectedMediaDuration = selectedElement?.type === 'video'
    ? mediaAssets.find((asset) => asset.id === selectedElement.mediaId)?.duration
    : undefined;
  const canUsePen = selectedElement
    ? getPropertiesConfig({ element: selectedElement, mediaAssets: editor.media.getAssets() })
      .tabs.some((tab) => tab.id === 'masks')
    : false;
  const sourceTiming = selectedElement?.type === 'video'
    ? resolveVideoSourceTiming(selectedElement, selectedMediaDuration)
    : null;
  const canSlip = sourceTiming !== null
    && sourceTiming.sourceDurationSec > sourceTiming.visibleSourceSpanSec + 0.02;
  const zoomIn = () => {
    if (!timelineChrome) return;
    timelineChrome.setZoomLevel({
      zoom: Math.min(TIMELINE_ZOOM_MAX, timelineChrome.zoomLevel * 1.25),
    });
  };
  const activatePen = () => {
    if (!selectedElement || !canUsePen) return;
    setActiveTool('pen');
    setPropertiesTab({ elementType: selectedElement.type, tabId: 'masks' });
    onRightPanelChange?.('inspector');
    onShowInspector();
  };
  const slipOneFrame = (event: MouseEvent<HTMLButtonElement>) => {
    if (!selectedWithTrack || selectedWithTrack.element.type !== 'video') return;
    const project = editor.project.getActiveOrNull();
    if (!project) return;
    const frame = mediaTime({
      ticks: Math.round(
        (TICKS_PER_SECOND * project.settings.fps.denominator) /
        project.settings.fps.numerator,
      ),
    });
    const direction = event.shiftKey ? -1 : 1;
    const { element, track } = selectedWithTrack;
    const frameSec = mediaTimeToSeconds({ time: frame });
    const current = buildVideoSourceSlipPatch(element, selectedMediaDuration, 0);
    const patch = buildVideoSourceSlipPatch(element, selectedMediaDuration, direction * frameSec);
    if (patch.trimStart === current.trimStart && patch.trimEnd === current.trimEnd) return;
    setActiveTool('slip');
    editor.timeline.updateElements({
      updates: [{
        trackId: track.id,
        elementId: element.id,
        patch,
      }],
    });
  };

  return (
    <nav className="studio-lumina-assets__rail" aria-label="Công cụ Studio">
      <ToolButton label="Chọn" active={activeTool === 'select'} icon={<MousePointer />} onClick={() => setActiveTool('select')} />
      <ToolButton label="Dao cắt · cắt tại playhead" icon={<Scissors />} onClick={() => invokeAction('split')} />
      <ToolButton label="Chỉnh ripple" active={rippleEditingEnabled} icon={<Rows3 />} onClick={toggleRippleEditing} />
      <ToolButton label="Trượt nguồn · click tiến 1 frame, Shift+click lùi 1 frame" active={activeTool === 'slip'} disabled={!canSlip} icon={<ArrowLeftRight />} onClick={slipOneFrame} />
      <ToolButton label="Bút · chỉnh mask clip" active={activeTool === 'pen'} disabled={!canUsePen} icon={<Brush />} onClick={activatePen} />
      <ToolButton label="Bàn tay · kéo preview khi zoom" active={activeTool === 'hand'} icon={<HugeiconsIcon icon={HandGripIcon} />} onClick={() => setActiveTool('hand')} />
      <ToolButton label="Chữ" active={activeTab === 'text'} icon={<Type />} onClick={() => onOpenAssets('text')} />
      <ToolButton label="Công cụ nhanh" active={quickToolsOpen} icon={<Wand2 />} onClick={onToggleQuickTools} />
      <ToolButton label="Phóng timeline" disabled={!timelineChrome} icon={<Plus />} onClick={zoomIn} />
      <span className="studio-lumina-assets__rail-spacer" />
      <ToolButton label="Cài đặt" active={activeTab === 'settings'} icon={<Settings />} onClick={() => onOpenAssets('settings')} />
    </nav>
  );
}

function ToolButton({
  label,
  icon,
  active = false,
  disabled = false,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  active?: boolean;
  disabled?: boolean;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      className="studio-lumina-assets__tab"
      data-active={active ? 'true' : undefined}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {icon}
    </button>
  );
}
