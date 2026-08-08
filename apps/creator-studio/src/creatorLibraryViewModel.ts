import { buildCreatorLibraryItems, type CreatorLibraryItem } from './creatorLibraryItems';
import type { CreatorProject, MediaAsset } from './contracts';
import { RECENT_WINDOW_MS } from '@ui/features/overlayPanels/panels/libraryRedesign/types';

export type CreatorLibraryFilter =
  | 'all'
  | 'favorite'
  | 'recent'
  | 'source'
  | 'voice'
  | 'export'
  | 'image'
  | 'video'
  | 'audio'
  | 'other';

export type CreatorLibrarySort = 'date' | 'name' | 'size' | 'type';

export type CreatorLibraryViewItem = CreatorLibraryItem & {
  catalogKind: CreatorLibraryItem['kind'];
  searchKey: string;
  favorite: boolean;
};

export type CreatorLibraryCounts = Record<CreatorLibraryFilter, number>;

function createViewItems(
  items: CreatorLibraryItem[],
  favoritePaths: string[],
): CreatorLibraryViewItem[] {
  const favorites = new Set(favoritePaths);
  return items.map((item) => ({
    ...item,
    catalogKind: item.kind,
    searchKey: `${item.name}\n${item.path}`.toLocaleLowerCase('vi-VN'),
    favorite: favorites.has(item.path),
  }));
}

export function buildSharedLibraryView(
  assets: MediaAsset[],
  favoritePaths: string[],
): CreatorLibraryViewItem[] {
  return createViewItems(assets.map((asset) => ({
    id: `source:${asset.id}`,
    sourceAssetId: asset.id,
    kind: 'source',
    mediaKind: asset.kind,
    name: asset.name,
    path: asset.path,
    status: 'source',
    sizeBytes: asset.sizeBytes,
  })), favoritePaths);
}

export function buildCreatorLibraryView(project: CreatorProject): CreatorLibraryViewItem[] {
  return createViewItems(buildCreatorLibraryItems(project), project.library?.favoritePaths ?? []);
}

export function countCreatorLibraryKinds(items: CreatorLibraryViewItem[]): CreatorLibraryCounts {
  const counts: CreatorLibraryCounts = {
    all: items.length,
    favorite: 0,
    recent: 0,
    source: 0,
    voice: 0,
    export: 0,
    image: 0,
    video: 0,
    audio: 0,
    other: 0,
  };
  for (const item of items) {
    if (item.favorite) counts.favorite += 1;
    if (item.createdAtMs && Date.now() - item.createdAtMs <= RECENT_WINDOW_MS) counts.recent += 1;
    if (item.catalogKind === 'source') counts.source += 1;
    else if (item.catalogKind === 'generated-voice') counts.voice += 1;
    else counts.export += 1;
    if (item.mediaKind === 'image') counts.image += 1;
    else if (item.mediaKind === 'video') counts.video += 1;
    else if (item.mediaKind === 'audio') counts.audio += 1;
    else counts.other += 1;
  }
  return counts;
}

export function filterCreatorLibraryView(
  items: CreatorLibraryViewItem[],
  options: { filter: CreatorLibraryFilter; query: string; sort: CreatorLibrarySort },
): CreatorLibraryViewItem[] {
  const query = options.query.trim().toLocaleLowerCase('vi-VN');
  const filtered = items.filter((item) => {
    if (query && !item.searchKey.includes(query)) return false;
    if (options.filter === 'all') return true;
    if (options.filter === 'favorite') return item.favorite;
    if (options.filter === 'recent') {
      return Boolean(item.createdAtMs && Date.now() - item.createdAtMs <= RECENT_WINDOW_MS);
    }
    if (options.filter === 'source') return item.catalogKind === 'source';
    if (options.filter === 'voice') return item.catalogKind === 'generated-voice';
    if (options.filter === 'export') return item.catalogKind === 'export';
    return item.mediaKind === options.filter;
  });
  return filtered.sort((left, right) => {
    if (options.sort === 'name') return left.name.localeCompare(right.name, 'vi-VN');
    if (options.sort === 'size') return (right.sizeBytes ?? 0) - (left.sizeBytes ?? 0);
    if (options.sort === 'type') {
      return left.mediaKind.localeCompare(right.mediaKind)
        || left.name.localeCompare(right.name, 'vi-VN');
    }
    return (right.createdAtMs ?? 0) - (left.createdAtMs ?? 0);
  });
}
