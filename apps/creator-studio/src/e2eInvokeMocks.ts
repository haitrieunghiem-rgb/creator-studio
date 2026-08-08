type InvokeLedger = {
  agentModes: unknown[];
  counts: Record<string, number>;
  sourceVerify: 'pending' | 'success';
  trace: Array<{ command: string; mocked: boolean }>;
  visualFrames: Array<{
    height: number;
    phase: 'after' | 'before';
    size: number;
    timestampMs: number;
    type: string;
    width: number;
  }>;
};

type RenderedReviewFrame = {
  blob: Blob;
  height: number;
  timestampMs: number;
  width: number;
};

type RenderedReviewInput = {
  afterFrames: RenderedReviewFrame[];
  beforeFrames: RenderedReviewFrame[];
};

type CreatorBridge = {
  autoEdit: {
    agentTurn(input: unknown): Promise<unknown>;
    verifyStudioExportSources(): Promise<void>;
  };
  studio: {
    reviewRenderedFrames(input: RenderedReviewInput): Promise<unknown>;
  };
};

type E2eGlobal = typeof globalThis & {
  __creatorE2eRestoreBridge?: () => void;
  creator?: CreatorBridge;
};

const LEDGER_ID = 'creator-e2e-invoke-ledger';
const observedCommands = [
  'studio_agent_turn',
  'studio_visual_begin',
  'studio_visual_put_frame',
  'studio_visual_consume_review',
  'studio_visual_abort',
] as const;

function publishLedger(ledger: InvokeLedger): void {
  let node = document.getElementById(LEDGER_ID) as HTMLMetaElement | null;
  if (!node) {
    node = document.createElement('meta');
    node.id = LEDGER_ID;
    node.name = LEDGER_ID;
    document.head.appendChild(node);
  }
  node.content = JSON.stringify(ledger);
}

export function installE2eInvokeMocks(): void {
  const target = globalThis as E2eGlobal;
  if (target.__creatorE2eRestoreBridge) return;
  const host = target.creator;
  if (!host?.autoEdit?.agentTurn || !host.studio?.reviewRenderedFrames) {
    throw new Error('Creator Studio bridge chưa sẵn sàng cho E2E.');
  }

  const realAgentTurn = host.autoEdit.agentTurn.bind(host.autoEdit);
  const realRenderedReview = host.studio.reviewRenderedFrames.bind(host.studio);
  const realVerifySources = host.autoEdit.verifyStudioExportSources.bind(host.autoEdit);
  const ledger: InvokeLedger = {
    agentModes: [],
    counts: Object.fromEntries(observedCommands.map((command) => [command, 0])),
    sourceVerify: 'pending',
    trace: [],
    visualFrames: [],
  };
  publishLedger(ledger);

  let verifiedSources = false;
  host.autoEdit.agentTurn = async (input) => {
    ledger.counts.studio_agent_turn += 1;
    ledger.agentModes.push(
      (input as { mode?: unknown } | undefined)?.mode ?? null,
    );
    if (!verifiedSources) {
      await realVerifySources();
      verifiedSources = true;
      ledger.sourceVerify = 'success';
      ledger.trace.push({ command: 'source_binding_verify', mocked: false });
    }
    publishLedger(ledger);
    const request = input as {
      context?: {
        scenes?: Array<{ id?: unknown; narration?: unknown }>;
        availableCommands?: Array<{ name?: unknown }>;
      };
    } | undefined;
    if (request?.context?.availableCommands?.some(({ name }) => name === 'script.setKeywordMarks')) {
      const scenes = (request.context.scenes ?? []).map(({ id, narration }) => {
        const words = String(narration ?? '').trim().split(/\s+/u).filter(Boolean);
        return {
          sceneId: String(id ?? ''),
          keywords: [{
            anchorText: words.slice(-Math.min(3, words.length)).join(' '),
            displayText: words.slice(-Math.min(2, words.length)).join(' '),
          }],
        };
      });
      return {
        success: true,
        text: 'E2E chọn keyword nguyên văn.',
        commands: [{ name: 'script.setKeywordMarks', args: { scenes } }],
      };
    }
    return {
      success: true,
      text: 'E2E xác nhận cấu trúc; không thay đổi timeline.',
      commands: [],
    };
  };
  host.studio.reviewRenderedFrames = async (input) => {
    ledger.counts.studio_visual_begin += 1;
    ledger.counts.studio_visual_put_frame += input.beforeFrames.length + input.afterFrames.length;
    ledger.counts.studio_visual_consume_review += 1;
    ledger.visualFrames = [
      ...input.beforeFrames.map((frame) => ({
        height: frame.height,
        phase: 'before' as const,
        size: frame.blob.size,
        timestampMs: frame.timestampMs,
        type: frame.blob.type,
        width: frame.width,
      })),
      ...input.afterFrames.map((frame) => ({
        height: frame.height,
        phase: 'after' as const,
        size: frame.blob.size,
        timestampMs: frame.timestampMs,
        type: frame.blob.type,
        width: frame.width,
      })),
    ];
    publishLedger(ledger);
    return { success: true, text: 'Visual fixture đạt.', commands: [] };
  };

  target.__creatorE2eRestoreBridge = () => {
    host.autoEdit.agentTurn = realAgentTurn;
    host.studio.reviewRenderedFrames = realRenderedReview;
  };
  window.addEventListener('beforeunload', () => {
    target.__creatorE2eRestoreBridge?.();
  }, { once: true });
}
