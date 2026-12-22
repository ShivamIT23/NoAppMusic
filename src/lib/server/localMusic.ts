import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { spawn } from 'child_process';
import type { DriveInfo, LocalFolderRecord, LocalTrackRecord, TrackPathMeta } from '@/types/noappmusic';

const MAX_SCAN_DEPTH = 5;
const MAX_FILES_PER_FOLDER = 2000;

export const AUDIO_MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.flac': 'audio/flac',
  '.aac': 'audio/aac',
  '.webm': 'audio/webm',
  '.wma': 'audio/x-ms-wma'
};

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '$recycle.bin',
  'system volume information',
  'windows',
  'program files',
  'program files (x86)',
  'appdata'
]);

interface LocalMusicSingleton {
  initialized: boolean;
  foldersState: LocalFolderRecord[];
  trackPathMap: Map<string, TrackPathMeta>;
  savedCustomDirs: string[];
  activeFolderPicker: boolean;
}

const globalForMusic = globalThis as typeof globalThis & {
  __noappmusicLocalState?: LocalMusicSingleton;
};

function getConfigPath(): string {
  return path.join(process.cwd(), 'local-folders.json');
}

export function isLocalDiskEnabled(): boolean {
  return (
    process.env.CLOUD_MODE !== 'true' &&
    process.env.DISABLE_LOCAL_DISK !== 'true' &&
    process.env.VERCEL !== '1'
  );
}

function getStore(): LocalMusicSingleton {
  if (!globalForMusic.__noappmusicLocalState) {
    globalForMusic.__noappmusicLocalState = {
      initialized: false,
      foldersState: [],
      trackPathMap: new Map<string, TrackPathMeta>(),
      savedCustomDirs: [],
      activeFolderPicker: false
    };
  }
  const store = globalForMusic.__noappmusicLocalState;
  if (!store.initialized && isLocalDiskEnabled()) {
    store.initialized = true;
    loadConfig(store);
    autoDetectDefaultFolders(store);
  }
  return store;
}

function hashId(prefix: string, input: string): string {
  return prefix + '-' + crypto.createHash('sha1').update(input).digest('hex').slice(0, 12);
}

function loadConfig(store: LocalMusicSingleton): void {
  try {
    const configPath = getConfigPath();
    if (!fs.existsSync(configPath)) return;
    const data = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { customFolders?: unknown };
    if (Array.isArray(data.customFolders)) {
      store.savedCustomDirs = data.customFolders.filter(
        (p): p is string => typeof p === 'string' && p.trim().length > 0
      );
    }
  } catch {
    store.savedCustomDirs = [];
  }
}

function saveConfig(store: LocalMusicSingleton): void {
  try {
    fs.writeFileSync(
      getConfigPath(),
      JSON.stringify({ customFolders: store.savedCustomDirs }, null, 2),
      'utf8'
    );
  } catch {
    // Ignore write failures
  }
}

function isAudioFileName(name: string): boolean {
  const ext = path.extname(name).toLowerCase();
  return Object.prototype.hasOwnProperty.call(AUDIO_MIME, ext);
}

function parseMetadata(fileName: string, relPath: string, rootFolderName: string) {
  const baseName = fileName.replace(/\.[^/.]+$/, '').replace(/[_]+/g, ' ').trim();
  const cleaned = baseName.replace(/^\d{1,3}\s*[-.)]\s+/, '').trim() || baseName;

  let artistName = 'Local Artist';
  let title = cleaned;
  const dashParts = cleaned.split(/\s+-\s+/);
  if (dashParts.length >= 2 && dashParts[0].length <= 48) {
    artistName = dashParts[0].trim();
    title = dashParts.slice(1).join(' - ').trim() || cleaned;
  }

  const normRel = relPath.replace(/\\/g, '/');
  const parts = normRel.split('/').filter(Boolean);
  const dirs = parts.slice(0, -1);
  const subfolder = dirs.length ? dirs.join(' / ') : 'Root';
  const albumName = dirs.length ? dirs[dirs.length - 1] : rootFolderName;

  return { title, artistName, albumName, subfolder, relativePath: normRel };
}

interface RawFileEntry {
  absPath: string;
  fileName: string;
  relPath: string;
  size: number;
  mtime: number;
}

