export type LibraryEntry = {
  path: string;
  name: string;
  ext?: string;
  size?: number;
  sizeBytes?: number;
  isImage?: boolean;
  isVideo?: boolean;
  isPsd?: boolean;
  monthGroup?: string;
  mtime?: number;
};

export type CurrentFolder = {
  path: string;
  isDefault?: boolean;
} | null;

export type LibraryFolderQuickEntry = { path: string; name: string };

export type LibraryFoldersQuickAccess = {
  defaultPath: string;
  defaultName: string;
  activePath: string;
  activeName: string;
  isDefaultActive: boolean;
  recent: LibraryFolderQuickEntry[];
};
