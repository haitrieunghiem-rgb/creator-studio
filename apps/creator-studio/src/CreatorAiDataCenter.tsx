import type { Dispatch, SetStateAction } from 'react';
import { Loader2 } from '@ui/icons/lucide';
import type { CreatorAiStatus, CreatorLearning } from './creatorIntelligence';

function historyTime(value: number): string {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value));
}

const DRAFT_LABELS = {
  generated: 'Đã tạo',
  applied: 'Đã áp dụng',
  learned: 'Đã học',
} as const;

export function CreatorAiDataCenter({
  tabId,
  status,
  projectScript,
  disabled,
  pending,
  versionLabel,
  sourceText,
  versionDirty,
  correctionCapacityReached,
  canLearnCorrection,
  visibleLearnings,
  setVersionLabel,
  setSourceText,
  onSaveVersion,
  onReuseLatestVersion,
  onAddVoiceSample,
  onLearnCorrection,
  onToggleLearning,
}: {
  tabId: string;
  status: CreatorAiStatus | null;
  projectScript: string;
  disabled: boolean;
  pending: string;
  versionLabel: string;
  sourceText: string;
  versionDirty: boolean;
  correctionCapacityReached: boolean;
  canLearnCorrection: boolean;
  visibleLearnings: CreatorLearning[];
  setVersionLabel: Dispatch<SetStateAction<string>>;
  setSourceText: Dispatch<SetStateAction<string>>;
  onSaveVersion: () => void;
  onReuseLatestVersion: () => void;
  onAddVoiceSample: () => void;
  onLearnCorrection: () => void;
  onToggleLearning: (learningId: string, enabled: boolean) => void;
}) {
  const pendingDraft = status?.pendingDraft;
  const waitingForEdit = pendingDraft?.state === 'applied'
    && pendingDraft.aiDraft.trim() === projectScript.trim();

  return (
    <div
      className="creator-ai-context__panel"
      role="tabpanel"
      id={`${tabId}-data-panel`}
      aria-labelledby={`${tabId}-data-tab`}
    >
      {status ? (
        <div className="creator-ai-context__data-stats" aria-label="Tổng quan dữ liệu AI">
          <span>{status.knowledgeRevisionCount} phiên bản</span>
          <span>{status.voiceSampleCount}/20 mẫu giọng</span>
          <span>{status.correctionCount}/50 bản sửa</span>
          <span>{status.draftHistory.length} bản nháp AI</span>
        </div>
      ) : null}
      {pendingDraft ? (
        <div className="creator-ai-draft-state" role="status">
          <strong>
            {pendingDraft.state === 'generated'
              ? 'Bản nháp chưa được áp dụng'
              : waitingForEdit ? 'Đang chờ bạn sửa' : 'Đã phát hiện bản sửa'}
          </strong>
          <span>{pendingDraft.preview}</span>
        </div>
      ) : null}
      <div className="creator-ai-context__version">
        <div className="creator-ai-context__version-row">
          <input
            aria-label="Tên gói tham chiếu"
            value={versionLabel}
            maxLength={80}
            placeholder="Ví dụ: Xu hướng tháng 8"
            disabled={disabled || status === null}
            onChange={(event) => setVersionLabel(event.target.value)}
          />
          <button
            type="button"
            disabled={disabled || status === null || !versionLabel.trim() || !sourceText.trim()}
            onClick={onSaveVersion}
          >
            {pending === 'version' ? <Loader2 className="spin" size={13} /> : null} Lưu gói
          </button>
          {status?.reusableKnowledge ? (
            <button type="button" disabled={disabled} onClick={onReuseLatestVersion}>
              Dùng {status.reusableKnowledge.versionLabel}
            </button>
          ) : null}
        </div>
        <textarea
          aria-label="Nội dung tham chiếu"
          value={sourceText}
          maxLength={200_000}
          rows={4}
          placeholder="Dán brief, guideline thương hiệu hoặc dữ liệu cần AI bám theo…"
          disabled={disabled || status === null}
          onChange={(event) => setSourceText(event.target.value)}
        />
        {versionDirty ? <small>Lưu gói tham chiếu để tiếp tục.</small> : null}
        {status?.directorContextStale && !versionDirty ? (
          <small>Timeline chưa dùng gói tham chiếu này.</small>
        ) : null}
      </div>
      <div className="creator-ai-learning">
        {correctionCapacityReached ? <small>Kho bản sửa đã đầy.</small> : null}
        <button
          type="button"
          disabled={disabled || !projectScript.trim() || (status?.voiceSampleCount ?? 20) >= 20}
          onClick={onAddVoiceSample}
        >
          Lưu mẫu giọng · {status?.voiceSampleCount ?? 0}/20
        </button>
        {canLearnCorrection ? (
          <button type="button" disabled={disabled || !projectScript.trim()} onClick={onLearnCorrection}>
            Học từ bản đã sửa
          </button>
        ) : null}
        {visibleLearnings.length ? (
          <div className="creator-ai-learning__rules" aria-label="Bài học AI của gói tham chiếu hiện tại">
            {visibleLearnings.map((learning) => (
              <div className="creator-ai-learning__rule" key={learning.id}>
                <span>{learning.rule}</span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onToggleLearning(learning.id, !learning.enabled)}
                >
                  {learning.enabled ? 'Tắt' : 'Dùng lại'}
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      {status && (
        status.knowledgeHistory.length
        || status.voiceSampleHistory.length
        || status.correctionHistory.length
        || status.draftHistory.length
      ) ? (
        <div className="creator-ai-history" aria-label="Lịch sử dữ liệu AI">
          {status.knowledgeHistory.length ? (
            <section>
              <h4>Gói tham chiếu</h4>
              <ul>
                {status.knowledgeHistory.map((item) => (
                  <li key={item.id}>
                    <strong>{item.versionLabel}{item.active ? ' · đang dùng' : ''}</strong>
                    <span>{item.preview}</span>
                    <small>{historyTime(item.createdAtMs)}</small>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {status.correctionHistory.length ? (
            <section>
              <h4>Bản sửa đã học</h4>
              <ul>
                {status.correctionHistory.map((item) => (
                  <li key={item.id}>
                    <strong>{item.lessonCount} bài học</strong>
                    <span>{item.finalScriptPreview}</span>
                    <small>{historyTime(item.createdAtMs)}</small>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {status.voiceSampleHistory.length ? (
            <section>
              <h4>Mẫu giọng</h4>
              <ul>
                {status.voiceSampleHistory.map((item) => (
                  <li key={item.id}>
                    <span>{item.preview}</span>
                    <small>{historyTime(item.createdAtMs)}</small>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {status.draftHistory.length ? (
            <section>
              <h4>Provenance bản nháp</h4>
              <ul>
                {status.draftHistory.map((item) => (
                  <li key={item.id}>
                    <strong>{DRAFT_LABELS[item.state]}</strong>
                    <span>{item.preview}</span>
                    <small>{historyTime(item.generatedAtMs)}</small>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