function scanDirectoryRecursive(rootDir: string, currentDir: string, depth: number, out: RawFileEntry[]): void {
  if (depth > MAX_SCAN_DEPTH || out.length >= MAX_FILES_PER_FOLDER) return;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    if (out.length >= MAX_FILES_PER_FOLDER) break;
    if (ent.name.startsWith('.')) continue;
    const fullPath = path.join(currentDir, ent.name);
    if (ent.isDirectory()) {
      if (SKIP_DIRS.has(ent.name.toLowerCase())) continue;
      scanDirectoryRecursive(rootDir, fullPath, depth + 1, out);
    } else if (ent.isFile() && isAudioFileName(ent.name)) {
      try {
        const stat = fs.statSync(fullPath);
        const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
        out.push({ absPath: fullPath, fileName: ent.name, relPath, size: stat.size, mtime: stat.mtimeMs });
      } catch {
        // Skip unreadable files
      }
    }
  }
}

function scanAndRegisterFolder(
  store: LocalMusicSingleton,
  dirPath: string,
  source: 'auto' | 'custom' = 'custom'
): LocalFolderRecord | null {
  const resolved = path.resolve(dirPath);
  if (!fs.existsSync(resolved)) return null;
  let stat: fs.Stats;
  try {
    stat = fs.statSync(resolved);
  } catch {
    return null;
  }
  if (!stat.isDirectory()) return null;

  const folderName = path.basename(resolved) || resolved;
  const folderId = hashId('srvfld', resolved.toLowerCase());
  const rawFiles: RawFileEntry[] = [];
  scanDirectoryRecursive(resolved, resolved, 0, rawFiles);

  rawFiles.sort((a, b) => a.relPath.localeCompare(b.relPath, undefined, { numeric: true, sensitivity: 'base' }));

  const subfolderSet = new Set<string>();
  const tracks: LocalTrackRecord[] = rawFiles.map(f => {
    const id = hashId('srvtrk', f.absPath.toLowerCase());
    const ext = path.extname(f.fileName).toLowerCase();
    const meta = parseMetadata(f.fileName, f.relPath, folderName);
    if (meta.subfolder) subfolderSet.add(meta.subfolder);

    store.trackPathMap.set(id, {
      absPath: f.absPath,
      mime: AUDIO_MIME[ext] || 'application/octet-stream',
      size: f.size,
      folderId
    });

    return {
      id,
      title: meta.title,
      artistName: meta.artistName,
      albumName: meta.albumName,
      subfolder: meta.subfolder,
      relativePath: meta.relativePath,
      size: f.size,
      ext: ext.replace('.', '').toUpperCase(),
      streamUrl: `/api/stream/${id}`
    };
  });

  const record: LocalFolderRecord = {
    id: folderId,
    name: folderName,
    dirPath: resolved,
    source,
    subfolders: Array.from(subfolderSet).sort((a, b) => (a === 'Root' ? -1 : b === 'Root' ? 1 : a.localeCompare(b))),
    trackCount: tracks.length,
    tracks,
    lastScanned: Date.now()
  };

  const oldIdx = store.foldersState.findIndex(f => f.id === folderId);
  if (oldIdx >= 0) {
    const validIds = new Set(tracks.map(t => t.id));
    for (const [tid, meta] of store.trackPathMap.entries()) {
      if (meta.folderId === folderId && !validIds.has(tid)) {
        store.trackPathMap.delete(tid);
      }
    }
    store.foldersState[oldIdx] = record;
  } else {
    store.foldersState.push(record);
  }
  return record;
}

function autoDetectDefaultFolders(store: LocalMusicSingleton): void {
  const home = os.homedir();
  const rootDir = process.cwd();
  const candidates = [
    path.join(home, 'Music'),
    path.join(home, 'Downloads'),
    path.join(home, 'Desktop'),
    path.join(rootDir, 'music'),
    path.join(rootDir, 'songs')
  ];

  for (const dir of candidates) {
    if (!fs.existsSync(dir)) continue;
    const rec = scanAndRegisterFolder(store, dir, 'auto');
    if (rec && rec.trackCount === 0) {
      const idx = store.foldersState.findIndex(f => f.id === rec.id);
      if (idx >= 0) store.foldersState.splice(idx, 1);
    }
  }

  for (const dir of store.savedCustomDirs) {
    scanAndRegisterFolder(store, dir, 'custom');
  }
}

