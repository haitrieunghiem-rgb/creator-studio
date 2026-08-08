import { useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Loader2, Sparkles } from '@ui/icons/lucide';
import type { CreatorProject } from './contracts';
import { CreatorAiDataCenter } from './CreatorAiDataCenter';
import { CreatorAiContextTabs, type CreatorAiView } from './CreatorAiContextTabs';
import { createCreatorScriptDocumentFromPlainText } from './creatorScriptDocument';
import {
  codexTotalTokens,
  type CreatorAiStatus,
  type ScriptIdea,
  type ScriptIntelligenceOperation,
  type ScriptIntelligenceResult,
} from './creatorIntelligence';
import { creatorIntelligenceHost } from './creatorIntelligenceHost';
import './creatorAiContextPanel.css';

function message(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}

function tokens(value: number): string {
  return new Intl.NumberFormat('vi-VN').format(value);
}

const OPERATION_LABELS: Record<string, string> = {
  director: 'Tự dựng',
  'script-analyze': 'Phân tích kịch bản',
  'script-draft': 'Viết kịch bản',
  'script-ideas': 'Tạo ý tưởng',
  'script-learning': 'Học từ chỉnh sửa',
  'temporal-refine': 'Chọn khoảnh khắc',
};

function operationLabel(operation: string): string {
  return OPERATION_LABELS[operation] ?? 'Tác vụ AI';
}

