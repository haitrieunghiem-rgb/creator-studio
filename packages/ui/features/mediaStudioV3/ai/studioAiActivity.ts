const activeActivities = new Set<Promise<unknown>>();

export function trackStudioAiActivity<T>(activity: Promise<T>): Promise<T> {
  const tracked = Promise.resolve(activity);
  activeActivities.add(tracked);
  void tracked.then(
    () => activeActivities.delete(tracked),
    () => activeActivities.delete(tracked),
  );
  return tracked;
}

export function hasActiveStudioAiActivity(): boolean {
  return activeActivities.size > 0;
}

export async function waitForStudioAiIdle(): Promise<void> {
  while (activeActivities.size > 0) {
    await Promise.allSettled([...activeActivities]);
  }
}
