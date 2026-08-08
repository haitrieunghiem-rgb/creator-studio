import { useEffect, useRef, useState } from 'react';
import { openUrl } from '@tauri-apps/plugin-opener';
import { AudioLines, Settings } from '@ui/icons/lucide';
import { creatorHost } from './creatorHost';
import type {
  CreatorProject,
  TtsCredentialStatus,
  VoiceSettings,
} from './contracts';
import './CreatorSettingsPanel.css';

type CreatorSettingsPanelProps = {
  open: boolean;
  project?: CreatorProject | null;
  onVoiceSettingsChange?: (settings: VoiceSettings) => void;
  onClose: () => void;
};

export function CreatorSettingsPanel({
  open,
  project,
  onVoiceSettingsChange,
  onClose,
}: CreatorSettingsPanelProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [minimaxStatus, setMinimaxStatus] = useState<TtsCredentialStatus | null>(null);
  const [minimaxApiKey, setMinimaxApiKey] = useState('');
  const [minimaxSaving, setMinimaxSaving] = useState(false);
  const [minimaxError, setMinimaxError] = useState('');
  const [associationError, setAssociationError] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const closeFromEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', closeFromEscape, true);
    return () => {
      window.removeEventListener('keydown', closeFromEscape, true);
      previousFocusRef.current?.focus();
    };
  }, [onClose, open]);

  useEffect(() => {
    if (!open) return;
    void creatorHost.ttsCredentialStatus()
      .then(setMinimaxStatus)
      .catch(() => setMinimaxStatus('unavailable'));
  }, [open]);

  if (!open) return null;

  return (
    <div className="creator-settings-overlay">
      <aside className="creator-settings-panel" role="dialog" aria-modal="true" aria-label="Cài đặt Creator Studio">
      <header>
        <div className="creator-settings-traffic" aria-label="Điều khiển cửa sổ Cài đặt">
          <button
            ref={closeRef}
            type="button"
            className="creator-settings-traffic-dot is-close"
            aria-label="Đóng Cài đặt"
            onClick={onClose}
          />
          <span className="creator-settings-traffic-dot is-minimize" aria-hidden="true" />
          <span className="creator-settings-traffic-dot is-zoom" aria-hidden="true" />
        </div>
        <h2>Cài đặt</h2>
        <span className="creator-settings-header-balance" aria-hidden="true" />
      </header>

      <div className="creator-settings-layout">
        <nav className="creator-settings-nav" aria-label="Nhóm cài đặt">
          <a href="#creator-settings-app">
            <Settings size={15} />
            <span>Ứng dụng</span>
          </a>
          <a href="#creator-settings-voice">
            <AudioLines size={15} />
            <span>Giọng đọc</span>
          </a>
        </nav>

        <div className="creator-settings-content">
          <section
            id="creator-settings-app"
            className="creator-settings-group"
            aria-labelledby="creator-settings-app-heading"
          >
            <header>
              <h3 id="creator-settings-app-heading">Ứng dụng</h3>
            </header>

      <section className="creator-settings-card" aria-labelledby="creator-open-source-heading">
        <div className="creator-settings-section-title">
          <h3 id="creator-open-source-heading">Mã nguồn mở</h3>
          <span className="creator-update-state is-current">MIT</span>
        </div>
        <p className="creator-update-notes">Source, issue tracker và hướng dẫn đóng góp được công khai trên GitHub.</p>
        <div className="creator-settings-actions">
          <button type="button" onClick={() => void openUrl('https://github.com/haitrieunghiem-rgb/creator-studio')}>Mở GitHub</button>
        </div>
      </section>
      <section className="creator-settings-card" aria-labelledby="creator-file-associations-heading">
        <div className="creator-settings-section-title">
          <h3 id="creator-file-associations-heading">Mở tệp</h3>
        </div>
        {associationError ? <p className="creator-provider-error" role="alert">{associationError}</p> : null}
        <div className="creator-settings-actions">
          <button type="button" onClick={() => {
            setAssociationError('');
            void openUrl('ms-settings:defaultapps')
              .catch((reason: unknown) => setAssociationError(reason instanceof Error ? reason.message : String(reason)));
          }}>Mở cài đặt Windows</button>
        </div>
      </section>
          </section>

          <section
            id="creator-settings-voice"
            className="creator-settings-group"
            aria-labelledby="creator-settings-voice-heading"
          >
            <header>
              <h3 id="creator-settings-voice-heading">Giọng đọc</h3>
            </header>

      <section className="creator-settings-card" aria-labelledby="creator-minimax-heading">
        <div className="creator-settings-section-title">
          <h3 id="creator-minimax-heading">MiniMax</h3>
          <span className={`creator-update-state is-${minimaxStatus === 'configured' ? 'current' : 'idle'}`}>
            {!minimaxStatus ? 'Đang kiểm tra' : minimaxStatus === 'configured' ? 'Đã kết nối' : 'Chưa có key'}
          </span>
        </div>
        <div className="creator-provider-fields">
          <label>API key<input aria-label="MiniMax API key" type="password" autoComplete="off" placeholder={minimaxStatus === 'configured' ? 'Giữ key hiện tại' : ''} value={minimaxApiKey} maxLength={4096} onChange={(event) => setMinimaxApiKey(event.target.value)} /></label>
          <label>Model<select aria-label="MiniMax model" value={project?.voice.settings.model ?? 'speech-2.8-hd'} disabled={!project || !onVoiceSettingsChange} onChange={(event) => project && onVoiceSettingsChange?.({ ...project.voice.settings, model: event.target.value })}>
            <option value="speech-2.8-hd">speech-2.8-hd</option>
            <option value="speech-2.8-turbo">speech-2.8-turbo</option>
            <option value="speech-2.6-hd">speech-2.6-hd</option>
            <option value="speech-2.6-turbo">speech-2.6-turbo</option>
          </select></label>
          <label>Tốc độ<input aria-label="Tốc độ MiniMax" type="number" min="0.5" max="2" step="0.05" value={project?.voice.settings.speed ?? 1} disabled={!project || !onVoiceSettingsChange} onChange={(event) => {
            const speed = event.currentTarget.valueAsNumber;
            if (project && Number.isFinite(speed) && speed >= 0.5 && speed <= 2) {
              onVoiceSettingsChange?.({ ...project.voice.settings, speed });
            }
          }} /></label>
          <label>Âm lượng<input aria-label="Âm lượng MiniMax" type="number" min="0" max="10" step="0.1" value={project?.voice.settings.volume ?? 1} disabled={!project || !onVoiceSettingsChange} onChange={(event) => {
            const volume = event.currentTarget.valueAsNumber;
            if (project && Number.isFinite(volume) && volume >= 0 && volume <= 10) {
              onVoiceSettingsChange?.({ ...project.voice.settings, volume });
            }
          }} /></label>
          <label className="creator-provider-wide">Voice ID<input aria-label="MiniMax voice ID" value={project?.voice.settings.voiceId ?? ''} disabled={!project || !onVoiceSettingsChange} maxLength={160} onChange={(event) => project && onVoiceSettingsChange?.({ ...project.voice.settings, voiceId: event.target.value })} /></label>
        </div>
        {minimaxError ? <p className="creator-provider-error" role="alert">{minimaxError}</p> : null}
        <div className="creator-settings-actions">
          <button className="creator-settings-primary" type="button" disabled={minimaxSaving || !minimaxApiKey.trim()} onClick={() => {
            setMinimaxSaving(true);
            setMinimaxError('');
            void creatorHost.saveTtsApiKey(minimaxApiKey)
              .then((status) => { setMinimaxStatus(status); setMinimaxApiKey(''); })
              .catch((reason: unknown) => setMinimaxError(reason instanceof Error ? reason.message : String(reason)))
              .finally(() => setMinimaxSaving(false));
          }}>{minimaxSaving ? 'Đang lưu…' : 'Lưu key'}</button>
        </div>
      </section>
          </section>
        </div>
      </div>
      </aside>
    </div>
  );
}