export function CreatorAiContextPanel({
  project,
  busy,
  onPrepareProject,
  onAiBusyChange,
  onVersionDirtyChange,
  onPatch,
}: {
  project: CreatorProject;
  busy: boolean;
  onPrepareProject: (projectId: string) => Promise<CreatorProject>;
  onAiBusyChange: (busy: boolean) => void;
  onVersionDirtyChange?: (dirty: boolean) => void;
  onPatch: (patch: Partial<CreatorProject>) => void;
}) {
  const runningRef = useRef(false);
  const projectIdRef = useRef(project.id);
  const busyStateRef = useRef({ projectId: project.id, busy });
  projectIdRef.current = project.id;
  const [status, setStatus] = useState<CreatorAiStatus | null>(null);
  const [versionLabel, setVersionLabel] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [instruction, setInstruction] = useState('');
  const [result, setResult] = useState<ScriptIntelligenceResult | null>(null);
  const [view, setView] = useState<CreatorAiView>('write');
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const tabId = useId();

  useEffect(() => {
    let active = true;
    setStatus(null);
    setVersionLabel('');
    setSourceText('');
    setInstruction('');
    setResult(null);
    setView('write');
    setError('');
    void creatorIntelligenceHost.status(project.id).then((next) => {
      if (!active) return;
      setStatus(next);
      setVersionLabel(next.activeKnowledge?.versionLabel ?? '');
      setSourceText(next.activeKnowledge?.sourceText ?? '');
      setView(next.activeKnowledge ? 'write' : 'data');
    }).catch((reason) => active && setError(message(reason)));
    return () => { active = false; };
  }, [project.id]);

  useEffect(() => {
    const previous = busyStateRef.current;
    busyStateRef.current = { projectId: project.id, busy };
    if (busy || previous.projectId !== project.id || !previous.busy) return;
    let active = true;
    const projectId = project.id;
    void creatorIntelligenceHost.status(projectId).then((nextStatus) => {
      if (active && projectIdRef.current === projectId) setStatus(nextStatus);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [busy, project.id]);

  const begin = (operation: string): boolean => {
    if (runningRef.current) return false;
    runningRef.current = true;
    setPending(operation);
    onAiBusyChange(true);
    return true;
  };

  const finish = () => {
    runningRef.current = false;
    setPending('');
    onAiBusyChange(false);
  };

  const recordCorrection = async (
    saved: CreatorProject,
    provenance: NonNullable<CreatorAiStatus['pendingDraft']>,
    userNote: string,
  ) => {
    if (!saved.script.trim() || provenance.aiDraft === saved.script.trim()) {
      throw new Error('Bản sửa hiện tại chưa khác bản AI');
    }
    const learned = await creatorIntelligenceHost.recordCorrection({
      projectId: saved.id,
      expectedUpdatedAtMs: saved.updatedAtMs,
      knowledgeRevisionId: provenance.knowledgeRevisionId,
      draftId: provenance.id,
      aiDraft: provenance.aiDraft,
      finalScript: saved.script,
      userNote,
    });
    setStatus(learned.status);
    setResult(null);
  };

  const run = async (operation: ScriptIntelligenceOperation) => {
    if (versionDirty || !status?.activeKnowledge || pending || !begin(operation)) return;
    setError('');
    try {
      const saved = await onPrepareProject(project.id);
      if (canLearnCorrection && status.pendingDraft) {
        await recordCorrection(saved, status.pendingDraft, '');
      }
      const next = await creatorIntelligenceHost.run({
        projectId: saved.id,
        expectedUpdatedAtMs: saved.updatedAtMs,
        operation,
        instruction,
      });
      if (next.projectId !== saved.id || projectIdRef.current !== saved.id) return;
      setResult(next);
      void creatorIntelligenceHost.status(saved.id).then((nextStatus) => {
        if (projectIdRef.current === saved.id) setStatus(nextStatus);
      }).catch(() => undefined);
    } catch (reason) {
      setError(message(reason));
    } finally {
      finish();
    }
  };

  const saveVersion = async () => {
    if (!versionLabel.trim() || !sourceText.trim() || pending || !begin('version')) return;
    setError('');
    try {
      const saved = await onPrepareProject(project.id);
      const next = await creatorIntelligenceHost.putKnowledge({
        projectId: saved.id,
        expectedUpdatedAtMs: saved.updatedAtMs,
        versionLabel: versionLabel.trim(),
        sourceText: sourceText.trim(),
      });
      setStatus(next);
      setResult(null);
    } catch (reason) {
      setError(message(reason));
    } finally {
      finish();
    }
  };

  const reuseLatestVersion = async () => {
    const reusable = status?.reusableKnowledge;
    if (!reusable || pending || !begin('version-bind')) return;
    setError('');
    try {
      const saved = await onPrepareProject(project.id);
      const next = await creatorIntelligenceHost.putKnowledge({
        projectId: saved.id,
        expectedUpdatedAtMs: saved.updatedAtMs,
        versionLabel: reusable.versionLabel,
        sourceText: reusable.sourceText,
      });
      setStatus(next);
      setVersionLabel(reusable.versionLabel);
      setSourceText(reusable.sourceText);
      setResult(null);
    } catch (reason) {
      setError(message(reason));
    } finally {
      finish();
    }
  };

  const applyIdea = (idea: ScriptIdea) => {
    if (!resultIsCurrent) return;
    onPatch({
      brief: `${idea.title}\n${idea.angle}\nHook: ${idea.hook}\n${idea.outline}`,
    });
  };

  const applyDraft = async () => {
    const script = result?.output.scriptDraft.trim();
    const draftId = result?.draftId;
    if (!script || !draftId || !resultIsCurrent || pending || !begin('draft-apply')) return;
    setError('');
    try {
      flushSync(() => {
        onPatch({
          script,
          scriptDocument: createCreatorScriptDocumentFromPlainText(script, project.scriptDocument),
        });
      });
      const saved = await onPrepareProject(project.id);
      setStatus(await creatorIntelligenceHost.markDraftApplied({
        projectId: saved.id,
        expectedUpdatedAtMs: saved.updatedAtMs,
        draftId,
      }));
    } catch (reason) {
      setError(message(reason));
    } finally {
      finish();
    }
  };

  const addVoiceSample = async () => {
    if (!project.script.trim() || pending || !begin('voice')) return;
    setError('');
    try {
      const saved = await onPrepareProject(project.id);
      setStatus(await creatorIntelligenceHost.addVoiceSample(saved.id, saved.updatedAtMs));
    } catch (reason) {
      setError(message(reason));
    } finally {
      finish();
    }
  };

  const learnCorrection = async () => {
    const provenance = status?.pendingDraft;
    if (provenance?.state !== 'applied' || !project.script.trim()
      || provenance.aiDraft === project.script.trim()
      || provenance.projectId !== project.id
      || provenance.knowledgeRevisionId !== status?.activeKnowledge?.id
      || pending || !begin('learning')) return;
    setError('');
    try {
      const saved = await onPrepareProject(project.id);
      await recordCorrection(saved, provenance, instruction);
    } catch (reason) {
      setError(message(reason));
    } finally {
      finish();
    }
  };

  const toggleLearning = async (learningId: string, enabled: boolean) => {
    if (pending || !begin(learningId)) return;
    setError('');
    try {
      setStatus(await creatorIntelligenceHost.setLearningEnabled(project.id, learningId, enabled));
    } catch (reason) {
      setError(message(reason));
    } finally {
      finish();
    }
  };

  const versionDirty = versionLabel.trim() !== (status?.activeKnowledge?.versionLabel ?? '')
    || sourceText.trim() !== (status?.activeKnowledge?.sourceText ?? '');
  useEffect(() => {
    onVersionDirtyChange?.((status === null && !error) || versionDirty);
  }, [error, onVersionDirtyChange, status, versionDirty]);
  useEffect(() => () => onVersionDirtyChange?.(false), [onVersionDirtyChange]);

  const disabled = busy || Boolean(pending);

  const resultIsCurrent = result?.sourceUpdatedAtMs === project.updatedAtMs
    && result.projectId === project.id
    && result.knowledgeRevisionId === status?.activeKnowledge?.id
    && !versionDirty;
  const exactUsage = result ? codexTotalTokens(result.usage) : null;
  const autoCutFlow = status?.lastUsageFlow;
  const lastProjectRun = status?.usage.lastRun?.projectId === project.id
    ? status.usage.lastRun
    : null;
  const activeKnowledgeId = status?.activeKnowledge?.id;
  const currentVersionLearnings = activeKnowledgeId
    ? status?.learnings.filter((item) => (
      item.kind === 'editorial' || item.knowledgeRevisionId === activeKnowledgeId
    )) ?? []
    : [];
  const promptActiveLearnings = currentVersionLearnings.filter((item) => item.enabled).slice(-20);
  const recentDisabledLearnings = currentVersionLearnings.filter((item) => !item.enabled).slice(-20);
  const visibleLearningIds = new Set([
    ...promptActiveLearnings.map((item) => item.id),
    ...recentDisabledLearnings.map((item) => item.id),
  ]);
  const visibleLearnings = currentVersionLearnings
    .filter((item) => visibleLearningIds.has(item.id))
    .sort((left, right) => right.createdAtMs - left.createdAtMs || right.id.localeCompare(left.id));
  const activeLessons = promptActiveLearnings.length;
  const correctionCapacityReached = (status?.correctionCount ?? 0) >= 50;
  const canLearnCorrection = Boolean(status?.pendingDraft?.state === 'applied'
    && !versionDirty
    && status.pendingDraft.projectId === project.id
    && status.pendingDraft.knowledgeRevisionId === activeKnowledgeId
    && status.pendingDraft.aiDraft !== project.script.trim()
    && project.script.trim()
    && !correctionCapacityReached);

  return (
    <section className="creator-ai-context" aria-label="AI Director">
      <header className="creator-ai-context__summary">
        <span><Sparkles size={14} /><strong>AI Director</strong></span>
        <small>{status?.activeKnowledge?.versionLabel ?? 'Chưa có tham chiếu'} · {activeLessons} bài học</small>
      </header>
      <CreatorAiContextTabs tabId={tabId} view={view} onViewChange={setView} />
      <div className="creator-ai-context__body">
        {autoCutFlow?.runCount || exactUsage !== null || status?.usage.runCount ? (
          <div className="creator-ai-context__estimate">
            {autoCutFlow?.runCount ? (
              <span>Tự cắt · {tokens(codexTotalTokens(autoCutFlow.usage))} token · {autoCutFlow.runCount} lượt</span>
            ) : null}
            {exactUsage === null
              ? lastProjectRun ? (
                <span>{operationLabel(lastProjectRun.operation)} · {tokens(codexTotalTokens(lastProjectRun.usage))} token</span>
              ) : null
              : <span>Kết quả · {tokens(exactUsage)} token</span>}
            {status?.usage.runCount ? (
              <span>Tổng · {tokens(status.usage.totalTokens)} token · {status.usage.runCount} lượt</span>
            ) : null}
          </div>
        ) : null}
        {view === 'data' ? (
          <CreatorAiDataCenter
            tabId={tabId}
            status={status}
            projectScript={project.script}
            disabled={disabled}
            pending={pending}
            versionLabel={versionLabel}
            sourceText={sourceText}
            versionDirty={versionDirty}
            correctionCapacityReached={correctionCapacityReached}
            canLearnCorrection={canLearnCorrection}
            visibleLearnings={visibleLearnings}
            setVersionLabel={setVersionLabel}
            setSourceText={setSourceText}
            onSaveVersion={() => void saveVersion()}
            onReuseLatestVersion={() => void reuseLatestVersion()}
            onAddVoiceSample={() => void addVoiceSample()}
            onLearnCorrection={() => void learnCorrection()}
            onToggleLearning={(learningId, enabled) => void toggleLearning(learningId, enabled)}
          />
        ) : (
          <div
            className="creator-ai-context__panel"
            role="tabpanel"
            id={`${tabId}-write-panel`}
            aria-labelledby={`${tabId}-write-tab`}
          >
            <textarea
              className="creator-ai-context__instruction"
              aria-label="Chỉ dẫn nội dung"
              value={instruction}
              maxLength={20_000}
              rows={3}
              placeholder="Mục tiêu, khán giả hoặc góc muốn thử…"
              disabled={disabled}
              onChange={(event) => setInstruction(event.target.value)}
            />
            <div className="creator-ai-context__actions">
              <button type="button" disabled={disabled || versionDirty || !status?.activeKnowledge} onClick={() => void run('ideas')}>Ý tưởng</button>
              <button type="button" disabled={disabled || versionDirty || !status?.activeKnowledge || !project.script.trim()} onClick={() => void run('analyze')}>Phân tích</button>
              <button type="button" disabled={disabled || versionDirty || !status?.activeKnowledge} onClick={() => void run('script')}>Viết</button>
            </div>
            {result ? (
              <div className="creator-ai-result" aria-live="polite">
                <strong>{result.output.summary}</strong>
                {result.output.ideas.map((idea) => (
                  <article key={JSON.stringify([idea.title, idea.angle, idea.hook, idea.outline])}>
                    <b>{idea.title}</b><span>{idea.angle}</span><em>{idea.hook}</em>
                    <button type="button" disabled={!resultIsCurrent} onClick={() => applyIdea(idea)}>Dùng làm brief</button>
                  </article>
                ))}
                {result.output.findings.map((finding) => (
                  <article key={`${finding.section}-${finding.problem}`}>
                    <b>{finding.section} · {finding.severity}</b>
                    <span>{finding.problem}</span><em>{finding.suggestion}</em>
                  </article>
                ))}
                {result.output.scriptDraft ? (
                  <>
                    <textarea readOnly aria-label="Bản kịch bản AI" rows={8} value={result.output.scriptDraft} />
                    <button type="button" disabled={!resultIsCurrent} onClick={applyDraft}>
                      Thay bản hiện tại
                    </button>
                  </>
                ) : null}
                {result.output.factChecks.length ? <p>Cần kiểm tra: {result.output.factChecks.join(' · ')}</p> : null}
              </div>
            ) : null}
          </div>
        )}
        {pending && pending !== 'version' ? <p className="creator-ai-context__pending"><Loader2 className="spin" size={13} /> Đang xử lý…</p> : null}
        {error ? <p className="creator-ai-context__error" role="alert">{error}</p> : null}
      </div>
    </section>
  );
}
