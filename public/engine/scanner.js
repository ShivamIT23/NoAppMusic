/* ==========================================================================
   NoAppMusic — High-Performance Local Music Scanning Engine
   Zero external dependencies; works offline in desktop & mobile browsers.
   Provides:
   - Feature-detected bounded concurrency queues with backpressure & cancel
   - O(1) Map/Set folder & track indexing with cross-root collision safety
   - Deterministic stable track IDs & fingerprint change detection
   - Lazy File resolution & bounded LRU Object URL manager
   - IndexedDB persistent library index (roots, folders, tracks, metadata, artwork)
   - Adaptive time-budget yielding (scheduler.yield() with fallback)
   - Inline Web Worker ID3v2 header parser (reads <= 64 KB slice only)
   ========================================================================== */

(function (global) {
  'use strict';

  // ---------------------------------------------------------------------------
  // 1. Constants & Feature-Detected Config
  // ---------------------------------------------------------------------------
  const AUDIO_EXT_RE = /\.(mp3|wav|ogg|m4a|m4b|flac|aac|opus|webm|wma|amr|3gp|mpga|oga|aiff)$/i;

  const SKIP_DIR_NAMES = new Set([
    '.git', '.thumbnails', '.cache', '.trash', '.trashed', 'node_modules',
    '__macosx', '$recycle.bin', 'system volume information', 'lost+found'
  ]);

  const SKIP_DIR_SUBPATHS = [
    'android/data',
    'android/obb'
  ];

  function detectMobileProfile() {
    try {
      const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
      const small = typeof window.innerWidth === 'number' && window.innerWidth <= 820;
      const lowMem = typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 4;
      const lowCores = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
      return Boolean((coarse && small) || lowMem || lowCores);
    } catch (e) {
      return false;
    }
  }

  function createScannerConfig(overrides) {
    const mobile = detectMobileProfile();
    const base = mobile
      ? {
          isMobile: true,
          dirConcurrency: 3,
          fileConcurrency: 6,
          metadataConcurrency: 1,
          maxPendingFiles: 128,
          sliceBudgetMs: 6,
          renderBatchMs: 260,
          progressBatchMs: 140,
          maxObjectUrls: 24,
          idbBulkSize: 250
        }
      : {
          isMobile: false,
          dirConcurrency: 6,
          fileConcurrency: 12,
          metadataConcurrency: 3,
          maxPendingFiles: 256,
          sliceBudgetMs: 8,
          renderBatchMs: 220,
          progressBatchMs: 120,
          maxObjectUrls: 48,
          idbBulkSize: 500
        };
    return Object.assign(base, overrides || {});
  }

  function shouldSkipDir(name, relPath) {
    const lowerName = String(name || '').toLowerCase();
    if (SKIP_DIR_NAMES.has(lowerName)) return true;
    const normRel = String(relPath || '').replace(/\\/g, '/').toLowerCase();
    for (let i = 0; i < SKIP_DIR_SUBPATHS.length; i++) {
      const p = SKIP_DIR_SUBPATHS[i];
      if (normRel === p || normRel.endsWith('/' + p) || normRel.includes('/' + p + '/')) {
        return true;
      }
    }
    return false;
  }

  function isAudioFileName(name) {
    return AUDIO_EXT_RE.test(String(name || ''));
  }

  function isAudioFile(file) {
    if (!file) return false;
    return (file.type && file.type.startsWith('audio/')) || AUDIO_EXT_RE.test(file.name || '');
  }

  // ---------------------------------------------------------------------------
  // 2. Adaptive Yielding & Performance Marks
  // ---------------------------------------------------------------------------
  function adaptiveYield() {
    if (global.scheduler && typeof global.scheduler.yield === 'function') {
      return global.scheduler.yield().catch(() => new Promise(r => setTimeout(r, 0)));
    }
    return new Promise(r => setTimeout(r, 0));
  }

  function perfMark(name) {
    try {
      if (global.performance && typeof global.performance.mark === 'function') {
        global.performance.mark('noappmusic:' + name);
      }
    } catch (e) {}
  }

  function perfMeasure(name, startMark, endMark) {
    try {
      if (global.performance && typeof global.performance.measure === 'function') {
        global.performance.measure(
          'noappmusic:' + name,
          'noappmusic:' + startMark,
          endMark ? 'noappmusic:' + endMark : undefined
        );
      }
    } catch (e) {}
  }

  // ---------------------------------------------------------------------------
  // 3. Deterministic Hashing for Stable Track / Root / Folder IDs
  // ---------------------------------------------------------------------------
  function fnv1aHash(str) {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= (c + i);
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
  }

  function makeStableTrackId(rootId, normalizedRelPath) {
    return 'loc_' + fnv1aHash(String(rootId || 'root') + '::' + String(normalizedRelPath || '').toLowerCase());
  }

  function makeStableFolderId(rootId, dirPath) {
    return 'fld_' + fnv1aHash(String(rootId || 'root') + '::' + String(dirPath || '').toLowerCase());
  }

  function makeFileFingerprint(size, lastModified) {
    return String(size || 0) + ':' + String(lastModified || 0);
  }

  // ---------------------------------------------------------------------------
  // 4. Bounded Concurrency Queue with Backpressure & Cancellation
  // ---------------------------------------------------------------------------
  class AsyncTaskQueue {
    constructor(concurrency, maxPending) {
      this.concurrency = Math.max(1, Number(concurrency) || 4);
      this.maxPending = Math.max(0, Number(maxPending) || 0); // 0 = unbounded
      this.active = 0;
      this.pending = []; // Array<{ fn, priority, resolve, reject, gen }>
      this.backpressureWaiters = [];
      this.generation = 0;
    }

    get size() {
      return this.pending.length;
    }

    get busy() {
      return this.active > 0 || this.pending.length > 0;
    }

    async waitForCapacity() {
      if (!this.maxPending || this.pending.length < this.maxPending) return;
      await new Promise(resolve => {
        this.backpressureWaiters.push(resolve);
      });
    }

    _releaseCapacityWaiters() {
      if (!this.maxPending || this.pending.length < this.maxPending) {
        const waiters = this.backpressureWaiters;
        this.backpressureWaiters = [];
        for (let i = 0; i < waiters.length; i++) waiters[i]();
      }
    }

    enqueue(fn, priority) {
      const gen = this.generation;
      const prio = Number(priority) || 0;
      return new Promise((resolve, reject) => {
        const job = { fn, priority: prio, resolve, reject, gen };
        if (prio > 0 && this.pending.length > 0) {
          // Insert higher-priority jobs ahead of lower-priority ones
          let idx = this.pending.length;
          while (idx > 0 && this.pending[idx - 1].priority < prio) idx--;
          this.pending.splice(idx, 0, job);
        } else {
          this.pending.push(job);
        }
        this._pump();
      });
    }

    _pump() {
      while (this.active < this.concurrency && this.pending.length > 0) {
        const job = this.pending.shift();
        this._releaseCapacityWaiters();
        if (job.gen !== this.generation) {
          job.resolve(null);
          continue;
        }
        this.active++;
        Promise.resolve()
          .then(() => {
            if (job.gen !== this.generation) return null;
            return job.fn();
          })
          .then(
            res => job.resolve(job.gen === this.generation ? res : null),
            err => job.resolve(null) // Fault-isolated per job
          )
          .finally(() => {
            this.active--;
            this._releaseCapacityWaiters();
            this._pump();
          });
      }
    }

    cancelAll() {
      this.generation++;
      const dropped = this.pending;
      this.pending = [];
      for (let i = 0; i < dropped.length; i++) dropped[i].resolve(null);
      this._releaseCapacityWaiters();
    }
  }

  // ---------------------------------------------------------------------------
  // 5. O(1) Map / Set Library Index (synchronized with legacy arrays)
  // ---------------------------------------------------------------------------
  class MusicLibraryIndex {
    constructor() {
      this.folderById = new Map();       // folderId -> folder
      this.folderByKey = new Map();      // `${rootId}::${dirPath}` -> folder
      this.trackById = new Map();        // trackId -> track
      this.trackIdByPath = new Map();    // `${rootId}::${normRelPath}` -> trackId
      this.folderTrackKeys = new Map();  // folderId -> Map<fileKey, track>
      this.folderTrackIds = new Map();   // folderId -> Set<trackId>
      this.dirtyFolderIds = new Set();
    }

    static folderKey(rootId, dirPath) {
      return String(rootId || 'default') + '::' + String(dirPath || '').toLowerCase();
    }

    static pathKey(rootId, relativePath) {
      return String(rootId || 'default') + '::' + String(relativePath || '').replace(/\\/g, '/').toLowerCase();
    }

    clear() {
      this.folderById.clear();
      this.folderByKey.clear();
      this.trackById.clear();
      this.trackIdByPath.clear();
      this.folderTrackKeys.clear();
      this.folderTrackIds.clear();
      this.dirtyFolderIds.clear();
    }

    registerFolder(folder) {
      if (!folder || !folder.id) return;
      const rootId = folder.rootId || folder.source || 'default';
      this.folderById.set(folder.id, folder);
      if (folder.dirPath) {
        this.folderByKey.set(MusicLibraryIndex.folderKey(rootId, folder.dirPath), folder);
      }
      if (!this.folderTrackKeys.has(folder.id)) this.folderTrackKeys.set(folder.id, new Map());
      if (!this.folderTrackIds.has(folder.id)) this.folderTrackIds.set(folder.id, new Set());
    }

    unregisterFolder(folderId) {
      const folder = this.folderById.get(folderId);
      if (folder) {
        const rootId = folder.rootId || folder.source || 'default';
        if (folder.dirPath) {
          this.folderByKey.delete(MusicLibraryIndex.folderKey(rootId, folder.dirPath));
        }
      }
      this.folderById.delete(folderId);
      this.folderTrackKeys.delete(folderId);
      this.folderTrackIds.delete(folderId);
      this.dirtyFolderIds.delete(folderId);
    }

    getFolderById(folderId) {
      return this.folderById.get(folderId) || null;
    }

    getFolderByKey(rootId, dirPath) {
      return this.folderByKey.get(MusicLibraryIndex.folderKey(rootId, dirPath)) || null;
    }

    registerTrack(track) {
      if (!track || !track.id) return;
      this.trackById.set(track.id, track);
      if (track.relativePath) {
        this.trackIdByPath.set(
          MusicLibraryIndex.pathKey(track.rootId || 'default', track.relativePath),
          track.id
        );
      }
      if (track.folderId) {
        let keyMap = this.folderTrackKeys.get(track.folderId);
        if (!keyMap) {
          keyMap = new Map();
          this.folderTrackKeys.set(track.folderId, keyMap);
        }
        if (track.fileKey) keyMap.set(track.fileKey, track);

        let idSet = this.folderTrackIds.get(track.folderId);
        if (!idSet) {
          idSet = new Set();
          this.folderTrackIds.set(track.folderId, idSet);
        }
        idSet.add(track.id);
        this.dirtyFolderIds.add(track.folderId);
      }
    }

    unregisterTrack(track) {
      if (!track || !track.id) return;
      this.trackById.delete(track.id);
      if (track.relativePath) {
        this.trackIdByPath.delete(MusicLibraryIndex.pathKey(track.rootId || 'default', track.relativePath));
      }
      if (track.folderId) {
        const keyMap = this.folderTrackKeys.get(track.folderId);
        if (keyMap && track.fileKey) keyMap.delete(track.fileKey);
        const idSet = this.folderTrackIds.get(track.folderId);
        if (idSet) idSet.delete(track.id);
        this.dirtyFolderIds.add(track.folderId);
      }
    }

    getTrackById(trackId) {
      return this.trackById.get(trackId) || null;
    }

    getTrackByFolderAndKey(folderId, fileKey) {
      const keyMap = this.folderTrackKeys.get(folderId);
      return keyMap ? (keyMap.get(fileKey) || null) : null;
    }

    getTrackIdByPath(rootId, relativePath) {
      return this.trackIdByPath.get(MusicLibraryIndex.pathKey(rootId, relativePath)) || null;
    }

    hasTrackInFolder(folderId, trackId) {
      const idSet = this.folderTrackIds.get(folderId);
      return idSet ? idSet.has(trackId) : false;
    }

    rebuildFromArrays(folders, tracks) {
      this.clear();
      if (Array.isArray(folders)) {
        for (let i = 0; i < folders.length; i++) this.registerFolder(folders[i]);
      }
      if (Array.isArray(tracks)) {
        for (let i = 0; i < tracks.length; i++) this.registerTrack(tracks[i]);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 6. Bounded LRU Object URL Cache (prevents 10k-100k blob URL leaks)
  // ---------------------------------------------------------------------------
  class ObjectUrlLRU {
    constructor(maxSize) {
      this.maxSize = Math.max(4, Number(maxSize) || 32);
      this.map = new Map(); // trackId -> { url, pinned }
    }

    get(trackId) {
      const item = this.map.get(trackId);
      if (!item) return null;
      // Refresh LRU position
      this.map.delete(trackId);
      this.map.set(trackId, item);
      return item.url;
    }

    set(trackId, url, pinned) {
      const existing = this.map.get(trackId);
      if (existing && existing.url !== url) {
        this._safeRevoke(existing.url);
      }
      this.map.delete(trackId);
      this.map.set(trackId, { url, pinned: !!pinned });
      this._evict();
    }

    pin(trackId) {
      const item = this.map.get(trackId);
      if (item) item.pinned = true;
    }

    unpinAllExcept(keepTrackId) {
      this.map.forEach((item, id) => {
        item.pinned = id === keepTrackId;
      });
    }

    revoke(trackId) {
      const item = this.map.get(trackId);
      if (!item) return;
      this.map.delete(trackId);
      this._safeRevoke(item.url);
    }

    _evict() {
      if (this.map.size <= this.maxSize) return;
      for (const [id, item] of this.map) {
        if (this.map.size <= this.maxSize) break;
        if (item.pinned) continue;
        this.map.delete(id);
        this._safeRevoke(item.url);
      }
    }

    _safeRevoke(url) {
      if (url && typeof url === 'string' && url.startsWith('blob:')) {
        try { URL.revokeObjectURL(url); } catch (e) {}
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 7. Persistent IndexedDB Music Index (no full audio blobs stored)
  // ---------------------------------------------------------------------------
  const INDEX_DB_NAME = 'noappmusic_index_v1';
  const INDEX_DB_VERSION = 1;

  const MusicIndexDB = {
    _dbPromise: null,
    _disabled: false,

    _open() {
      if (this._disabled) return Promise.resolve(null);
      if (this._dbPromise) return this._dbPromise;
      this._dbPromise = new Promise(resolve => {
        if (!global.indexedDB) {
          this._disabled = true;
          resolve(null);
          return;
        }
        try {
          const req = indexedDB.open(INDEX_DB_NAME, INDEX_DB_VERSION);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains('roots')) {
              db.createObjectStore('roots', { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains('folders')) {
              const s = db.createObjectStore('folders', { keyPath: 'id' });
              s.createIndex('by_root', 'rootId', { unique: false });
            }
            if (!db.objectStoreNames.contains('tracks')) {
              const s = db.createObjectStore('tracks', { keyPath: 'id' });
              s.createIndex('by_root', 'rootId', { unique: false });
              s.createIndex('by_folder', 'folderId', { unique: false });
            }
            if (!db.objectStoreNames.contains('metadata')) {
              db.createObjectStore('metadata', { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains('artwork')) {
              db.createObjectStore('artwork', { keyPath: 'id' });
            }
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => {
            this._disabled = true;
            resolve(null);
          };
          req.onblocked = () => resolve(null);
        } catch (e) {
          this._disabled = true;
          resolve(null);
        }
      });
      return this._dbPromise;
    },

    async getAll(storeName) {
      const db = await this._open();
      if (!db) return [];
      return new Promise(resolve => {
        try {
          const tx = db.transaction(storeName, 'readonly');
          const req = tx.objectStore(storeName).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => resolve([]);
        } catch (e) {
          resolve([]);
        }
      });
    },

    async putBulk(storeName, records) {
      if (!records || !records.length) return false;
      const db = await this._open();
      if (!db) return false;
      return new Promise(resolve => {
        try {
          const tx = db.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          for (let i = 0; i < records.length; i++) {
            try { store.put(records[i]); } catch (e) {}
          }
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch (e) {
          resolve(false);
        }
      });
    },

    async deleteBulk(storeName, keys) {
      if (!keys || !keys.length) return false;
      const db = await this._open();
      if (!db) return false;
      return new Promise(resolve => {
        try {
          const tx = db.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          for (let i = 0; i < keys.length; i++) {
            try { store.delete(keys[i]); } catch (e) {}
          }
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (e) {
          resolve(false);
        }
      });
    },

    async deleteByRoot(storeName, rootId) {
      const db = await this._open();
      if (!db || !rootId) return false;
      return new Promise(resolve => {
        try {
          const tx = db.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          const idx = store.index('by_root');
          const req = idx.openKeyCursor(IDBKeyRange.only(rootId));
          req.onsuccess = () => {
            const cursor = req.result;
            if (cursor) {
              store.delete(cursor.primaryKey);
              cursor.continue();
            }
          };
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (e) {
          resolve(false);
        }
      });
    }
  };

  // ---------------------------------------------------------------------------
  // 8. Inline Web Worker for Fast ID3v2 Header Parsing (<= 64 KB slice)
  // ---------------------------------------------------------------------------
  const WORKER_SOURCE = `
    function decodeText(bytes, encoding) {
      try {
        if (encoding === 1 || encoding === 2) {
          const td = new TextDecoder(encoding === 2 ? 'utf-16be' : 'utf-16le');
          return td.decode(bytes).replace(/\\0/g, '').trim();
        }
        if (encoding === 3) {
          return new TextDecoder('utf-8').decode(bytes).replace(/\\0/g, '').trim();
        }
        return new TextDecoder('iso-8859-1').decode(bytes).replace(/\\0/g, '').trim();
      } catch (e) {
        return '';
      }
    }
    function readSynchsafe(view, off) {
      return ((view.getUint8(off) & 0x7f) << 21) |
             ((view.getUint8(off + 1) & 0x7f) << 14) |
             ((view.getUint8(off + 2) & 0x7f) << 7) |
             (view.getUint8(off + 3) & 0x7f);
    }
    function parseID3v2(buffer) {
      const view = new DataView(buffer);
      const len = buffer.byteLength;
      if (len < 10) return null;
      if (view.getUint8(0) !== 0x49 || view.getUint8(1) !== 0x44 || view.getUint8(2) !== 0x33) return null;
      const version = view.getUint8(3);
      const tagSize = Math.min(len - 10, readSynchsafe(view, 6));
      const out = {};
      let pos = 10;
      const end = 10 + tagSize;
      while (pos + 10 <= end) {
        const id = String.fromCharCode(
          view.getUint8(pos), view.getUint8(pos + 1), view.getUint8(pos + 2), view.getUint8(pos + 3)
        );
        if (id === '\\0\\0\\0\\0' || !/^[A-Z0-9]{4}$/.test(id)) break;
        const size = version === 4 ? readSynchsafe(view, pos + 4) : view.getUint32(pos + 4, false);
        pos += 10;
        if (size <= 0 || pos + size > len) break;
        if (id === 'TIT2' || id === 'TPE1' || id === 'TALB' || id === 'TCON' || id === 'TYER' || id === 'TDRC') {
          const enc = view.getUint8(pos);
          const text = decodeText(new Uint8Array(buffer, pos + 1, size - 1), enc);
          if (text) {
            if (id === 'TIT2') out.title = text;
            else if (id === 'TPE1') out.artistName = text;
            else if (id === 'TALB') out.albumName = text;
            else if (id === 'TCON') out.genre = text.replace(/^\\(\\d+\\)/, '').trim() || text;
            else if (id === 'TYER' || id === 'TDRC') out.year = text.slice(0, 4);
          }
        }
        pos += size;
      }
      return Object.keys(out).length ? out : null;
    }
    self.onmessage = function(ev) {
      const msg = ev.data || {};
      let meta = null;
      try {
        if (msg.buffer) meta = parseID3v2(msg.buffer);
      } catch (e) {
        meta = null;
      }
      self.postMessage({ jobId: msg.jobId, trackId: msg.trackId, meta });
    };
  `;

  class MetadataWorkerClient {
    constructor() {
      this.worker = null;
      this.disabled = false;
      this.nextJobId = 1;
      this.callbacks = new Map();
    }

    _ensureWorker() {
      if (this.disabled || this.worker) return this.worker;
      if (typeof Worker !== 'function' || typeof Blob !== 'function') {
        this.disabled = true;
        return null;
      }
      try {
        const blob = new Blob([WORKER_SOURCE], { type: 'application/javascript' });
        const url = URL.createObjectURL(blob);
        const w = new Worker(url);
        URL.revokeObjectURL(url);
        w.onmessage = ev => {
          const data = ev.data || {};
          const cb = this.callbacks.get(data.jobId);
          if (cb) {
            this.callbacks.delete(data.jobId);
            cb(data.meta || null);
          }
        };
        w.onerror = () => {
          this.disabled = true;
          this.terminate();
        };
        this.worker = w;
        return w;
      } catch (e) {
        this.disabled = true;
        return null;
      }
    }

    async parseFileHeader(file, trackId) {
      if (!file || typeof file.slice !== 'function') return null;
      // Only inspect first 64 KB header slice — never read full audio file into RAM
      let buffer = null;
      try {
        buffer = await file.slice(0, 65536).arrayBuffer();
      } catch (e) {
        return null;
      }
      const w = this._ensureWorker();
      if (!w) return null;
      return new Promise(resolve => {
        const jobId = this.nextJobId++;
        const timer = setTimeout(() => {
          this.callbacks.delete(jobId);
          resolve(null);
        }, 4000);
        this.callbacks.set(jobId, meta => {
          clearTimeout(timer);
          resolve(meta);
        });
        try {
          w.postMessage({ jobId, trackId, buffer }, [buffer]);
        } catch (e) {
          clearTimeout(timer);
          this.callbacks.delete(jobId);
          resolve(null);
        }
      });
    }

    cancelAll() {
      this.callbacks.forEach(cb => cb(null));
      this.callbacks.clear();
    }

    terminate() {
      this.cancelAll();
      if (this.worker) {
        try { this.worker.terminate(); } catch (e) {}
        this.worker = null;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 9. Lazy File Resolver with In-Flight Deduplication
  // ---------------------------------------------------------------------------
  const pendingFileResolutions = new Map();

  async function resolveTrackFile(track) {
    if (!track) return null;
    if (track.fileRef) return track.fileRef;
    if (!track.fileHandle || typeof track.fileHandle.getFile !== 'function') return null;
    if (pendingFileResolutions.has(track.id)) {
      return pendingFileResolutions.get(track.id);
    }
    const p = track.fileHandle.getFile()
      .then(file => {
        if (file) {
          track.fileSize = file.size;
          track.lastModified = file.lastModified || 0;
          track.fingerprint = makeFileFingerprint(file.size, file.lastModified);
          // Do not cache File object permanently if track was removed; keep lightweight reference
          track.fileRef = file;
        }
        return file || null;
      })
      .catch(() => null)
      .finally(() => {
        pendingFileResolutions.delete(track.id);
      });
    pendingFileResolutions.set(track.id, p);
    return p;
  }

  global.NOAPPMUSIC_SCANNER = {
    AUDIO_EXT_RE,
    createScannerConfig,
    detectMobileProfile,
    shouldSkipDir,
    isAudioFileName,
    isAudioFile,
    adaptiveYield,
    perfMark,
    perfMeasure,
    fnv1aHash,
    makeStableTrackId,
    makeStableFolderId,
    makeFileFingerprint,
    AsyncTaskQueue,
    MusicLibraryIndex,
    ObjectUrlLRU,
    MusicIndexDB,
    MetadataWorkerClient,
    resolveTrackFile
  };
})(window);
