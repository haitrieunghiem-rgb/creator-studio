import { useEffect, useState, type CSSProperties } from 'react';
import { invokeAction } from '@v3/actions';
import { useEditor } from '@v3/editor/use-editor';
import { DEFAULT_FPS } from '@v3/fps/defaults';
import { ZERO_MEDIA_TIME, type MediaTime } from '@v3/wasm';
import { Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from '@ui/icons/lucide';
import { formatTimecode } from 'opencut-wasm';

export function StudioLuminaPreviewBadges({
  canvasHeight,
  canvasWidth,
  fps,
  height,
  left,
  top,
  width,
}: {
  canvasHeight: number;
  canvasWidth: number;
  fps: number;
  height: number;
  left: number;
  top: number;
  width: number;
}) {
  return (
    <div
      className="studio-lumina-preview-badges"
      style={{ height, left, top, width } as CSSProperties}
      aria-hidden="true"
    >
      <span>Program</span>
      <span>{`${canvasWidth}×${canvasHeight} · ${fps}fps`}</span>
    </div>
  );
}

export function StudioLuminaPreviewTransport() {
  const editor = useEditor();
  const fps = useEditor(
    (value) => value.project.getActiveOrNull()?.settings.fps ?? DEFAULT_FPS,
  );
  const isPlaying = useEditor((value) => value.playback.getIsPlaying());
  const volume = useEditor((value) => value.playback.getVolume());
  const muted = useEditor((value) => value.playback.isMuted());
  const totalDuration = useEditor((value) => value.timeline.getTotalDuration());
  const [currentTime, setCurrentTime] = useState<MediaTime>(() =>
    editor.playback.getCurrentTime(),
  );

  useEffect(() => {
    const unsubscribeUpdate = editor.playback.onUpdate(setCurrentTime);
    const unsubscribeSeek = editor.playback.onSeek(setCurrentTime);
    return () => {
      unsubscribeUpdate();
      unsubscribeSeek();
    };
  }, [editor.playback]);

  const timecode = formatTimecode({
    time: currentTime,
    format: 'HH:MM:SS:FF',
    rate: fps,
  });
  const hasTimeline = totalDuration > ZERO_MEDIA_TIME;
  const isAtStart = currentTime <= ZERO_MEDIA_TIME;
  const isAtEnd = !hasTimeline || currentTime >= totalDuration;

  return (
    <div className="studio-lumina-preview-transport" data-lumina-preview-transport>
      <span className="studio-lumina-preview-transport__timecode">{timecode}</span>
      <div className="studio-lumina-preview-transport__buttons">
        <TransportButton
          action="start"
          label="Về đầu timeline"
          disabled={isAtStart}
          onClick={() => editor.playback.seek({ time: ZERO_MEDIA_TIME })}
        >
          <SkipBack />
        </TransportButton>
        <TransportButton
          action="back"
          label="Lùi 1 giây"
          disabled={isAtStart}
          onClick={() => invokeAction('seek-backward', { seconds: 1 }, 'keypress')}
        >
          <span className="studio-lumina-preview-transport__nudge"><SkipBack /><b>1</b></span>
        </TransportButton>
        <button
          type="button"
          className="studio-lumina-preview-transport__play"
          data-lumina-transport-action="play"
          aria-label={isPlaying ? 'Tạm dừng preview' : 'Phát preview'}
          disabled={!hasTimeline}
          onClick={() => invokeAction('toggle-play')}
        >
          {isPlaying ? <Pause /> : <Play />}
        </button>
        <TransportButton
          action="forward"
          label="Tiến 1 giây"
          disabled={isAtEnd}
          onClick={() => invokeAction('seek-forward', { seconds: 1 }, 'keypress')}
        >
          <span className="studio-lumina-preview-transport__nudge"><SkipForward /><b>1</b></span>
        </TransportButton>
        <TransportButton
          action="end"
          label="Tới cuối timeline"
          disabled={isAtEnd}
          onClick={() => editor.playback.seek({ time: totalDuration })}
        >
          <SkipForward />
        </TransportButton>
      </div>
      <div
        className="studio-lumina-preview-transport__volume"
        data-playing={isPlaying && !muted && volume > 0 ? 'true' : undefined}
      >
        <button
          type="button"
          aria-label={muted ? 'Bật tiếng preview' : 'Tắt tiếng preview'}
          onClick={() => editor.playback.toggleMute()}
        >
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
        <span className="studio-lumina-preview-transport__meter" aria-hidden="true">
          <i /><i /><i />
        </span>
        <input
          aria-label="Âm lượng preview"
          type="range"
          min="0"
          max="100"
          value={Math.round(volume * 100)}
          onChange={(event) => editor.playback.setVolume({ volume: Number(event.currentTarget.value) / 100 })}
          style={{ '--lumina-volume': `${volume * 100}%` } as CSSProperties}
        />
      </div>
    </div>
  );
}

function TransportButton({
  action,
  children,
  disabled,
  label,
  onClick,
}: {
  action: 'start' | 'back' | 'forward' | 'end';
  children: React.ReactNode;
  disabled?: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-lumina-transport-action={action}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
