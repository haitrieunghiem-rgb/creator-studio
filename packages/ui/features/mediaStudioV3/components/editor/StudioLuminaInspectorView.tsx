import { useEditor } from '@v3/editor/use-editor';
import { getPropertiesConfig } from '@v3/components/editor/panels/properties/registry';
import { useElementSelection } from '@v3/timeline/hooks/element/use-element-selection';
import { hasMediaId } from '@v3/timeline';
import { ChevronDown } from '@ui/icons/lucide';
import { DEFAULT_FPS } from '@v3/fps/defaults';
import { formatTimecode } from 'opencut-wasm';
import { StudioMultiSelectionInspector } from './StudioMultiSelectionInspector';

export function StudioLuminaInspectorView() {
  const editor = useEditor();
  useEditor((value) => value.scenes.getActiveSceneOrNull());
  const mediaAssets = useEditor((value) => value.media.getAssets());
  const fps = useEditor(
    (value) => value.project.getActiveOrNull()?.settings.fps ?? DEFAULT_FPS,
  );
  const { selectedElements } = useElementSelection();

  if (selectedElements.length === 0) {
    return (
      <div className="studio-lumina-inspector-view__empty">
        <span aria-hidden="true">⚙</span>
        <strong>Chọn layer trên preview hoặc timeline</strong>
      </div>
    );
  }

  if (selectedElements.length > 1) {
    return <StudioMultiSelectionInspector selectedElements={selectedElements} />;
  }

  const selected = editor.timeline.getElementsWithTracks({ elements: selectedElements })[0];
  if (!selected) return null;
  const { element, track } = selected;
  const mediaAsset = hasMediaId(element)
    ? mediaAssets.find((asset) => asset.id === element.mediaId) ?? null
    : null;
  const config = getPropertiesConfig({ element, mediaAssets });
  const duration = formatTimecode({
    time: element.duration,
    format: 'HH:MM:SS:FF',
    rate: fps,
  });

  return (
    <div className="studio-lumina-inspector-view">
      <div className="studio-lumina-inspector-view__selection">
        <span>{element.type === 'audio' ? 'A' : 'V'}</span>
        <div>
          <strong>{mediaAsset?.name ?? element.name ?? `${element.type} clip`}</strong>
          <small>Selected clip · {track.name || track.type} · {duration}</small>
        </div>
      </div>
      <div className="studio-lumina-inspector-view__sections">
        {config.tabs.map((tab, index) => (
          <details key={tab.id} open={index < 3}>
            <summary>
              <span>{tab.icon}</span>
              <strong>{tab.label}</strong>
              <ChevronDown />
            </summary>
            <div className="studio-lumina-inspector-view__section-body">
              {tab.content({ trackId: track.id })}
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
