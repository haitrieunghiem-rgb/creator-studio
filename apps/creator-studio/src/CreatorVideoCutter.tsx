import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { open } from '@tauri-apps/plugin-dialog';
import { Icon } from '@ui/features/overlayPanels/panels/libraryTopazIcons';
import { ViewerBar } from '@ui/features/overlayPanels/panels/libraryRedesign/viewers/ViewerBar';
import { collectCutRanges } from '@ui/features/overlayPanels/panels/libraryRedesign/viewers/videoCutterRanges';
import { secFromClientX } from '@ui/features/overlayPanels/panels/libraryRedesign/viewers/videoCutterRanges';
import { clampVideoRegion, isValidVideoSegment, MIN_VIDEO_SEG_SEC, shiftVideoRegion } from '@ui/features/overlayPanels/panels/libraryRedesign/viewers/videoCutterRegion';
import { seekVideoTo, waitVideoEvent } from '@ui/features/mediaStudio/tools/trimDialog/helpers';
import {
  buildPrecisionTimeWindow,
  percentInTimeWindow,
  PRECISION_HOVER_DELAY_MS,
  secFromClientXInWindow,
  type PrecisionTimeWindow,
} from '@ui/features/mediaStudio/precisionTimeWindow';
import type { LibraryEntry } from '@ui/features/mediaStudio/library/useCreatorLibrary';
import type { CreatorProject, VideoTrimInput, VideoTrimResult } from './contracts';
import type { CreatorLibraryViewItem } from './creatorLibraryViewModel';
import { libraryAssetUrl } from './studioHost';

type Segment = { id: number; a: number; b: number };
const OUTPUT_DIRECTORY_STORAGE_KEY = 'creator-studio.video-cutter-output-directory.v1';

function baseName(name: string): string {
  return name.replace(/\.(mp4|webm|mkv|mov|m4v|avi)$/i, '') || 'video';
}

function formatTime(value: number): string {
  const safe = Math.max(0, value);
  const minutes = Math.floor(safe / 60);
  const seconds = safe - minutes * 60;
  return `${String(minutes).padStart(2, '0')}:${seconds.toFixed(1).padStart(4, '0')}`;
}

function folderName(path: string): string {
  return path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || path;
}

