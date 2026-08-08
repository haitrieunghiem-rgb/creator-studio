let resetActiveChat: (() => void) | null = null;

export function registerCreatorChatReset(reset: () => void): () => void {
  resetActiveChat = reset;
  return () => {
    if (resetActiveChat === reset) resetActiveChat = null;
  };
}

export function clearCreatorActiveChatIfContextChanged(
  currentContextId: string | null | undefined,
  nextContextId: string,
): boolean {
  if (!currentContextId || currentContextId === nextContextId) return false;
  resetActiveChat?.();
  return true;
}
