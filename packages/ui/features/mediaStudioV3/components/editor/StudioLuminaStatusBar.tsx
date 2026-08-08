import { useEditor } from '@v3/editor/use-editor';
import { useElementSelection } from '@v3/timeline/hooks/element/use-element-selection';
import { addMediaTime, ZERO_MEDIA_TIME } from '@v3/wasm';
import { DEFAULT_FPS } from '@v3/fps/defaults';
import { formatTimecode } from 'opencut-wasm';

export function StudioLuminaStatusBar() {
  const { selectedElements } = useElementSelection();
  const editor = useEditor();
  const isGpuDegraded = useEditor((value) => value.renderer.isDegraded);
  const scene = useEditor((editor) => editor.scenes.getActiveSceneOrNull());
  const fps = useEditor(
    (value) => value.project.getActiveOrNull()?.settings.fps ?? DEFAULT_FPS,
  );
  const tracks = scene
    ? [scene.tracks.main, ...(scene.tracks.overlay ?? []), ...(scene.tracks.audio ?? [])]
    : [];
  const clipCount = tracks.reduce((count, track) => count + (track.elements?.length ?? 0), 0);
  const selected = editor.timeline.getElementsWithTracks({ elements: selectedElements });
  const inTime = selected.reduce(
    (earliest, item) => item.element.startTime < earliest ? item.element.startTime : earliest,
    selected[0]?.element.startTime ?? ZERO_MEDIA_TIME,
  );
  const outTime = selected.reduce((latest, item) => {
    const end = addMediaTime({ a: item.element.startTime, b: item.element.duration });
    return end > latest ? end : latest;
  }, ZERO_MEDIA_TIME);
  const timecode = (time: typeof ZERO_MEDIA_TIME) => formatTimecode({
    time,
    format: 'HH:MM:SS:FF',
    rate: fps,
  });
  const frameRate = Math.round(fps.numerator / fps.denominator);
  const gpuLabel = isGpuDegraded ? 'GPU · Canvas' : 'GPU · WebGPU';

  return (
    <footer className="studio-lumina-status">
      <span>{selectedElements.length} clip được chọn</span>
      <span>{selected.length > 0
        ? `Vào ${timecode(inTime)} · Ra ${timecode(outTime)}`
        : `${tracks.length} rãnh · ${clipCount} clip`}</span>
      <span className="studio-lumina-status__right">
        <span className="studio-lumina-status__ready">
          <i aria-hidden="true" />
          {scene ? 'Media đã sẵn sàng' : 'Chờ timeline'}
        </span>
        <span>{gpuLabel}</span>
        <span>{frameRate} fps</span>
      </span>
    </footer>
  );
}
