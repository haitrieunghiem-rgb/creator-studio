import type { MouseEvent as ReactMouseEvent } from 'react';
import type { CellComponentProps } from 'react-window';
import { CreatorLibraryCard } from './CreatorLibraryCard';
import type { CreatorLibraryViewItem } from './creatorLibraryViewModel';

export type CreatorLibraryCellData = {
  columns: number;
  items: CreatorLibraryViewItem[];
  libraryRoot: string;
  selectedIds: Set<string>;
  onSelect: (id: string, additive: boolean, range: boolean) => void;
  onOpen: (item: CreatorLibraryViewItem) => void;
  onContextMenu: (event: ReactMouseEvent, item: CreatorLibraryViewItem) => void;
};

export function CreatorLibraryGridCell({
  columnIndex,
  rowIndex,
  style,
  ...data
}: CellComponentProps<CreatorLibraryCellData>) {
  const item = data.items[rowIndex * data.columns + columnIndex];
  if (!item) return null;
  return (
    <CreatorLibraryCard
      item={item}
      libraryRoot={data.libraryRoot}
      selected={data.selectedIds.has(item.id)}
      style={style}
      onSelect={(additive, range) => data.onSelect(item.id, additive, range)}
      onOpen={() => data.onOpen(item)}
      onContextMenu={(event) => data.onContextMenu(event, item)}
    />
  );
}
