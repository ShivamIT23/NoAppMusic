export type ServerMode = 'local-server' | 'proxy-server';

export interface LocalTrackRecord {
  id: string;
  title: string;
  artistName: string;
  albumName: string;
  subfolder: string;
  relativePath: string;
  size: number;
  ext: string;
  streamUrl: string;
}

export interface LocalFolderRecord {
  id: string;
  name: string;
  dirPath: string;
  source: 'auto' | 'custom';
  subfolders: string[];
  trackCount: number;
  tracks: LocalTrackRecord[];
  lastScanned: number;
}

export interface TrackPathMeta {
  absPath: string;
  mime: string;
  size: number;
  folderId: string;
}

export interface DriveInfo {
  name: string;
  path: string;
}

export interface BrowseResult {
  ok: true;
  current: string;
  parent: string | null;
  audioCount: number;
  drives: DriveInfo[];
  folders: DriveInfo[];
}

export interface OnlineTrackRecord {
  id: string;
  providerId: string;
  provider: 'audius' | 'itunes';
  title: string;
  artistName: string;
  artistVerified: boolean;
  artistCover: string;
  albumName: string;
  duration: number;
  plays: number;
  genre: string;
  cover: string;
  streamUrl: string;
  fullLength: boolean;
}
