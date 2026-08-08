import { useEditor } from '@v3/editor/use-editor';
import { useElementSelection } from '@v3/timeline/hooks/element/use-element-selection';
import { useTimelineStore } from '@v3/timeline/timeline-store';
import { canToggleSourceAudio, getSourceAudioActionLabel } from '@v3/timeline/audio-separation';
import { hasMediaId } from '@v3/timeline';
import { invokeAction } from '@v3/actions';
import { Bookmark, Link, Magnet, Minus, Plus } from '@ui/icons/lucide';
import { formatTimecode } from 'opencut-wasm';
import { DEFAULT_FPS } from '@v3/fps/defaults';
import { TIMELINE_ZOOM_MAX } from '@v3/timeline/scale';
import { sliderToZoom, zoomToSlider } from '@v3/timeline/zoom-utils';

const LUMINA_ZOOM_BUTTON_FACTOR = 1.25;

export function StudioLuminaTimelineToolbar({
  minZoom,
  setZoomLevel,
  zoomLevel,
}: {
  minZoom: number;
  setZoomLevel: ({ zoom }: { zoom: number }) => void;
  zoomLevel: number;
}) {
  const editor = useEditor();
  const totalDuration = useEditor((value) => value.timeline.getTotalDuration());
  const fps = useEditor(
    (value) => value.project.getActiveOrNull()?.settings.fps ?? DEFAULT_FPS,
  );
  const activeScene = useEditor((value) => value.scenes.getActiveSceneOrNull());
  const scenes = useEditor((value) => value.scenes.getScenes());
  const mediaAssets = useEditor((value) => value.media.getAssets());
  const snappingEnabled = useTimelineStore((state) => state.snappingEnabled);
  const toggleSnapping = useTimelineStore((state) => state.toggleSnapping);
  const { selectedElements } = useElementSelection();
  const selectedWithTrack = selectedElements.length === 1
    ? editor.timeline.getElementsWithTracks({ elements: selectedElements })[0]
    : null;
  const selectedElement = selectedWithTrack?.element ?? null;
  const selectedAsset = selectedElement && hasMediaId(selectedElement)
    ? mediaAssets.find((asset) => asset.id === selectedElement.mediaId) ?? null
    : null;
  const canLink = Boolean(
    selectedElement?.type === 'video' && canToggleSourceAudio(selectedElement, selectedAsset),
  );
  const sequenceNumber = Math.max(0, scenes.findIndex((scene) => scene.id === activeScene?.id)) + 1;
  const sequenceLabel = `Chuỗi ${String(sequenceNumber).padStart(2, '0')}`;

  return (
    <div className="studio-lumina-timeline-toolbar">
      <strong>Timeline</strong>
      <span>{sequenceLabel} · {formatTimecode({
        time: totalDuration,
        format: 'HH:MM:SS:FF',
        rate: fps,
      })}</span>
      <div className="studio-lumina-timeline-toolbar__actions">
        <ToolbarButton
          label="Bám điểm"
          active={snappingEnabled}
          onClick={toggleSnapping}
        >
          <Magnet />
        </ToolbarButton>
        <ToolbarButton
          label={selectedElement?.type === 'video'
            ? getSourceAudioActionLabel({ element: selectedElement })
            : 'Liên kết'}
          disabled={!canLink}
          onClick={() => invokeAction('toggle-source-audio')}
        >
          <Link />
        </ToolbarButton>
        <ToolbarButton label="Đánh dấu" onClick={() => invokeAction('toggle-bookmark')}>
          <Bookmark />
        </ToolbarButton>
        <ToolbarButton label="Thêm rãnh" onClick={() => editor.timeline.addTrack({ type: 'video' })}>
          <Plus />
        </ToolbarButton>
        <i />
        <button
          type="button"
          aria-label="Thu nhỏ timeline"
          disabled={zoomLevel <= minZoom}
          onClick={() => setZoomLevel({
            zoom: Math.max(minZoom, zoomLevel / LUMINA_ZOOM_BUTTON_FACTOR),
          })}
        >
          <Minus />
        </button>
        <input
          type="range"
          aria-label="Thu phóng timeline"
          min="0"
          max="1"
          step="0.005"
          value={zoomToSlider({ zoomLevel, minZoom })}
          onChange={(event) => setZoomLevel({
            zoom: sliderToZoom({
              sliderPosition: Number(event.currentTarget.value),
              minZoom,
            }),
          })}
        />
        <button
          type="button"
          className="studio-lumina-timeline-toolbar__zoom-in"
          aria-label="Phóng to timeline"
          disabled={zoomLevel >= TIMELINE_ZOOM_MAX}
          onClick={() => setZoomLevel({
            zoom: Math.min(
              TIMELINE_ZOOM_MAX,
              zoomLevel * LUMINA_ZOOM_BUTTON_FACTOR,
            ),
          })}
        >
          <Plus />
        </button>
      </div>
    </div>
  );
}

function ToolbarButton({
  active = false,
  children,
  disabled = false,
  label,
  onClick,
}: {
  active?: boolean;
  children: React.ReactNode;
  disabled?: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-active={active ? 'true' : undefined}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
