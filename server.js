/* ==========================================================================
   NoAppMusic — Zero-Upload Local Music Streaming Server
   Pure built-in Node.js (zero npm dependencies).
   Scans folders directly on your computer and streams audio via HTTP
   Range requests straight from disk — nothing is ever uploaded or copied.
   Run: node server.js
   ========================================================================== */

'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const { spawn } = require('child_process');

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT) || 5173;
const IS_LOOPBACK = HOST === '127.0.0.1' || HOST === 'localhost' || HOST === '::1';
const LOCAL_DISK_ENABLED = IS_LOOPBACK && process.env.CLOUD_MODE !== 'true';
const ROOT_DIR = __dirname;
const CONFIG_PATH = path.join(ROOT_DIR, 'local-folders.json');
const MAX_SCAN_DEPTH = 5;
const MAX_FILES_PER_FOLDER = 2000;

const BLOCKED_STATIC_FILES = new Set([
  'server.js',
  'local-folders.json',
  'start-player.bat',
  'package.json',
  'package-lock.json',
  'README.md'
]);

const AUDIO_MIME = {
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

const STATIC_MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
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

// Runtime index (never touches/modifies user audio files)
const foldersState = []; // { id, name, dirPath, source, tracks: [...], subfolders: [...], lastScanned }
const trackPathMap = new Map(); // trackId -> { absPath, mime, size }
let savedCustomDirs = [];

function hashId(prefix, input) {
  return prefix + '-' + crypto.createHash('sha1').update(String(input)).digest('hex').slice(0, 12);
}

function loadConfig() {
  try {
    if (!fs.existsSync(CONFIG_PATH)) return;
    const data = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    if (Array.isArray(data.customFolders)) {
      savedCustomDirs = data.customFolders.filter(p => typeof p === 'string' && p.trim());
    }
  } catch (e) {
    savedCustomDirs = [];
  }
}

function saveConfig() {
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify({ customFolders: savedCustomDirs }, null, 2), 'utf8');
  } catch (e) {
    // Ignore write failures
  }
}

function isAudioFileName(name) {
  const ext = path.extname(name).toLowerCase();
  return Object.prototype.hasOwnProperty.call(AUDIO_MIME, ext);
}

function parseMetadata(fileName, relPath, rootFolderName) {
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

function scanDirectoryRecursive(rootDir, currentDir, depth, out) {
  if (depth > MAX_SCAN_DEPTH || out.length >= MAX_FILES_PER_FOLDER) return;
  let entries;
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch (e) {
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
      } catch (e) {}
    }
  }
}

