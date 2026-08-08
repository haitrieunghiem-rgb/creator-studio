import { useState } from 'react';
import { Key as KeyRound, Loader2 as LoaderCircle, Mic as Mic2, RotateCcw, Square } from '@ui/icons/lucide';
import type {
  TtsCredentialStatus,
  TtsJobEvent,
  VoiceSettings,
} from './contracts';

const voiceModels = [
  'speech-2.8-hd',
  'speech-2.8-turbo',
  'speech-2.6-hd',
  'speech-2.6-turbo',
] as const;

function progressLabel(event: TtsJobEvent | null): string {
  if (!event) return '';
  switch (event.type) {
    case 'started': return `Chuẩn bị ${event.totalScenes} cảnh`;
    case 'scene-skipped': return `Bỏ qua cảnh ${event.sceneId} không có lời đọc`;
    case 'scene-started': return `Đang tạo giọng cảnh ${event.sceneId}`;
    case 'cache-hit': return `Dùng lại giọng đã xác minh · ${event.sceneId}`;
    case 'cache-rejected': return `Cache cảnh ${event.sceneId} không hợp lệ, đang tạo lại`;
    case 'provider-attempt': return `MiniMax đang xử lý ${event.sceneId} · lần ${event.attempt}/${event.max}`;
    case 'duration-retry': return `Đang thử lại cảnh ${event.sceneId} do thời lượng bất thường`;
    case 'scene-ready': return `Đã xong giọng cảnh ${event.sceneId}`;
    case 'completed': return `Hoàn tất ${event.artifactCount} voice artifact`;
    case 'canceled': return 'Đã hủy tạo giọng';
    case 'failed': return event.sceneId ? `Tạo giọng lỗi tại ${event.sceneId}` : 'Tạo giọng chưa thành công';
  }
}

export function VoiceControls({
  settings,
  credentialStatus,
  progress,
  running,
  busy,
  retryAvailable,
  onSettingsChange,
  onSaveApiKey,
  onCancel,
  onRetry,
}: {
  settings: VoiceSettings;
  credentialStatus: TtsCredentialStatus | null;
  progress: TtsJobEvent | null;
  running: boolean;
  busy: boolean;
  retryAvailable: boolean;
  onSettingsChange: (settings: VoiceSettings) => void;
  onSaveApiKey: (apiKey: string) => Promise<boolean>;
  onCancel: () => Promise<boolean>;
  onRetry: () => Promise<boolean>;
}) {
  const [apiKey, setApiKey] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const needsKey = credentialStatus === 'missing' || credentialStatus === 'unavailable';

  const saveKey = async () => {
    const value = apiKey.trim();
    if (!value || savingKey) return;
    setSavingKey(true);
    try {
      if (await onSaveApiKey(value)) setApiKey('');
    } finally {
      setSavingKey(false);
    }
  };

  return (
    <section className="voice-controls" aria-label="Giọng đọc AI">
      <div className="voice-title">
        <span><Mic2 size={14} /> Giọng đọc</span>
        <small className={`credential-state ${credentialStatus ?? 'checking'}`}>
          {credentialStatus === 'configured' && 'Đã cấu hình'}
          {credentialStatus === 'missing' && 'Thiếu API key'}
          {credentialStatus === 'unavailable' && 'Kho key chưa sẵn sàng'}
          {credentialStatus === null && 'Đang kiểm tra…'}
        </small>
      </div>

      <div className="voice-grid">
        <label>
          Model
          <select
            aria-label="Model giọng"
            disabled={busy}
            value={settings.model}
            onChange={(event) => onSettingsChange({ ...settings, model: event.target.value })}
          >
            {!voiceModels.includes(settings.model as typeof voiceModels[number]) && (
              <option value={settings.model}>{settings.model}</option>
            )}
            {voiceModels.map((model) => <option value={model} key={model}>{model}</option>)}
          </select>
        </label>
        <label>
          Voice ID
          <input
            aria-label="Voice ID"
            disabled={busy}
            value={settings.voiceId}
            maxLength={160}
            onChange={(event) => onSettingsChange({ ...settings, voiceId: event.target.value })}
          />
        </label>
        <label className="voice-speed">
          Tốc độ <output>{settings.speed.toFixed(2)}×</output>
          <input
            aria-label="Tốc độ giọng"
            type="range"
            min="0.5"
            max="2"
            step="0.05"
            disabled={busy}
            value={settings.speed}
            onChange={(event) => onSettingsChange({ ...settings, speed: Number(event.target.value) })}
          />
        </label>
      </div>

      {needsKey && (
        <div className="credential-entry">
          <label>
            MiniMax API key
            <span><KeyRound size={13} /> Chỉ lưu trong kho bảo mật của hệ điều hành</span>
            <input
              aria-label="MiniMax API key"
              type="password"
              autoComplete="off"
              disabled={busy || savingKey}
              value={apiKey}
              maxLength={4_096}
              onChange={(event) => setApiKey(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void saveKey();
              }}
            />
          </label>
          <button type="button" disabled={busy || savingKey || !apiKey.trim()} onClick={() => void saveKey()}>
            {savingKey ? <LoaderCircle className="spin" size={13} /> : <KeyRound size={13} />}
            Lưu API key
          </button>
        </div>
      )}

      {(running || progress) && (
        <div className="voice-progress" role="status" aria-live="polite">
          <span>{progressLabel(progress) || 'AI đang chuẩn bị giọng đọc…'}</span>
          {running && (
            <button type="button" onClick={() => void onCancel()}>
              <Square size={11} /> Hủy tạo giọng
            </button>
          )}
        </div>
      )}

      {retryAvailable && !running && (
        <div className="voice-retry">
          <span>Scene plan hiện tại còn lời đọc chưa được tạo.</span>
          <button type="button" disabled={busy} onClick={() => void onRetry()}>
            <RotateCcw size={12} /> Thử lại tạo giọng
          </button>
        </div>
      )}
    </section>
  );
}
