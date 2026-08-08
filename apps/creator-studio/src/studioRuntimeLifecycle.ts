import {
  hasActiveStudioAiActivity,
  waitForStudioAiIdle,
} from '@v3/ai/studioAiActivity';
import { EditorCore } from '@v3/core';

export async function prepareStudioLinkedCloseRuntime(): Promise<{
  canClose: boolean;
  blocker?: 'export-active' | 'studio-ai-active';
}> {
  const editor = EditorCore.getExistingInstance();
  if (!editor) return { canClose: true };
  if (editor.project.getExportState().isExporting) {
    return { canClose: false, blocker: 'export-active' };
  }
  if (hasActiveStudioAiActivity()) {
    return { canClose: false, blocker: 'studio-ai-active' };
  }
  await editor.save.flush();
  return { canClose: true };
}

export async function flushStudioRuntime(): Promise<void> {
  await waitForStudioAiIdle();
  await EditorCore.getExistingInstance()?.save.flush();
}

export async function flushAndDestroyStudioRuntime(): Promise<void> {
  await waitForStudioAiIdle();
  const editor = EditorCore.getExistingInstance();
  if (!editor) return;
  if (editor.project.getExportState().isExporting) {
    throw new Error('Studio đang xuất; hãy chờ hoặc hủy export trước khi đóng');
  }
  await editor.project.prepareExit();
  await editor.save.flush();
  EditorCore.destroyInstance();
}