function scanAndRegisterFolder(dirPath, source = 'custom') {
  const resolved = path.resolve(dirPath);
  if (!fs.existsSync(resolved)) return null;
  let stat;
  try {
    stat = fs.statSync(resolved);
  } catch (e) {
    return null;
  }
  if (!stat.isDirectory()) return null;

  const folderName = path.basename(resolved) || resolved;
  const folderId = hashId('srvfld', resolved.toLowerCase());
  const rawFiles = [];
  scanDirectoryRecursive(resolved, resolved, 0, rawFiles);

  rawFiles.sort((a, b) => a.relPath.localeCompare(b.relPath, undefined, { numeric: true, sensitivity: 'base' }));

  const subfolderSet = new Set();
  const tracks = rawFiles.map(f => {
    const id = hashId('srvtrk', f.absPath.toLowerCase());
    const ext = path.extname(f.fileName).toLowerCase();
    const meta = parseMetadata(f.fileName, f.relPath, folderName);
    if (meta.subfolder) subfolderSet.add(meta.subfolder);

    trackPathMap.set(id, {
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

  const record = {
    id: folderId,
    name: folderName,
    dirPath: resolved,
    source,
    subfolders: Array.from(subfolderSet).sort((a, b) => (a === 'Root' ? -1 : b === 'Root' ? 1 : a.localeCompare(b))),
    trackCount: tracks.length,
    tracks,
    lastScanned: Date.now()
  };

  // Replace existing entry for same folder path
  const oldIdx = foldersState.findIndex(f => f.id === folderId);
  if (oldIdx >= 0) {
    // Clean stale tracks no longer present in this folder
    const validIds = new Set(tracks.map(t => t.id));
    for (const [tid, meta] of trackPathMap.entries()) {
      if (meta.folderId === folderId && !validIds.has(tid)) {
        trackPathMap.delete(tid);
      }
    }
    foldersState[oldIdx] = record;
  } else {
    foldersState.push(record);
  }
  return record;
}

function autoDetectDefaultFolders() {
  const home = os.homedir();
  const candidates = [
    path.join(home, 'Music'),
    path.join(home, 'Downloads'),
    path.join(home, 'Desktop'),
    path.join(ROOT_DIR, 'music'),
    path.join(ROOT_DIR, 'songs')
  ];

  // Auto-add standard OS folders only if they exist and contain at least 1 audio file
  for (const dir of candidates) {
    if (!fs.existsSync(dir)) continue;
    const rec = scanAndRegisterFolder(dir, 'auto');
    if (rec && rec.trackCount === 0) {
      // Don't clutter UI with empty auto-detected folders
      const idx = foldersState.findIndex(f => f.id === rec.id);
      if (idx >= 0) foldersState.splice(idx, 1);
    }
  }

  // Always load user-saved custom folders even if temporarily empty
  for (const dir of savedCustomDirs) {
    scanAndRegisterFolder(dir, 'custom');
  }
}

function listAvailableDrives() {
  if (process.platform === 'win32') {
    const drives = [];
    for (let code = 65; code <= 90; code++) {
      const root = String.fromCharCode(code) + ':\\';
      try {
        if (fs.existsSync(root)) {
          drives.push({ name: root, path: root });
        }
      } catch (e) {}
    }
    return drives;
  }
  return [{ name: '/', path: '/' }];
}

let activeFolderPicker = false;

// Opens the real native OS "Select Folder" dialog — zero browser upload popup!
function openNativeFolderDialog(initialDir) {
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
      child.stdout.on('data', d => { out += d.toString('utf8'); });
      child.stderr.on('data', d => { err += d.toString('utf8'); });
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
      const child = spawn('osascript', ['-e', 'POSIX path of (choose folder with prompt "Select a music folder to stream (no upload)")'], {
        stdio: ['ignore', 'pipe', 'pipe']
      });
      let out = '';
      child.stdout.on('data', d => { out += d.toString('utf8'); });
      child.on('error', reject);
      child.on('close', code => resolve(code === 0 ? (out.trim() || null) : null));
      return;
    }

    // Linux (zenity)
    const child = spawn('zenity', ['--file-selection', '--directory', '--title=Select a music folder to stream'], {
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let out = '';
    child.stdout.on('data', d => { out += d.toString('utf8'); });
    child.on('error', () => reject(new Error('Native folder picker unavailable on this system')));
    child.on('close', code => resolve(code === 0 ? (out.trim() || null) : null));
  });
}

const APP_NAME = 'NoAppMusic';
const AUDIUS_API_HOSTS = [
  'api.audius.co',
  'discoveryprovider.audius.co'
];
const onlineCache = new Map(); // key -> { ts, data }
const ONLINE_CACHE_TTL_MS = 5 * 60 * 1000;

function fetchJsonHttps(urlStr, timeoutMs = 8000, redirectsLeft = 3) {
  return new Promise((resolve, reject) => {
    const req = https.get(urlStr, { headers: { Accept: 'application/json', 'User-Agent': APP_NAME } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirectsLeft > 0) {
        res.resume();
        const nextUrl = new URL(res.headers.location, urlStr).toString();
        return resolve(fetchJsonHttps(nextUrl, timeoutMs, redirectsLeft - 1));
      }
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        return reject(new Error(`Upstream HTTP ${res.statusCode}`));
      }
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', chunk => {
        raw += chunk;
        if (raw.length > 5 * 1024 * 1024) {
          req.destroy(new Error('Upstream response too large'));
        }
      });
      res.on('end', () => {
        try {
          resolve(JSON.parse(raw));
        } catch (e) {
          reject(new Error('Invalid JSON from provider'));
        }
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('Upstream request timed out')));
    req.on('error', reject);
  });
}

function mapAudiusTrack(t, host) {
  if (!t || !t.id || !t.title) return null;
  const art = t.artwork || {};
  const cover = art['480x480'] || art['1000x1000'] || art['150x150'] || '';
  const user = t.user || {};
  const avatar = (user.profile_picture && (user.profile_picture['480x480'] || user.profile_picture['150x150'])) || cover;
  return {
    id: 'aud-' + t.id,
    providerId: String(t.id),
    provider: 'audius',
    title: String(t.title),
    artistName: String(user.name || user.handle || 'Audius Artist'),
    artistVerified: !!user.is_verified,
    artistCover: avatar,
    albumName: t.mood || t.genre || 'Audius Single',
    duration: Number(t.duration) || 180,
    plays: Number(t.play_count) || 0,
    genre: String(t.genre || 'Music'),
    cover,
    streamUrl: `/api/online/stream/audius/${encodeURIComponent(t.id)}`,
    fullLength: true
  };
}

// Same-origin proxy for Audius tracks so EQ, Visualizer & Range seeking always work
function proxyAudiusStream(req, res, trackId, hostIdx = 0, overrideUrl = null, redirectsLeft = 4) {
  const targetUrl = overrideUrl || `https://${AUDIUS_API_HOSTS[hostIdx]}/v1/tracks/${encodeURIComponent(trackId)}/stream?app_name=${APP_NAME}`;
  const reqHeaders = { 'User-Agent': APP_NAME };
  if (req.headers.range) reqHeaders.Range = req.headers.range;

  const upReq = https.get(targetUrl, { headers: reqHeaders }, upRes => {
    if (upRes.statusCode >= 300 && upRes.statusCode < 400 && upRes.headers.location && redirectsLeft > 0) {
      upRes.resume();
      const nextUrl = new URL(upRes.headers.location, targetUrl).toString();
      return proxyAudiusStream(req, res, trackId, hostIdx, nextUrl, redirectsLeft - 1);
    }
    if (upRes.statusCode >= 400 && !overrideUrl && hostIdx + 1 < AUDIUS_API_HOSTS.length) {
      upRes.resume();
      return proxyAudiusStream(req, res, trackId, hostIdx + 1, null, 4);
    }
    const headers = {
      'Content-Type': upRes.headers['content-type'] || 'audio/mpeg',
      'Accept-Ranges': upRes.headers['accept-ranges'] || 'bytes',
      'Cache-Control': 'no-cache'
    };
    if (upRes.headers['content-length']) headers['Content-Length'] = upRes.headers['content-length'];
    if (upRes.headers['content-range']) headers['Content-Range'] = upRes.headers['content-range'];
    res.writeHead(upRes.statusCode || 200, headers);
    upRes.pipe(res);
  });
  upReq.setTimeout(15000, () => {
    upReq.destroy();
    if (!res.headersSent) {
      res.writeHead(504, { 'Content-Type': 'text/plain' });
      res.end('Upstream stream timeout');
    }
  });
  upReq.on('error', () => {
    if (!overrideUrl && hostIdx + 1 < AUDIUS_API_HOSTS.length) {
      return proxyAudiusStream(req, res, trackId, hostIdx + 1, null, 4);
    }
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'text/plain' });
      res.end('Could not stream track from Audius');
    }
  });
  req.on('close', () => upReq.destroy());
}

