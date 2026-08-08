export interface AutoEditStudioContext {
  edl?: any;
  jobId?: string;
  voiceTiming?: any[];
  outputPath?: string;
  onRenderDone?: (outputPath: string) => void;
  editPlan?: any;
  entityGlossary?: any;
  sourceAnalysis?: any;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  toolCalls?: Array<{ ok: boolean; summary: string; target?: any }>;
}

export type InlineAgent = 'music' | 'effect' | 'transition' | 'intro' | 'outro';

export const DB_NAME = 'creator-auto-edit-copilot';
export const STORE_NAME = 'histories';
export const POLISH_AUTO_RUN_STORAGE_KEY = 'creator-studio-polish-auto-run';

/** Slash command registry — hiện trong popup khi user gõ `/...`. */
export const SLASH_COMMANDS: Array<{ cmd: string; desc: string }> = [
  { cmd: '/recipe', desc: 'Soạn workflow: AI xem clip → đề xuất layout/chữ/nhịp → sửa/ghép/lưu → dựng' },
  { cmd: '/polish', desc: 'Polish timeline từ editPlan (effect/keyframe — không chèn chữ)' },
  { cmd: '/music', desc: 'Tìm/tải BGM theo mood/script' },
  { cmd: '/effect', desc: 'Apply effect vào clip đang chọn' },
  { cmd: '/transition', desc: 'Apply fade/slide/zoom/dip vào clip đang chọn' },
  { cmd: '/intro', desc: 'Tạo intro overlay đầu video' },
  { cmd: '/outro', desc: 'Tạo outro/CTA cuối video' },
  { cmd: '/undo', desc: 'Hoàn tác hành động cuối' },
  { cmd: '/hoàn tác', desc: 'Hoàn tác hành động cuối' },
];
