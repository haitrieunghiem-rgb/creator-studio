import type {
  CreatorProject,
  StudioWorkflowRunArtifact,
  StudioWorkflowSelection,
} from './contracts';

function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .filter(([, child]) => child !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, child]) => [key, canonicalValue(child)]));
  }
  return value;
}

export function sameWorkflowSelection(
  left: StudioWorkflowSelection | null | undefined,
  right: StudioWorkflowSelection | null | undefined,
): boolean {
  return JSON.stringify(canonicalValue(left ?? null))
    === JSON.stringify(canonicalValue(right ?? null));
}

export function getCurrentWorkflowRun(project: CreatorProject): StudioWorkflowRunArtifact | null {
  if (!project.workflow) return null;
  const runs = project.workflowRuns ?? [];
  for (let index = runs.length - 1; index >= 0; index -= 1) {
    const run = runs[index];
    if (
      run.status === 'ready'
      && run.inputHash === project.currentInputHash
      && (run.output.kind === 'timeline-plan' || run.output.kind === 'short-v3-edl')
      && sameWorkflowSelection(run.workflow, project.workflow)
    ) {
      return run;
    }
  }
  return null;
}
