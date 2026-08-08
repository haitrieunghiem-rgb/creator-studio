import type { KeyboardEvent } from 'react';

export type CreatorAiView = 'write' | 'data';

export function CreatorAiContextTabs({
  tabId,
  view,
  onViewChange,
}: {
  tabId: string;
  view: CreatorAiView;
  onViewChange: (view: CreatorAiView) => void;
}) {
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    let nextView: CreatorAiView | null = null;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      nextView = view === 'write' ? 'data' : 'write';
    } else if (event.key === 'Home') {
      nextView = 'write';
    } else if (event.key === 'End') {
      nextView = 'data';
    }
    if (!nextView) return;
    event.preventDefault();
    onViewChange(nextView);
    event.currentTarget.parentElement
      ?.querySelector<HTMLButtonElement>(`[data-ai-view="${nextView}"]`)
      ?.focus();
  };

  return (
    <div className="creator-ai-context__tabs" role="tablist" aria-label="Khu vực AI Director">
      <button
        type="button"
        role="tab"
        id={`${tabId}-write-tab`}
        data-ai-view="write"
        aria-controls={`${tabId}-write-panel`}
        aria-selected={view === 'write'}
        tabIndex={view === 'write' ? 0 : -1}
        onClick={() => onViewChange('write')}
        onKeyDown={handleKeyDown}
      >
        Viết & phân tích
      </button>
      <button
        type="button"
        role="tab"
        id={`${tabId}-data-tab`}
        data-ai-view="data"
        aria-controls={`${tabId}-data-panel`}
        aria-selected={view === 'data'}
        tabIndex={view === 'data' ? 0 : -1}
        onClick={() => onViewChange('data')}
        onKeyDown={handleKeyDown}
      >
        Dữ liệu tham chiếu
      </button>
    </div>
  );
}