export function listAvailableDrives(): DriveInfo[] {
  if (process.platform === 'win32') {
    const drives: DriveInfo[] = [];
    for (let code = 65; code <= 90; code++) {
      const root = String.fromCharCode(code) + ':\\';
      try {
        if (fs.existsSync(root)) drives.push({ name: root, path: root });
      } catch {
        // Ignore unavailable drives
      }
    }
    return drives;
  }
  return [{ name: '/', path: '/' }];
}

export function getLocalServerStatus() {
  if (!isLocalDiskEnabled()) {
    return { ok: true, mode: 'proxy-server' as const };
  }
  const store = getStore();
  const totalTracks = store.foldersState.reduce((s, f) => s + f.trackCount, 0);
  return {
    ok: true,
    mode: 'local-server' as const,
    platform: process.platform,
    homedir: os.homedir(),
    folderCount: store.foldersState.length,
    trackCount: totalTracks
  };
}

export function getFolders(): LocalFolderRecord[] {
  return getStore().foldersState;
}

export function browseDirectory(reqDir?: string | null) {
  const target = reqDir ? path.resolve(reqDir) : os.homedir();
  if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
    return { ok: false as const, status: 404, error: 'Folder not found' };
  }

  const dirs: DriveInfo[] = [];
  let audioCount = 0;
  try {
    const entries = fs.readdirSync(target, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.name.startsWith('.')) continue;
      const full = path.join(target, ent.name);
      if (ent.isDirectory()) {
        if (SKIP_DIRS.has(ent.name.toLowerCase())) continue;
        dirs.push({ name: ent.name, path: full });
      } else if (ent.isFile() && isAudioFileName(ent.name)) {
        audioCount++;
      }
    }
  } catch {
    return { ok: false as const, status: 403, error: 'Cannot read this folder (permission denied)' };
  }

  dirs.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  const parent = path.dirname(target);
  return {
    ok: true as const,
    current: target,
    parent: parent !== target ? parent : null,
    audioCount,
    drives: listAvailableDrives(),
    folders: dirs
  };
}

function openNativeFolderDialog(initialDir: string): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const safeInitial = initialDir && fs.existsSync(initialDir) ? path.resolve(initialDir) : '';

    if (process.platform === 'win32') {
      const psScript = [
        "$ProgressPreference = 'SilentlyContinue'",
        '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
        'Add-Type -AssemblyName System.Windows.Forms',
        '$form = New-Object System.Windows.Forms.Form',
        '$form.TopMost = $true',
        '$form.Width = 1; $form.Height = 1',
        '$form.ShowInTaskbar = $false',
        '$form.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen',
        '$form.Opacity = 0',
        '$dlg = New-Object System.Windows.Forms.FolderBrowserDialog',
        "$dlg.Description = 'Select a music folder to stream (no upload)'",
        '$dlg.ShowNewFolderButton = $false',
        safeInitial ? `$dlg.SelectedPath = '${safeInitial.replace(/'/g, "''")}'` : '',
        '$form.Show()',
        '$form.Activate()',
        '$result = $dlg.ShowDialog($form)',
        '$selected = if ($result -eq [System.Windows.Forms.DialogResult]::OK) { $dlg.SelectedPath } else { "" }',
        '$dlg.Dispose()',
        '$form.Close()',
        '$form.Dispose()',
        'if ($selected) { [Console]::Out.Write($selected) }'
      ].filter(Boolean).join('\n');

      const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
      const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand', encoded], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      let out = '';
      let err = '';
      child.stdout.on('data', (d: Buffer) => { out += d.toString('utf8'); });
      child.stderr.on('data', (d: Buffer) => { err += d.toString('utf8'); });
      child.on('error', reject);
      child.on('close', code => {
        if (code !== 0 && !out.trim()) {
          return reject(new Error(err.trim() || `Folder picker exited with code ${code}`));
        }
        resolve(out.trim() || null);
      });
      return;
    }

    if (process.platform === 'darwin') {
      const child = spawn(
        'osascript',
        ['-e', 'POSIX path of (choose folder with prompt "Select a music folder to stream (no upload)")'],
        { stdio: ['ignore', 'pipe', 'pipe'] }
      );
      let out = '';
      child.stdout.on('data', (d: Buffer) => { out += d.toString('utf8'); });
      child.on('error', reject);
      child.on('close', code => resolve(code === 0 ? (out.trim() || null) : null));
      return;
    }

    const child = spawn(
      'zenity',
      ['--file-selection', '--directory', '--title=Select a music folder to stream'],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );
    let out = '';
    child.stdout.on('data', (d: Buffer) => { out += d.toString('utf8'); });
    child.on('error', () => reject(new Error('Native folder picker unavailable on this system')));
    child.on('close', code => resolve(code === 0 ? (out.trim() || null) : null));
  });
}