export function CreatorVideoCutter({
  project,
  item,
  onTrim,
  onClose,
  onSaved,
}: {
  project: Pick<CreatorProject, 'id' | 'updatedAtMs'>;
  item: CreatorLibraryViewItem;
  onTrim: (input: VideoTrimInput) => Promise<VideoTrimResult>;
  onClose: () => void;
  onSaved: (paths: string[]) => void | Promise<void>;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const precisionTrackRef = useRef<HTMLDivElement>(null);
  const precisionHoverTimerRef = useRef<number | null>(null);
  const nextSegmentId = useRef(1);
  const editingSegmentIdRef = useRef<number | null>(null);
  const regionRef = useRef<[number, number]>([0, 0]);
  const selectAnchorRef = useRef<number | null>(null);
  const selectMovedRef = useRef(false);
  const frameCanvasesRef = useRef<Array<HTMLCanvasElement | null>>([]);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [precisionWindow, setPrecisionWindow] = useState<PrecisionTimeWindow | null>(null);
  const [playing, setPlaying] = useState(false);
  const [region, setRegion] = useState<[number, number]>([0, 0]);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [editingSegmentId, setEditingSegmentId] = useState<number | null>(null);
  const [framesReady, setFramesReady] = useState(false);
  const [framesLoading, setFramesLoading] = useState(false);
  const [format, setFormat] = useState<'source' | 'mp4'>('source');
  const [name, setName] = useState(baseName(item.name));
  const [outputDirectory, setOutputDirectory] = useState<string | null>(() => localStorage.getItem(OUTPUT_DIRECTORY_STORAGE_KEY)?.trim() || null);
  const [pickingOutputDirectory, setPickingOutputDirectory] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const entry: LibraryEntry = { path: item.path, name: item.name, isVideo: true };
  const source = libraryAssetUrl(item.path);

  const initializeDuration = (next: number) => {
    setDuration(next);
    const initial = clampVideoRegion(0, next, next);
    regionRef.current = initial;
    setRegion(initial);
    editingSegmentIdRef.current = null;
    setEditingSegmentId(null);
  };

  useEffect(() => { regionRef.current = region; }, [region]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || video.readyState < 1 || video.getAttribute('src') !== source) return;
    initializeDuration(Number.isFinite(video.duration) ? video.duration : 0);
  }, [source]);

  useEffect(() => () => {
    if (precisionHoverTimerRef.current !== null) window.clearTimeout(precisionHoverTimerRef.current);
  }, []);

  useEffect(() => {
    let active = true;
    setFramesReady(false);
    if (!duration) return () => { active = false; };
    setFramesLoading(true);
    const probe = document.createElement('video');
    probe.muted = true;
    probe.playsInline = true;
    probe.preload = 'auto';
    probe.src = source;
    void (async () => {
      await waitVideoEvent(probe, 'loadedmetadata');
      await waitVideoEvent(probe, 'loadeddata');
      const frameCount = frameCanvasesRef.current.length;
      for (let index = 0; index < frameCount; index += 1) {
        if (!active) return;
        const atSec = frameCount === 1 ? duration / 2 : (index / (frameCount - 1)) * duration;
        await seekVideoTo(probe, atSec);
        const canvas = frameCanvasesRef.current[index];
        const context = canvas?.getContext('2d');
        if (!canvas || !context) continue;
        canvas.width = 160;
        canvas.height = 90;
        context.drawImage(probe, 0, 0, canvas.width, canvas.height);
      }
      if (active) setFramesReady(true);
    })()
      .catch(() => { if (active) setFramesReady(false); })
      .finally(() => { if (active) setFramesLoading(false); });
    return () => {
      active = false;
      probe.removeAttribute('src');
    };
  }, [duration, source]);

  const setEditingSegment = (id: number | null) => {
    editingSegmentIdRef.current = id;
    setEditingSegmentId(id);
  };

  const applyRegion = (start: number, end: number) => {
    const next = clampVideoRegion(start, end, duration);
    regionRef.current = next;
    setRegion(next);
    const editingId = editingSegmentIdRef.current;
    if (editingId !== null) {
      setSegments((current) => current.map((segment) => (
        segment.id === editingId ? { ...segment, a: next[0], b: next[1] } : segment
      )));
    }
    return next;
  };
  const setStart = (value: number) => applyRegion(value, regionRef.current[1]);
  const setEnd = (value: number) => applyRegion(regionRef.current[0], value);
  const pct = (value: number) => duration ? (value / duration) * 100 : 0;
  const seek = (value: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(duration, value));
    setPosition(video.currentTime);
  };
  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      const [start, end] = regionRef.current;
      if (video.currentTime < start || video.currentTime >= end) seek(start);
      void video.play();
    }
    else video.pause();
  };
  const addSegment = () => {
    if (editingSegmentIdRef.current !== null) return;
    if (!isValidVideoSegment(region[0], region[1])) return;
    setSegments((current) => [...current, { id: nextSegmentId.current++, a: region[0], b: region[1] }]);
    const span = region[1] - region[0];
    const next = clampVideoRegion(region[1], region[1] + span, duration);
    applyRegion(next[0], next[1]);
  };
  const startNewSegment = () => {
    setEditingSegment(null);
    const lastEnd = segments.reduce((maximum, segment) => Math.max(maximum, segment.b), 0);
    const next = clampVideoRegion(lastEnd, lastEnd + Math.max(MIN_VIDEO_SEG_SEC, duration / 10), duration);
    applyRegion(next[0], next[1]);
    seek(next[0]);
  };
  const selectSegment = (segment: Segment) => {
    setEditingSegment(segment.id);
    applyRegion(segment.a, segment.b);
    seek(segment.a);
  };
  const dragHandle = (which: 'left' | 'right', timeWindow?: PrecisionTimeWindow) => (event: ReactPointerEvent<HTMLSpanElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const track = timeWindow ? precisionTrackRef.current : trackRef.current;
    if (!track || !duration) return;
    const rect = track.getBoundingClientRect();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const move = (moveEvent: PointerEvent) => {
      const second = timeWindow
        ? secFromClientXInWindow(moveEvent.clientX, rect, timeWindow)
        : secFromClientX(moveEvent.clientX, rect, duration);
      const [start, end] = regionRef.current;
      applyRegion(which === 'left' ? second : start, which === 'right' ? second : end);
      seek(second);
    };
    const up = (upEvent: PointerEvent) => {
      try { handle.releasePointerCapture(upEvent.pointerId); } catch { /* pointer capture đã tự nhả */ }
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const dragRegion = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).classList.contains('tl-handle')) return;
    event.preventDefault();
    event.stopPropagation();
    const track = trackRef.current;
    if (!track || !duration) return;
    const rect = track.getBoundingClientRect();
    const regionElement = event.currentTarget;
    const [start, end] = regionRef.current;
    const originX = event.clientX;
    regionElement.setPointerCapture(event.pointerId);
    const move = (moveEvent: PointerEvent) => {
      const deltaSec = ((moveEvent.clientX - originX) / Math.max(1, rect.width)) * duration;
      const next = shiftVideoRegion(start, end, deltaSec, duration);
      applyRegion(next[0], next[1]);
      seek(next[0]);
    };
    const up = (upEvent: PointerEvent) => {
      try { regionElement.releasePointerCapture(upEvent.pointerId); } catch { /* pointer capture đã tự nhả */ }
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const onTrackPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('.tl-region, .tl-handle, .tl-saved')) return;
    const track = trackRef.current;
    if (!track || !duration) return;
    event.preventDefault();
    const second = secFromClientX(event.clientX, track.getBoundingClientRect(), duration);
    selectAnchorRef.current = second;
    selectMovedRef.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    const next = clampVideoRegion(second, second + MIN_VIDEO_SEG_SEC, duration);
    applyRegion(next[0], next[1]);
    seek(second);
  };
  const onTrackPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const anchor = selectAnchorRef.current;
    const track = trackRef.current;
    if (!track || !duration) return;
    if (anchor === null) {
      if (precisionHoverTimerRef.current !== null) window.clearTimeout(precisionHoverTimerRef.current);
      const anchorSec = secFromClientX(event.clientX, track.getBoundingClientRect(), duration);
      precisionHoverTimerRef.current = window.setTimeout(() => {
        const next = buildPrecisionTimeWindow(duration, anchorSec);
        setPrecisionWindow(next.endSec - next.startSec < duration - 0.01 ? next : null);
        precisionHoverTimerRef.current = null;
      }, PRECISION_HOVER_DELAY_MS);
      return;
    }
    setPrecisionWindow(null);
    selectMovedRef.current = true;
    const second = secFromClientX(event.clientX, track.getBoundingClientRect(), duration);
    const next = clampVideoRegion(Math.min(anchor, second), Math.max(anchor, second), duration);
    applyRegion(next[0], next[1]);
    seek(second);
  };
  const onTrackPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (selectAnchorRef.current === null) return;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* pointer capture đã tự nhả */ }
    if (!selectMovedRef.current) seek(selectAnchorRef.current);
    selectAnchorRef.current = null;
    selectMovedRef.current = false;
  };
  const closePrecisionWindow = () => {
    if (precisionHoverTimerRef.current !== null) window.clearTimeout(precisionHoverTimerRef.current);
    precisionHoverTimerRef.current = null;
    setPrecisionWindow(null);
  };
  const onPrecisionPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('.tl-handle')) return;
    const track = precisionTrackRef.current;
    if (!track || !precisionWindow) return;
    event.preventDefault();
    const rect = track.getBoundingClientRect();
    const anchor = secFromClientXInWindow(event.clientX, rect, precisionWindow);
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    applyRegion(anchor, Math.min(precisionWindow.endSec, anchor + MIN_VIDEO_SEG_SEC));
    seek(anchor);
    const move = (moveEvent: PointerEvent) => {
      const second = secFromClientXInWindow(moveEvent.clientX, rect, precisionWindow);
      applyRegion(Math.min(anchor, second), Math.max(anchor, second));
      seek(second);
    };
    const up = (upEvent: PointerEvent) => {
      try { target.releasePointerCapture(upEvent.pointerId); } catch { /* pointer capture đã tự nhả */ }
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const pickOutputDirectory = async (): Promise<string | null> => {
    if (pickingOutputDirectory || submitting) return null;
    setPickingOutputDirectory(true);
    setError('');
    try {
      const selected = await open({
        defaultPath: outputDirectory ?? undefined,
        directory: true,
        multiple: false,
        recursive: true,
        title: 'Chọn thư mục lưu video đã cắt',
      });
      if (typeof selected === 'string') {
        localStorage.setItem(OUTPUT_DIRECTORY_STORAGE_KEY, selected);
        setOutputDirectory(selected);
        return selected;
      }
      return null;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không chọn được thư mục lưu.');
      return null;
    } finally {
      setPickingOutputDirectory(false);
    }
  };
  const save = async () => {
    if (submitting) return;
    const ranges = collectCutRanges(segments, region, editingSegmentId);
    if (!ranges.length) {
      setError(`Chọn ít nhất ${MIN_VIDEO_SEG_SEC}s để cắt.`);
      return;
    }
    const destination = outputDirectory ?? await pickOutputDirectory();
    if (!destination) return;
    setSubmitting(true);
    setError('');
    setStatus(`Đang cắt ${ranges.length} đoạn…`);
    try {
      const results: VideoTrimResult[] = [];
      for (const [index, [startSec, endSec]] of ranges.entries()) {
        results.push(await onTrim({
          projectId: project.id,
          expectedUpdatedAtMs: project.updatedAtMs,
          sourcePath: item.path,
          startSec,
          endSec,
          outputFormat: format,
          customName: ranges.length > 1 ? `${name}_part${index + 1}` : name,
          outputDirectory: destination,
        }));
      }
      const paths = results.map(({ outputPath }) => outputPath);
      setStatus(`Đã lưu ${paths.length} video vào ${destination}.`);
      await onSaved(paths);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setStatus('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="viewer video-cutter creator-video-cutter">
      <ViewerBar file={entry}>
        <select aria-label="Định dạng video cắt" className="lib-select" value={format} onChange={(event) => setFormat(event.target.value as 'source' | 'mp4')} disabled={submitting}>
          <option value="source">Giữ định dạng gốc</option>
          <option value="mp4">MP4 tương thích</option>
        </select>
        <span className="bar-div" />
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>Huỷ</button>
        <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={submitting || pickingOutputDirectory || !duration}>
          <Icon name="scissors" size={16} /> {submitting ? 'Đang cắt…' : 'Cắt & Lưu'}
        </button>
      </ViewerBar>
      <div className="vc-body">
        <div className="vc-main">
          <div className="vc-player">
            <video
              ref={videoRef}
              src={source}
              onLoadedMetadata={(event) => {
                const next = Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0;
                initializeDuration(next);
              }}
              onTimeUpdate={(event) => {
                const video = event.currentTarget;
                const end = regionRef.current[1];
                if (!video.paused && video.currentTime >= end) {
                  video.pause();
                  video.currentTime = end;
                }
                setPosition(video.currentTime);
              }}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
            />
            <div className="vc-overlay"><button type="button" className={`vc-play${playing ? ' is-playing' : ''}`} onClick={togglePlay}><Icon name={playing ? 'pause' : 'play'} size={22} /></button><div className="vc-time">{formatTime(position)} / {formatTime(duration)}</div></div>
          </div>
          <div className="vc-readouts">
            <div className="ro"><span>Bắt đầu</span><b>{formatTime(region[0])}</b></div>
            <div className="ro hl"><span>Giữ đoạn này</span><b>{formatTime(region[1] - region[0])}</b></div>
            <div className="ro"><span>Kết thúc</span><b>{formatTime(region[1])}</b></div>
          </div>
          <div className="vc-timeline" onPointerLeave={closePrecisionWindow}>
            <div
              ref={trackRef}
              className="tl-track"
              title="Kéo trên timeline để chọn đoạn cắt"
              onPointerDown={onTrackPointerDown}
              onPointerMove={onTrackPointerMove}
              onPointerUp={onTrackPointerUp}
              onPointerCancel={onTrackPointerUp}
            >
              {duration ? (
                <div className="tl-frames creator-video-filmstrip" data-filmstrip-ready={framesReady}>
                  {Array.from({ length: 12 }, (_, index) => <canvas key={index} ref={(canvas) => { frameCanvasesRef.current[index] = canvas; }} aria-hidden />)}
                  {!framesReady ? <span className="tl-ph-txt">{framesLoading ? 'Đang tải preview…' : 'Chưa đọc được preview'}</span> : null}
                </div>
              ) : (
                <div className={`tl-frames tl-frames--placeholder${framesLoading ? ' is-loading' : ''}`}><span className="tl-ph-txt">{framesLoading ? 'Đang tải preview…' : 'Kéo timeline để chọn đoạn cắt'}</span></div>
              )}
              {segments.filter((segment) => segment.id !== editingSegmentId).map((segment, index) => (
                <div key={segment.id} className="tl-saved" style={{ left: `${pct(segment.a)}%`, width: `${pct(segment.b - segment.a)}%` }}>
                  <span className="tl-saved-label">#{index + 1}</span>
                </div>
              ))}
              <div className="tl-region" style={{ left: `${pct(region[0])}%`, width: `${pct(region[1] - region[0])}%` }} onPointerDown={dragRegion}>
                <span className="tl-handle l" onPointerDown={dragHandle('left')} />
                <span className="tl-handle r" onPointerDown={dragHandle('right')} />
              </div>
              <div className="tl-playhead" style={{ left: `${pct(position)}%` }} />
            </div>
            {precisionWindow ? (
              <div
                className="creator-video-precision"
                data-window-start-sec={precisionWindow.startSec}
                data-window-end-sec={precisionWindow.endSec}
              >
                <div className="creator-video-precision-head">
                  <b>Chỉnh chính xác</b>
                  <span>{formatTime(precisionWindow.startSec)} → {formatTime(precisionWindow.endSec)}</span>
                </div>
                <div
                  ref={precisionTrackRef}
                  className="creator-video-precision-track"
                  title="Kéo để chọn trong cửa sổ thời gian đã phóng"
                  onPointerDown={onPrecisionPointerDown}
                >
                  <div className="creator-video-precision-grid" />
                  {region[1] > precisionWindow.startSec && region[0] < precisionWindow.endSec ? (
                    <div
                      className="tl-region creator-video-precision-region"
                      style={{
                        left: `${percentInTimeWindow(Math.max(region[0], precisionWindow.startSec), precisionWindow)}%`,
                        width: `${percentInTimeWindow(Math.min(region[1], precisionWindow.endSec), precisionWindow) - percentInTimeWindow(Math.max(region[0], precisionWindow.startSec), precisionWindow)}%`,
                      }}
                    >
                      {region[0] >= precisionWindow.startSec && region[0] <= precisionWindow.endSec ? (
                        <span className="tl-handle l" style={{ pointerEvents: 'auto' }} onPointerDown={dragHandle('left', precisionWindow)} />
                      ) : null}
                      {region[1] >= precisionWindow.startSec && region[1] <= precisionWindow.endSec ? (
                        <span className="tl-handle r" style={{ pointerEvents: 'auto' }} onPointerDown={dragHandle('right', precisionWindow)} />
                      ) : null}
                    </div>
                  ) : null}
                  {position >= precisionWindow.startSec && position <= precisionWindow.endSec ? (
                    <div className="tl-playhead" style={{ left: `${percentInTimeWindow(position, precisionWindow)}%` }} />
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
          <div className="vc-controls">
            <button type="button" className="flat-btn" onClick={() => seek(position - 0.1)}>-0.1s</button>
            <button type="button" className="flat-btn" onClick={() => seek(position + 0.1)}>+0.1s</button>
            <button type="button" className="flat-btn" onClick={() => setStart(position)}>Đặt bắt đầu</button>
            <button type="button" className="flat-btn" onClick={() => setEnd(position)}>Đặt kết thúc</button>
            <button type="button" className="flat-btn" onClick={() => { seek(region[0]); void videoRef.current?.play(); }}><Icon name="play" size={14} /> Phát đoạn</button>
          </div>
          {error ? <div className="creator-video-cutter-error" role="alert">{error}</div> : null}
          {status ? <div className="creator-video-cutter-status" role="status">{status}</div> : null}
        </div>
        <aside className="vc-side"><div className="vc-side-head"><span>Các đoạn cắt <b>({segments.length})</b></span><div className="vc-side-head-actions">{editingSegmentId !== null ? <button type="button" className="mini-btn" onClick={startNewSegment}>Đoạn mới</button> : null}<button type="button" className="mini-btn" onClick={addSegment} disabled={!isValidVideoSegment(region[0], region[1]) || editingSegmentId !== null}><Icon name="plus" size={14} /> Thêm</button></div></div><div className="vc-seg-list">{editingSegmentId === null ? <div className="vc-seg is-draft is-on"><div className="vc-seg-top"><span>Đoạn đang chọn</span></div><div className="vc-seg-time">{formatTime(region[0])} → {formatTime(region[1])}</div></div> : null}{segments.map((segment, index) => <button type="button" className={`vc-seg is-saved${editingSegmentId === segment.id ? ' is-editing' : ''}`} key={segment.id} onClick={() => selectSegment(segment)}><div className="vc-seg-top"><span>{editingSegmentId === segment.id ? 'Đang sửa · ' : ''}Đoạn #{index + 1}</span><span role="button" tabIndex={0} className="seg-x" aria-label={`Bỏ đoạn ${index + 1}`} onClick={(event) => { event.stopPropagation(); if (editingSegmentIdRef.current === segment.id) setEditingSegment(null); setSegments((current) => current.filter(({ id }) => id !== segment.id)); }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); if (editingSegmentIdRef.current === segment.id) setEditingSegment(null); setSegments((current) => current.filter(({ id }) => id !== segment.id)); } }}><Icon name="x" size={13} /></span></div><div className="vc-seg-time">{formatTime(segment.a)} → {formatTime(segment.b)}</div></button>)}</div><div className="vc-side-foot"><label className="vc-outname"><span className="vc-outname-label">Tên file xuất</span><span className="vc-outname-field"><input className="vc-outname-input" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} /><span className="vc-outname-suffix">_cut.{format === 'mp4' ? 'mp4' : item.name.split('.').pop()}</span></span></label><div className="vc-out"><span className="vc-out-label"><Icon name="folder" size={13} /> Lưu vào</span><button type="button" className="vc-out-pick" aria-label="Chọn thư mục lưu video đã cắt" title={outputDirectory || 'Chọn thư mục lưu video đã cắt'} onClick={() => void pickOutputDirectory()} disabled={pickingOutputDirectory || submitting}><span className="vc-out-name">{outputDirectory ? folderName(outputDirectory) : 'Chọn thư mục'}</span><Icon name="chevron-right" size={13} /></button></div></div></aside>
      </div>
    </div>
  );
}
