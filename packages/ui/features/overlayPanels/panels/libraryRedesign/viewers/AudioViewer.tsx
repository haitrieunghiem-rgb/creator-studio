import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../libraryTopazIcons';
import { formatSize, sizeOf } from '../types';
import type { LibraryEntry } from '@ui/features/mediaStudio/library/useCreatorLibrary';
import { ViewerBar } from './ViewerBar';

export function AudioViewer({ entry, queue, getFileUrl, onClose, onReveal, onPick }: {
  entry: LibraryEntry;
  queue: LibraryEntry[];
  getFileUrl: (path: string) => Promise<string | null>;
  onClose: () => void;
  onReveal: () => void;
  onPick: (e: LibraryEntry) => void;
}) {
  const { t } = useTranslation();
  const audioRef = useRef<HTMLAudioElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [vol, setVol] = useState(0.9);

  useEffect(() => {
    let alive = true;
    setUrl(null); setPos(0); setDur(0); setPlaying(false);
    void getFileUrl(entry.path).then((u) => { if (alive) setUrl(u); });
    return () => { alive = false; };
  }, [entry.path, getFileUrl]);
  useEffect(() => { if (audioRef.current) audioRef.current.playbackRate = speed; }, [speed, url]);
  useEffect(() => { if (audioRef.current) audioRef.current.volume = vol; }, [vol, url]);

  const fallbackBars = useMemo(
    () => Array.from({ length: 120 }).map((_, i) => 14 + Math.abs(Math.sin(i * 0.42) * 70) + Math.abs(Math.cos(i * 0.17) * 22)),
    [entry.path],
  );
  const [peaks, setPeaks] = useState<number[] | null>(null);
  useEffect(() => {
    let alive = true;
    setPeaks(null);
    if (!url) return;
    (async () => {
      try {
        const resp = await fetch(url);
        const arr = await resp.arrayBuffer();
        const AC: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!AC) return;
        const ctx = new AC();
        const audioBuf = await ctx.decodeAudioData(arr);
        const data = audioBuf.getChannelData(0);
        const N = 120;
        const block = Math.max(1, Math.floor(data.length / N));
        const out: number[] = [];
        for (let i = 0; i < N; i++) {
          let max = 0;
          for (let j = 0; j < block; j++) { const v = Math.abs(data[i * block + j] || 0); if (v > max) max = v; }
          out.push(max);
        }
        void ctx.close();
        const peak = Math.max(...out, 0.01);
        if (alive) setPeaks(out.map((v) => 8 + (v / peak) * 92));
      } catch { /* fetch/decode fail → dùng bars trang trí */ }
    })();
    return () => { alive = false; };
  }, [url]);
  const bars = peaks || fallbackBars;
  const fmt = (frac: number) => {
    const s = Math.round(frac * (dur || 0));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };
  const seekTo = (frac: number) => {
    const a = audioRef.current;
    if (!a || !dur) return;
    a.currentTime = Math.max(0, Math.min(1, frac)) * dur;
    setPos(Math.max(0, Math.min(1, frac)));
  };
  const togglePlay = () => {
    const a = audioRef.current;
    if (!a || !url) return;
    if (a.paused) void a.play().catch(() => undefined);
    else a.pause();
  };

  return (
    <div className="viewer audio-player">
      <ViewerBar file={entry}>
        <button className="btn btn-ghost icon-only" onClick={onReveal} title={t('libraryPanel.viewer.reveal')} aria-label={t('libraryPanel.viewer.reveal')}><Icon name="folder-open" size={17} /></button>
        <span className="bar-div" />
        <button className="btn btn-ghost" onClick={onClose}><Icon name="x" size={16} /> {t('libraryPanel.viewer.close')}</button>
      </ViewerBar>
      <audio
        ref={audioRef}
        src={url || undefined}
        onTimeUpdate={(e) => { const a = e.currentTarget; if (a.duration) setPos(a.currentTime / a.duration); }}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <div className="ap-body">
        <div className="ap-main">
          <div className="ap-main-inner">
            {/* đơn sắc V2 — không vàng --secondary (màu chỉ cho nhấn/status/danger/fav) */}
            <div className="ap-disc" style={{ flexShrink: 0 }}><span className="ap-disc-ring" /><Icon name="audio-lines" size={40} color="var(--fg2)" /></div>
            <div className="ap-title">{entry.name}</div>
            <div className="ap-sub">{t('libraryPanel.viewer.audio')} · {(entry.ext || '').replace('.', '').toUpperCase()} · {formatSize(sizeOf(entry))}</div>
            <div className="ap-wave">
              {bars.map((h, i) => (
                <span key={i} className={'ap-bar' + (i / bars.length <= pos ? ' played' : '')} style={{ height: h + '%' }} onClick={() => seekTo(i / bars.length)} />
              ))}
              <div className="ap-cursor" style={{ left: pos * 100 + '%' }} />
            </div>
            <div className="ap-times"><span>{fmt(pos)}</span><span>{fmt(1)}</span></div>
            <div className="ap-transport">
              <button className="ap-ic" onClick={() => seekTo(pos - (dur ? 10 / dur : 0))} title={t('libraryPanel.viewer.back10')} aria-label={t('libraryPanel.viewer.back10')}><Icon name="rotate-ccw" size={20} /></button>
              <button className="ap-play" onClick={togglePlay} title={t(playing ? 'libraryPanel.viewer.pause' : 'libraryPanel.viewer.play')} aria-label={t(playing ? 'libraryPanel.viewer.pause' : 'libraryPanel.viewer.play')}><Icon name={playing ? 'pause' : 'play'} size={26} /></button>
              <button className="ap-ic" onClick={() => seekTo(pos + (dur ? 10 / dur : 0))} title={t('libraryPanel.viewer.forward10')} aria-label={t('libraryPanel.viewer.forward10')}><Icon name="rotate-cw" size={20} /></button>
            </div>
            <div className="ap-extras">
              <div className="ap-vol"><Icon name="volume-2" size={16} /><input type="range" min={0} max={100} value={vol * 100} onChange={(e) => setVol(+e.target.value / 100)} aria-label={t('libraryPanel.viewer.volume')} /></div>
              <div className="ap-speed">
                {[0.5, 1, 1.2, 1.5, 2].map((s) => (
                  <button key={s} className={'speed-chip' + (speed === s ? ' on' : '')} onClick={() => setSpeed(s)}>{s}×</button>
                ))}
              </div>
            </div>
          </div>
        </div>
        <aside className="ap-side">
          <div className="ap-side-head">{t('libraryPanel.viewer.audioQueue')}</div>
          <div className="ap-queue">
            {queue.map((q) => (
              <button key={q.path} className={'ap-track' + (q.path === entry.path ? ' is-on' : '')} onClick={() => onPick(q)}>
                <span className="ap-track-ic"><Icon name={q.path === entry.path && playing ? 'pause' : 'play'} size={14} /></span>
                <span className="ap-track-meta">
                  <span className="ap-track-name">{q.name}</span>
                  <span className="ap-track-sub">{formatSize(sizeOf(q))}</span>
                </span>
              </button>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
