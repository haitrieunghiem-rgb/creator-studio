import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';

export type CreatorWorkspaceIntent = {
  kind: 'workspace';
  workspace: 'script' | 'library' | 'studio';
  intentId?: number;
};

export type CreatorFileItem = {
  path: string;
  name: string;
  kind: 'image' | 'video' | 'audio' | 'document';
  sizeBytes: number;
  modifiedAtMs: number;
};

export type CreatorFilesIntent = {
  kind: 'files';
  items: CreatorFileItem[];
  index: number;
};

export type CreatorOpenIntent = CreatorWorkspaceIntent | CreatorFilesIntent;

type IntentBridgeDeps = {
  invoke<T>(command: string, args?: Record<string, unknown>): Promise<T>;
  listen(event: string, handler: () => void): Promise<UnlistenFn>;
};

const defaultDeps: IntentBridgeDeps = {
  invoke,
  listen,
};

export function claimCreatorOpenIntents(
  deps: IntentBridgeDeps = defaultDeps,
): Promise<CreatorOpenIntent[]> {
  return deps.invoke<CreatorOpenIntent[]>('creator_claim_open_intents');
}

export async function startCreatorOpenIntentBridge(
  onIntent: (intent: CreatorOpenIntent) => void | CreatorWorkspaceIntent['workspace']
    | Promise<void | CreatorWorkspaceIntent['workspace']>,
  deps: IntentBridgeDeps = defaultDeps,
  initialIntents: CreatorOpenIntent[] = [],
  onBatchComplete?: () => void | Promise<void>,
): Promise<() => void> {
  let stopped = false;
  let beginInitialDelivery: () => void = () => undefined;
  const deliverIntents = async (intents: CreatorOpenIntent[]) => {
    for (const intent of intents) {
      if (stopped) break;
      await onIntent(intent);
    }
    if (!stopped) await onBatchComplete?.();
  };
  const initialDelivery = new Promise<void>((resolve) => { beginInitialDelivery = resolve; })
    .then(() => deliverIntents(initialIntents));
  let claimChain = initialDelivery;
  const deliver = (load: () => Promise<CreatorOpenIntent[]>) => {
    claimChain = claimChain.catch(() => undefined).then(async () => {
      await deliverIntents(await load());
    });
    return claimChain;
  };
  const claim = () => deliver(() => claimCreatorOpenIntents(deps));
  const unlisten = await deps.listen('creator-open-intents-ready', () => {
    void claim().catch((reason) => console.warn('[CreatorStudio] claim open intent failed:', reason));
  });
  beginInitialDelivery();
  try {
    await initialDelivery;
    await claim();
  } catch (reason) {
    stopped = true;
    unlisten();
    throw reason;
  }
  return () => {
    stopped = true;
    unlisten();
  };
}
