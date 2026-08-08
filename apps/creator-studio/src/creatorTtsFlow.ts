import type {
  CreatorProject,
  TtsCredentialStatus,
  TtsJobEvent,
  WorkspaceId,
} from './contracts';
import { creatorHost } from './creatorHost';
import { errorMessage, ttsProgressStatus } from './creatorStudioState';
import { statusWithTemporalWarning } from './directorStatus';

export type CreatorTtsMode = 'director' | 'resume';

type CreatorTtsControls = {
  mode: CreatorTtsMode;
  temporalWarning?: string | null;
  setCredentialStatus: (status: TtsCredentialStatus) => void;
  setProgress: (event: TtsJobEvent | null) => void;
  setRunning: (running: boolean) => void;
  setStatus: (status: string) => void;
  setError: (error: string) => void;
  setWorkspace: (workspace: WorkspaceId) => void;
  commitProject: (project: CreatorProject) => void;
  beginRequest: (requestId: string, projectId: string) => void;
  acceptsProgress: (requestId: string) => boolean;
  isCancelRequested: () => boolean;
  finishRequest: (requestId: string) => void;
};

export function hasPendingCurrentNarration(project: CreatorProject | null): boolean {
  const plan = project?.directorPlan;
  if (!project || !plan || plan.status !== 'ready') return false;
  if (plan.generationInputHash !== project.currentInputHash) return false;

  const currentArtifacts = new Set(project.voice.artifacts
    .filter((artifact) => artifact.generationInputHash === project.currentInputHash)
    .map((artifact) => artifact.sceneId));
  return plan.scenes.some((scene) => (
    scene.narration.trim().length > 0 && !currentArtifacts.has(scene.id)
  ));
}

export async function runCreatorTts(
  project: CreatorProject,
  controls: CreatorTtsControls,
): Promise<boolean> {
  const plan = project.directorPlan;
  if (!plan || plan.status !== 'ready' || plan.generationInputHash !== project.currentInputHash) {
    return false;
  }
  if (controls.mode === 'resume' && !hasPendingCurrentNarration(project)) return false;

  const warning = controls.temporalWarning ?? null;
  let credential: TtsCredentialStatus;
  try {
    credential = await creatorHost.ttsCredentialStatus();
  } catch {
    credential = 'unavailable';
  }
  controls.setCredentialStatus(credential);
  controls.setWorkspace('script');

  if (controls.mode === 'resume' && credential !== 'configured') {
    controls.setError('');
    controls.setStatus(missingCredentialStatus(credential, warning));
    return false;
  }

  const requestId = globalThis.crypto.randomUUID();
  controls.beginRequest(requestId, project.id);
  controls.setProgress(null);
  controls.setRunning(true);
  controls.setStatus(`AI đang tạo giọng cho ${plan.scenes.length} cảnh…`);
  try {
    const voiced = await creatorHost.generateTts(
      project.id,
      project.updatedAtMs,
      requestId,
      (event) => {
        if (!controls.acceptsProgress(requestId)) return;
        controls.setProgress(event);
        const progressStatus = ttsProgressStatus(event);
        if (progressStatus) controls.setStatus(progressStatus);
      },
    );
    controls.commitProject(voiced);
    controls.setWorkspace('studio');
    controls.setStatus(successStatus(voiced, plan.scenes.length, controls.mode, warning));
    return true;
  } catch (reason) {
    controls.setWorkspace('script');
    if (controls.isCancelRequested()) {
      controls.setError('');
      controls.setStatus(statusWithTemporalWarning(
        'Đã hủy tạo giọng; scene plan của AI vẫn được giữ', warning));
    } else if (credential === 'missing' || credential === 'unavailable') {
      controls.setError('');
      controls.setStatus(missingCredentialStatus(credential, warning));
    } else {
      controls.setError(errorMessage(reason));
      controls.setStatus(statusWithTemporalWarning(
        'AI đã lập scene plan nhưng chưa tạo được giọng', warning));
    }
    return false;
  } finally {
    controls.finishRequest(requestId);
  }
}

function successStatus(
  project: CreatorProject,
  sceneCount: number,
  mode: CreatorTtsMode,
  warning: string | null,
): string {
  const artifactCount = project.voice.artifacts.filter((artifact) => (
    artifact.generationInputHash === project.currentInputHash
  )).length;
  if (mode === 'resume') {
    return artifactCount > 0
      ? `Đã tạo tiếp ${artifactCount} giọng và mở Studio`
      : 'Không có lời đọc cần tạo; đã mở Studio';
  }
  return statusWithTemporalWarning(artifactCount > 0
    ? `AI đã dựng ${sceneCount} cảnh và chuẩn bị ${artifactCount} giọng xong`
    : `AI đã dựng ${sceneCount} cảnh; không có lời đọc cần tạo`, warning);
}

function missingCredentialStatus(
  credential: Exclude<TtsCredentialStatus, 'configured'>,
  warning: string | null,
): string {
  return statusWithTemporalWarning(credential === 'missing'
    ? 'AI đã dựng scene plan; hãy lưu MiniMax API key để tự tạo giọng'
    : 'AI đã dựng scene plan; kho API key hiện chưa truy cập được', warning);
}