export async function pickNativeFolder(initialDir = '') {
  const store = getStore();
  if (store.activeFolderPicker) {
    return { ok: false as const, status: 409, error: 'A folder picker dialog is already open' };
  }
  store.activeFolderPicker = true;
  try {
    const picked = await openNativeFolderDialog(initialDir);
    if (!picked) return { ok: true as const, cancelled: true };
    const resolved = path.resolve(picked);
    const rec = scanAndRegisterFolder(store, resolved, 'custom');
    if (!rec) return { ok: false as const, status: 404, error: 'Selected folder could not be read' };
    if (!store.savedCustomDirs.some(p => path.resolve(p).toLowerCase() === resolved.toLowerCase())) {
      store.savedCustomDirs.push(resolved);
      saveConfig(store);
    }
    return { ok: true as const, cancelled: false, folder: rec };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not open native folder picker';
    return { ok: false as const, status: 500, error: msg };
  } finally {
    store.activeFolderPicker = false;
  }
}

export function addFolderPath(rawPath: string) {
  const store = getStore();
  const trimmed = rawPath.trim();
  if (!trimmed) return { ok: false as const, status: 400, error: 'Folder path is required' };
  const resolved = path.resolve(trimmed);
  const rec = scanAndRegisterFolder(store, resolved, 'custom');
  if (!rec) return { ok: false as const, status: 404, error: 'Folder does not exist or is not readable' };
  if (!store.savedCustomDirs.some(p => path.resolve(p).toLowerCase() === resolved.toLowerCase())) {
    store.savedCustomDirs.push(resolved);
    saveConfig(store);
  }
  return { ok: true as const, folder: rec };
}

export function rescanFolders(id?: string) {
  const store = getStore();
  if (id) {
    const existing = store.foldersState.find(f => f.id === id);
    if (!existing) return { ok: false as const, status: 404, error: 'Folder not found' };
    const updated = scanAndRegisterFolder(store, existing.dirPath, existing.source);
    return { ok: true as const, folder: updated };
  }
  const list = store.foldersState.slice();
  for (const f of list) scanAndRegisterFolder(store, f.dirPath, f.source);
  return { ok: true as const, folders: store.foldersState };
}

export function removeFolderById(id: string) {
  const store = getStore();
  const idx = store.foldersState.findIndex(f => f.id === id);
  if (idx < 0) return { ok: false as const, status: 404, error: 'Folder not found' };
  const removed = store.foldersState.splice(idx, 1)[0];
  for (const [tid, meta] of store.trackPathMap.entries()) {
    if (meta.folderId === removed.id) store.trackPathMap.delete(tid);
  }
  store.savedCustomDirs = store.savedCustomDirs.filter(
    p => path.resolve(p).toLowerCase() !== removed.dirPath.toLowerCase()
  );
  saveConfig(store);
  return { ok: true as const, removedId: removed.id };
}

export function getTrackPathMeta(trackId: string): TrackPathMeta | null {
  const store = getStore();
  return store.trackPathMap.get(trackId) || null;
}

export function createNodeFileWebStream(filePath: string, options?: { start?: number; end?: number }): ReadableStream<Uint8Array> {
  const nodeStream = fs.createReadStream(filePath, options);
  return new ReadableStream<Uint8Array>({
    start(controller) {
      nodeStream.on('data', (chunk: string | Buffer) => {
        if (typeof chunk === 'string') {
          controller.enqueue(new TextEncoder().encode(chunk));
        } else {
          controller.enqueue(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength));
        }
      });
      nodeStream.on('end', () => controller.close());
      nodeStream.on('error', err => controller.error(err));
    },
    cancel() {
      nodeStream.destroy();
    }
  });
}

export function localDiskDisabledResponse(): Response {
  return Response.json(
    { ok: false, error: 'Local disk endpoints are disabled in cloud proxy mode' },
    { status: 403 }
  );
}
