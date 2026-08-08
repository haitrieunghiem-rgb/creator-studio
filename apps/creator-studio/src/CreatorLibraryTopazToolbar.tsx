import type { CSSProperties } from 'react';
import { Icon } from '@ui/features/overlayPanels/panels/libraryTopazIcons';
import { LibToolbar } from '@ui/features/overlayPanels/panels/libraryRedesign/LibToolbar';
import { LibraryChromeToolbar, useChromeToolbarSlot } from '@ui/features/overlayPanels/panels/libraryRedesign/chromeToolbar';
import type { LayoutKey } from '@ui/features/overlayPanels/panels/libraryRedesign/types';
import type { CreatorLibrarySort } from './creatorLibraryViewModel';
import { useCreatorLibrarySnapshot } from './useCreatorLibrarySnapshot';

type LibraryTweaks = { accent: string; cols: number; radius: number };

export function CreatorLibraryTopazToolbar({
  root,
  address = root,
  sort,
  layout,
  busy,
  picker,
  inspectorOpen,
  tweaks,
  onSortChange,
  onLayoutChange,
  onRefresh,
  onToggleInspector,
  onTweak,
}: {
  root: string;
  address?: string;
  sort: CreatorLibrarySort;
  layout: LayoutKey;
  busy: boolean;
  picker: boolean;
  inspectorOpen: boolean;
  tweaks: LibraryTweaks;
  onSortChange: (value: CreatorLibrarySort) => void;
  onLayoutChange: (value: LayoutKey) => void;
  onRefresh: () => void;
  onToggleInspector: () => void;
  onTweak: (patch: Partial<LibraryTweaks>) => void;
}) {
  const chromeSlot = useChromeToolbarSlot();
  const snapshot = useCreatorLibrarySnapshot(root);
  const toolbar = (
    <LibToolbar
      query=""
      setQuery={() => undefined}
      address={address}
      sort={sort}
      setSort={onSortChange}
      layout={layout}
      setLayout={onLayoutChange}
      onRefresh={onRefresh}
      refreshDisabled={busy || !root}
      inspectorOpen={inspectorOpen}
      onToggleInspector={onToggleInspector}
      showInspectorToggle={!picker}
      theme="dark"
      tweaks={tweaks}
      setTweak={onTweak}
      extraControls={!picker ? (
        <>
          <button
            type="button"
            className="ghost-btn icon-only"
            aria-label="Sao lưu Library vào Google Drive"
            title="Sao lưu Library vào Google Drive"
            disabled={busy || snapshot.busy}
            onClick={() => void snapshot.createSnapshot()}
          >
            <Icon name="hard-drive" size={16} />
          </button>
          {snapshot.message ? (
            <span
              className="creator-library-snapshot-status"
              data-error={snapshot.failed || undefined}
              role={snapshot.failed ? 'alert' : 'status'}
              title={snapshot.message}
            >
              {snapshot.message}
            </span>
          ) : null}
        </>
      ) : undefined}
    />
  );
  if (!chromeSlot) return <div className="creator-library-toolbar">{toolbar}</div>;
  return (
    <LibraryChromeToolbar
      slot={chromeSlot}
      theme="dark"
      chromeStyle={{ '--card-radius': `${tweaks.radius}px` } as CSSProperties}
    >
      {toolbar}
    </LibraryChromeToolbar>
  );
}
