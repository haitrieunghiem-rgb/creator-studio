import type { CreatorProject, TtsJobEvent } from './contracts';

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function replaceProject(
  projects: CreatorProject[],
  next: CreatorProject,
): CreatorProject[] {
  const found = projects.some((project) => project.id === next.id);
  if (!found) return [next, ...projects];
  return projects.map((project) => project.id === next.id ? next : project);
}

export function ttsProgressStatus(event: TtsJobEvent): string | null {
  switch (event.type) {
    case 'started': return `AI đang tạo giọng cho ${event.totalScenes} cảnh…`;
    case 'scene-started': return `Đang tạo giọng cảnh ${event.sceneId}…`;
    case 'cache-hit': return `Đã dùng lại giọng đã xác minh cho cảnh ${event.sceneId}`;
    case 'duration-retry': return `Giọng cảnh ${event.sceneId} dài bất thường, AI đang thử lại…`;
    case 'scene-ready': return `Đã tạo xong giọng cảnh ${event.sceneId}`;
    case 'completed': return `Đã tạo ${event.artifactCount} voice artifact`;
    case 'canceled': return 'Đã hủy tạo giọng';
    case 'failed': return 'Tạo giọng chưa thành công';
    default: return null;
  }
}
