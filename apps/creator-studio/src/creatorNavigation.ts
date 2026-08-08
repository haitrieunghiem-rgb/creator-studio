import type { CreatorProject } from './contracts';
import { getCurrentWorkflowRun } from './workflowRunState';

export function getStudioWorkspaceBlockReason(
  project: CreatorProject | null,
): string {
  if (project?.workflow) {
    const run = getCurrentWorkflowRun(project);
    if (!run) return 'Workflow đã thay đổi hoặc chưa chạy; hãy chạy workflow trước khi mở Studio.';
    const assetsById = new Map(project.assets.map((asset) => [asset.id, asset]));
    const boundIds = new Set(run.sourceBindings.map((binding) => binding.assetId));
    const bindingsAreCurrent = boundIds.size === run.sourceBindings.length
      && run.sourceBindings.every((binding) => {
        const asset = assetsById.get(binding.assetId);
        return asset?.path === binding.canonicalPath
          && asset.sizeBytes === binding.sizeBytes
          && binding.modifiedAtMs > 0
          && /^[a-f\d]{64}$/i.test(binding.sha256);
      });
    return bindingsAreCurrent
      ? ''
      : 'Nguồn media của workflow không còn khớp Library; hãy Quét lại và chạy workflow.';
  }
  if (!project?.directorPlan) return '';
  if (project.directorPlan.status === 'needs-clarification') {
    return 'Trả lời điều AI Director đang hỏi ở Kịch bản trước khi mở Studio.';
  }
  if (project.directorPlan.generationInputHash !== project.currentInputHash) {
    return 'Project đã thay đổi; hãy để AI dựng lại trước khi mở Studio.';
  }
  const available = new Set(project.assets.map((asset) => asset.id));
  const referencedIds = new Set(project.directorPlan.scenes.flatMap((scene) => (
    scene.assetUses.map((use) => use.assetId)
  )));
  if ([...referencedIds].some((assetId) => !available.has(assetId))) {
    return 'Library đã thay đổi; hãy để AI dựng lại trước khi mở Studio.';
  }
  if (referencedIds.size === 0) return '';
  const assetsById = new Map(project.assets.map((asset) => [asset.id, asset]));
  const bindings = project.directorPlan.sourceBindings ?? [];
  const boundIds = new Set(bindings.map((binding) => binding.assetId));
  const bindingsAreExact = bindings.length === referencedIds.size
    && boundIds.size === bindings.length
    && bindings.every((binding) => {
      const asset = assetsById.get(binding.assetId);
      return referencedIds.has(binding.assetId)
        && asset?.path === binding.canonicalPath
        && asset.sizeBytes === binding.sizeBytes
        && binding.modifiedAtMs > 0
        && /^[a-f\d]{64}$/i.test(binding.sha256);
    });
  return bindingsAreExact
    ? ''
    : 'Nguồn media của bản dựng cũ chưa được khóa; hãy Quét lại Library và Tự dựng lại trước khi mở Studio.';
}
