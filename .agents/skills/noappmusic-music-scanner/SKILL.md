---
name: noappmusic-music-scanner
description: >-
  Guidelines for instant local audio discovery in NoAppMusic using Android
  MediaStore inside the APK, Storage Access Framework (SAF) for user-selected
  folders, and scanner.js in browsers. Activate when modifying MediaStore
  queries, ContentObserver refresh, permission flows, SAF folder picking, or
  incremental track reconciliation. Complements android-storage-media-access.
---

# NoAppMusic Music Scanner

Governs how NoAppMusic discovers local audio files instantly on Android without crawling storage recursively.

> Complements installed skills: `android-storage-media-access`, `android-privacy-compliance`, and `android-api-compatibility`.

## Activation Conditions
- Editing `queryMediaStoreAsync()`, `ContentObserver`, or `audioPermission` logic in `android-app/app/src/main/java/online/noappmusic/app/MainActivity.kt`.
- Adding Storage Access Framework (`ACTION_OPEN_DOCUMENT_TREE` / `ACTION_OPEN_DOCUMENT`) folder or document picking.
- Modifying `syncNativeMediaStoreTracks()` in `public/engine/script.js` or `public/engine/scanner.js`.
- Fixing missing tracks, duplicate entries, slow first-load scanning, or permission prompts.

## Core Architectural Rules
- **Use `MediaStore.Audio.Media`** for automatic native music discovery inside the APK. Do not request `MANAGE_EXTERNAL_STORAGE` or scan `/sdcard` recursively with `java.io.File`.
- **Use the Storage Access Framework (SAF)** for user-selected folders or documents outside `MediaStore`.
- **Never duplicate browser ID3 parsing** for `MediaStore` tracks — `MediaStore` already provides `TITLE`, `ARTIST`, `ALBUM`, `ALBUM_ID`, `DURATION`, `SIZE`, and `DATE_MODIFIED`.
- Preserve `public/engine/scanner.js` (IndexedDB index, FNV-1a stable IDs, bounded concurrency, 64 KB ID3 Web Worker) for mobile and desktop browsers.

## Project-Specific Implementation Guidelines

### 1. Permission Matrix
- **Android 13+ (API 33+)**: Request `Manifest.permission.READ_MEDIA_AUDIO`.
- **Android 7–12 (API 24–32)**: Request `Manifest.permission.READ_EXTERNAL_STORAGE` (`android:maxSdkVersion="32"`).
- Request startup permissions together using `ActivityResultContracts.RequestMultiplePermissions()` so dialogs do not conflict.

### 2. Fast `MediaStore` Query
- Use `MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL)` on API 29+ (`EXTERNAL_CONTENT_URI` on API 24–28).
- Select with `${MediaStore.Audio.Media.IS_MUSIC} != 0 OR ${MediaStore.Audio.Media.DURATION} >= 10000` so downloaded songs are included while short notification blips are excluded.
- Use `RELATIVE_PATH` and `BUCKET_DISPLAY_NAME` on API 29+; fall back to deprecated `DATA` column only on API 24–28.
- Run queries exclusively on a dedicated background executor (`ioExecutor`).

### 3. Live Change Detection (`ContentObserver`)
- Register a `ContentObserver` on `MediaStore.Audio.Media.EXTERNAL_CONTENT_URI` only while permission is granted.
- Debounce `onChange` by `1500ms` (`removeCallbacks` + `postDelayed`) so batch downloads or copies trigger a single incremental rescan.
- Unregister in `onDestroy()` to avoid context leaks.

### 4. Incremental JS Reconciliation
In `public/engine/script.js` (`syncNativeMediaStoreTracks`):
- Key native tracks deterministically as `ms_<mediaStoreId>` and folders as `msfld_<fnv1a(folderPath)>`.
- Update metadata in place for existing tracks; add new tracks; prune removed `source === 'mediastore'` tracks without touching browser/handle/server/cloud tracks.
- Mark `_metaParsed: true` so the ID3 Web Worker skips `MediaStore` tracks.

### 5. Optional SAF Folder Picker
When adding user-selected folders natively:
- Launch `Intent.ACTION_OPEN_DOCUMENT_TREE` and call `contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)`.
- Keep document URI traversal shallow, fault-isolated, and off the UI thread.

## Security Requirements
- Never request `MANAGE_EXTERNAL_STORAGE` or broad write permissions.
- Keep local audio files strictly on-device; never upload them automatically.
- Sanitize or ignore blank/corrupt metadata (`"<unknown>"` → `"Unknown Artist"` / `"Unknown Album"`).
- Do not expose raw filesystem paths (`DATA` column) to JavaScript; emit only virtual URLs (`/__native_media__/audio/<id>` and `/art/<albumId>`).

## Error Handling & Fallback Strategies
- Always wrap `contentResolver.query(...)` in `try/catch` and Kotlin `.use { cursor -> ... }` so cursors never leak on exception.
- If permission is denied, notify JS via `__noAppMusicOnPermissionResult(false)` and keep the app usable for online Audius discovery, offline synth mixes, and SAF manual file picking.
- If `loadThumbnail` throws for an album without embedded art, return `404` cleanly so the UI falls back to the deterministic folder cover.

## Android API Compatibility (`minSdk 24` – `targetSdk 35`)
- **API 33+**: `READ_MEDIA_AUDIO` replaces `READ_EXTERNAL_STORAGE`.
- **API 29+ (`Q`)**: `VOLUME_EXTERNAL`, `RELATIVE_PATH`, `BUCKET_DISPLAY_NAME`, and `contentResolver.loadThumbnail(...)` are available.
- **API 24–28**: Use `EXTERNAL_CONTENT_URI`, `DATA` (parent folder extraction only), and `content://media/external/audio/albumart/<albumId>`.

## Performance & Memory Optimization
- Request only the columns actually needed in the projection array.
- Never fetch album art bitmaps during the `MediaStore` scan — emit `/__native_media__/art/<albumId>` and load thumbnails lazily as rows enter the viewport.
- For `10,000+` songs, keep cursor iteration allocation-light and batch JS updates.
- Shut down `ioExecutor` in `MainActivity.onDestroy()`.

## Testing & Verification Checklist
- [ ] Fresh install prompts for `READ_MEDIA_AUDIO` (API 33+) or `READ_EXTERNAL_STORAGE` (API 24–32).
- [ ] Allowing permission populates songs in under ~1 second for a typical library (500–2,000 tracks).
- [ ] Downloading a new MP3 triggers the debounced `ContentObserver` and adds the song without restarting the app.
- [ ] Deleting a song removes it on the next rescan without leaving dead rows.
- [ ] Denying permission does not crash and still allows manual file selection + online discovery.
- [ ] No `Cursor` leak warnings appear in Logcat StrictMode.

## Official Android Documentation References
- [Access media files from shared storage (MediaStore)](https://developer.android.com/training/data-storage/shared/media)
- [Access documents and other files (SAF)](https://developer.android.com/training/data-storage/shared/documents-files)
- [Request runtime permissions](https://developer.android.com/training/permissions/requesting)
- [MediaStore.Audio.Media](https://developer.android.com/reference/android/provider/MediaStore.Audio.Media)