function mapItunesTrack(item) {
  if (!item || !item.trackId || !item.previewUrl) return null;
  const art = String(item.artworkUrl100 || '').replace('100x100bb', '480x480bb');
  return {
    id: 'itn-' + item.trackId,
    providerId: String(item.trackId),
    provider: 'itunes',
    title: String(item.trackName || 'Untitled'),
    artistName: String(item.artistName || 'Artist'),
    artistVerified: false,
    artistCover: art,
    albumName: String(item.collectionName || 'Single'),
    duration: 30,
    plays: 0,
    genre: String(item.primaryGenreName || 'Pop'),
    cover: art,
    streamUrl: String(item.previewUrl),
    fullLength: false
  };
}

async function fetchAudius(pathAndQuery) {
  let lastErr = null;
  for (const host of AUDIUS_API_HOSTS) {
    try {
      const sep = pathAndQuery.includes('?') ? '&' : '?';
      const data = await fetchJsonHttps(`https://${host}${pathAndQuery}${sep}app_name=${APP_NAME}`);
      if (data && Array.isArray(data.data)) {
        return { host, tracks: data.data.map(t => mapAudiusTrack(t, host)).filter(Boolean) };
      }
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Audius unavailable');
}

async function getOnlineTrending(genre = '', limit = 24) {
  const safeLimit = Math.max(5, Math.min(50, Number(limit) || 24));
  const key = `trend:${genre}:${safeLimit}`;
  const cached = onlineCache.get(key);
  if (cached && Date.now() - cached.ts < ONLINE_CACHE_TTL_MS) return cached.data;

  const qs = genre
    ? `/v1/tracks/trending?time=week&limit=${safeLimit}&genre=${encodeURIComponent(genre)}`
    : `/v1/tracks/trending?time=week&limit=${safeLimit}`;
  const { tracks } = await fetchAudius(qs);
  const result = { ok: true, provider: 'audius', tracks };
  onlineCache.set(key, { ts: Date.now(), data: result });
  return result;
}

async function getOnlineSearch(query, provider = 'audius', limit = 20) {
  const q = String(query || '').trim();
  if (!q) return { ok: true, provider, tracks: [] };
  const safeLimit = Math.max(5, Math.min(40, Number(limit) || 20));
  const key = `search:${provider}:${q.toLowerCase()}:${safeLimit}`;
  const cached = onlineCache.get(key);
  if (cached && Date.now() - cached.ts < ONLINE_CACHE_TTL_MS) return cached.data;

  let tracks = [];
  if (provider === 'itunes') {
    const data = await fetchJsonHttps(`https://itunes.apple.com/search?media=music&entity=song&limit=${safeLimit}&term=${encodeURIComponent(q)}`);
    tracks = (data && Array.isArray(data.results)) ? data.results.map(mapItunesTrack).filter(Boolean) : [];
  } else {
    const out = await fetchAudius(`/v1/tracks/search?query=${encodeURIComponent(q)}&limit=${safeLimit}`);
    tracks = out.tracks;
  }
  const result = { ok: true, provider, tracks };
  onlineCache.set(key, { ts: Date.now(), data: result });
  return result;
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function streamAudioFile(req, res, trackId) {
  const meta = trackPathMap.get(trackId);
  if (!meta || !fs.existsSync(meta.absPath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Audio file not found');
    return;
  }

  let stat;
  try {
    stat = fs.statSync(meta.absPath);
  } catch (e) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Audio file unavailable');
    return;
  }

  const total = stat.size;
  const range = req.headers.range;

  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!m) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` });
      res.end();
      return;
    }
    const start = m[1] ? parseInt(m[1], 10) : 0;
    const end = m[2] ? parseInt(m[2], 10) : total - 1;
    if (isNaN(start) || isNaN(end) || start >= total || end >= total || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` });
      res.end();
      return;
    }
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': meta.mime,
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(meta.absPath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': total,
      'Accept-Ranges': 'bytes',
      'Content-Type': meta.mime,
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(meta.absPath).pipe(res);
  }
}

function serveStaticFile(res, urlPath) {
  let clean;
  try {
    clean = decodeURIComponent(urlPath.split('?')[0]);
  } catch (e) {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    res.end('Bad request');
    return;
  }
  if (clean === '/') clean = '/index.html';

  const relSegments = clean.replace(/\\/g, '/').split('/').filter(Boolean);
  if (relSegments.some(seg => seg.startsWith('.') || seg === '..')) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }
  if (relSegments.length === 1 && BLOCKED_STATIC_FILES.has(relSegments[0])) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  const resolved = path.resolve(ROOT_DIR, '.' + clean);
  if (resolved !== ROOT_DIR && !resolved.startsWith(ROOT_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }
  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
    return;
  }

  const baseHeaders = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin'
  };

  if (resolved === path.join(ROOT_DIR, 'index.html')) {
    const modeTag = LOCAL_DISK_ENABLED ? 'local' : 'proxy';
    let html = fs.readFileSync(resolved, 'utf8');
    if (html.includes('name="noappmusic-server-mode"')) {
      html = html.replace(
        /<meta name="noappmusic-server-mode" content="[^"]*">/,
        `<meta name="noappmusic-server-mode" content="${modeTag}">`
      );
    } else {
      html = html.replace('</head>', `  <meta name="noappmusic-server-mode" content="${modeTag}">\n</head>`);
    }
    res.writeHead(200, {
      ...baseHeaders,
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache'
    });
    res.end(html);
    return;
  }

  const ext = path.extname(resolved).toLowerCase();
  res.writeHead(200, {
    ...baseHeaders,
    'Content-Type': STATIC_MIME[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.webp'
      ? 'public, max-age=86400'
      : 'no-cache'
  });
  fs.createReadStream(resolved).pipe(res);
}

const server = http.createServer(async (req, res) => {
  let urlObj;
  try {
    urlObj = new URL(req.url, `http://${req.headers.host || `${HOST}:${PORT}`}`);
  } catch (e) {
    return sendJson(res, 400, { ok: false, error: 'Invalid request URL' });
  }
  const pathname = urlObj.pathname;

  try {
    // Health check endpoint for cloud hosts
    if (pathname === '/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, mode: LOCAL_DISK_ENABLED ? 'local-server' : 'proxy-server' });
    }

    // 1. Server status
    if (pathname === '/api/status' && req.method === 'GET') {
      if (!LOCAL_DISK_ENABLED) {
        return sendJson(res, 200, { ok: true, mode: 'proxy-server' });
      }
      const totalTracks = foldersState.reduce((s, f) => s + f.trackCount, 0);
      return sendJson(res, 200, {
        ok: true,
        mode: 'local-server',
        platform: process.platform,
        homedir: os.homedir(),
        folderCount: foldersState.length,
        trackCount: totalTracks
      });
    }

    // Guard local disk endpoints so cloud/public proxy deployments never expose the server filesystem
    const isLocalDiskEndpoint =
      pathname === '/api/folders' ||
      pathname.startsWith('/api/folders/') ||
      pathname === '/api/browse' ||
      pathname === '/api/pick-folder' ||
      pathname.startsWith('/api/stream/');
    if (isLocalDiskEndpoint && !LOCAL_DISK_ENABLED) {
      return sendJson(res, 403, { ok: false, error: 'Local disk endpoints are disabled in cloud proxy mode' });
    }

    // 2. List all detected & added folders with tracks
    if (pathname === '/api/folders' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, folders: foldersState });
    }

    // 3. Browse directories on computer (for zero-upload in-app folder picker)
    if (pathname === '/api/browse' && req.method === 'GET') {
      const reqDir = urlObj.searchParams.get('dir');
      const target = reqDir ? path.resolve(reqDir) : os.homedir();

      if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
        return sendJson(res, 404, { ok: false, error: 'Folder not found' });
      }

      const dirs = [];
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
      } catch (e) {
        return sendJson(res, 403, { ok: false, error: 'Cannot read this folder (permission denied)' });
      }

      dirs.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
      const parent = path.dirname(target);
      return sendJson(res, 200, {
        ok: true,
        current: target,
        parent: parent !== target ? parent : null,
        audioCount,
        drives: listAvailableDrives(),
        folders: dirs
      });
    }

    // 4. Native OS folder picker dialog (zero browser upload popup!)
    if (pathname === '/api/pick-folder' && req.method === 'POST') {
      if (activeFolderPicker) {
        return sendJson(res, 409, { ok: false, error: 'A folder picker dialog is already open' });
      }
      const body = await readJsonBody(req);
      activeFolderPicker = true;
      try {
        const picked = await openNativeFolderDialog(body.initialDir || '');
        if (!picked) {
          return sendJson(res, 200, { ok: true, cancelled: true });
        }
        const resolved = path.resolve(picked);
        const rec = scanAndRegisterFolder(resolved, 'custom');
        if (!rec) {
          return sendJson(res, 404, { ok: false, error: 'Selected folder could not be read' });
        }
        if (!savedCustomDirs.some(p => path.resolve(p).toLowerCase() === resolved.toLowerCase())) {
          savedCustomDirs.push(resolved);
          saveConfig();
        }
        return sendJson(res, 200, { ok: true, cancelled: false, folder: rec });
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err.message || 'Could not open native folder picker' });
      } finally {
        activeFolderPicker = false;
      }
    }

    // 5. Add a computer folder path directly (zero upload!)
    if (pathname === '/api/folders/add' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const rawPath = String(body.path || '').trim();
      if (!rawPath) return sendJson(res, 400, { ok: false, error: 'Folder path is required' });
      const resolved = path.resolve(rawPath);
      const rec = scanAndRegisterFolder(resolved, 'custom');
      if (!rec) return sendJson(res, 404, { ok: false, error: 'Folder does not exist or is not readable' });
      if (!savedCustomDirs.some(p => path.resolve(p).toLowerCase() === resolved.toLowerCase())) {
        savedCustomDirs.push(resolved);
        saveConfig();
      }
      return sendJson(res, 200, { ok: true, folder: rec });
    }

    // 5. Rescan one or all folders
    if (pathname === '/api/folders/rescan' && req.method === 'POST') {
      const body = await readJsonBody(req);
      if (body.id) {
        const existing = foldersState.find(f => f.id === body.id);
        if (!existing) return sendJson(res, 404, { ok: false, error: 'Folder not found' });
        const updated = scanAndRegisterFolder(existing.dirPath, existing.source);
        return sendJson(res, 200, { ok: true, folder: updated });
      }
      const list = foldersState.slice();
      for (const f of list) scanAndRegisterFolder(f.dirPath, f.source);
      return sendJson(res, 200, { ok: true, folders: foldersState });
    }

    // 6. Remove a folder from the player list (never deletes files on disk!)
    if (pathname === '/api/folders/remove' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const idx = foldersState.findIndex(f => f.id === body.id);
      if (idx < 0) return sendJson(res, 404, { ok: false, error: 'Folder not found' });
      const removed = foldersState.splice(idx, 1)[0];
      for (const [tid, meta] of trackPathMap.entries()) {
        if (meta.folderId === removed.id) trackPathMap.delete(tid);
      }
      savedCustomDirs = savedCustomDirs.filter(p => path.resolve(p).toLowerCase() !== removed.dirPath.toLowerCase());
      saveConfig();
      return sendJson(res, 200, { ok: true, removedId: removed.id });
    }

    // 7. Stream audio directly from disk with Range support
    if (pathname.startsWith('/api/stream/') && req.method === 'GET') {
      const trackId = pathname.slice('/api/stream/'.length);
      return streamAudioFile(req, res, trackId);
    }

    // 8. Free real music provider APIs (Audius full-length + iTunes 30s previews)
    if (pathname === '/api/online/trending' && req.method === 'GET') {
      const genre = urlObj.searchParams.get('genre') || '';
      const limit = urlObj.searchParams.get('limit') || '24';
      try {
        const result = await getOnlineTrending(genre, limit);
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: err.message || 'Could not reach Audius' });
      }
    }

    if (pathname === '/api/online/search' && req.method === 'GET') {
      const q = urlObj.searchParams.get('q') || '';
      const provider = urlObj.searchParams.get('provider') === 'itunes' ? 'itunes' : 'audius';
      const limit = urlObj.searchParams.get('limit') || '20';
      try {
        const result = await getOnlineSearch(q, provider, limit);
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: err.message || `Could not reach ${provider}` });
      }
    }

    if (pathname.startsWith('/api/online/stream/audius/') && req.method === 'GET') {
      const trackId = pathname.slice('/api/online/stream/audius/'.length);
      if (!/^[a-zA-Z0-9_-]+$/.test(trackId)) {
        return sendJson(res, 400, { ok: false, error: 'Invalid Audius track ID' });
      }
      return proxyAudiusStream(req, res, trackId);
    }

    // 9. Static web app files
    return serveStaticFile(res, pathname);
  } catch (err) {
    return sendJson(res, 500, { ok: false, error: err.message || 'Server error' });
  }
});

if (LOCAL_DISK_ENABLED) {
  loadConfig();
  autoDetectDefaultFolders();
}

server.listen(PORT, HOST, () => {
  console.log('');
  if (LOCAL_DISK_ENABLED) {
    const totalTracks = foldersState.reduce((s, f) => s + f.trackCount, 0);
    console.log('  NoAppMusic — Zero-Upload Local Music Server');
    console.log(`  Open: http://${HOST}:${PORT}`);
    console.log(`  Auto-detected: ${foldersState.length} folder(s), ${totalTracks} song(s)`);
    foldersState.forEach(f => {
      console.log(`    • ${f.dirPath} (${f.trackCount} songs)`);
    });
  } else {
    console.log('  NoAppMusic — Cloud Proxy Server (local disk disabled)');
    console.log(`  Listening on: http://${HOST}:${PORT}`);
  }
  console.log('');
  console.log('  Press Ctrl+C to stop.');
});
