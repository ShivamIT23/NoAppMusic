---
name: noappmusic-offline-cache
description: >-
  Guidelines for offline-first storage, IndexedDB music indexing, Service
  Worker caching, cloud backup (SHA-256 deduplicated R2), and WebView cache
  configuration in NoAppMusic. Activate when editing public/sw.js,
  MusicIndexDB in public/engine/scanner.js, lyrics/metadata caching, or APK
  offline startup behavior. Complements android-offline-first.
---

# NoAppMusic Offline Cache

Governs how NoAppMusic stays fast and usable offline across IndexedDB, `localStorage`, Service Worker (`public/sw.js`), WebView HTTP cache, and optional cloud backup.

> Complements installed skills: `android-offline-first`, `android-connectivity`, and `android-privacy-compliance`.

## Activation Conditions
- Modifying `public/sw.js`, `MusicIndexDB` (`noappmusic_index_v1`) in `public/engine/scanner.js`, or `localStorage` state keys (`noappmusic_state_v1`, `noappmusic_site_content_v1`).
- Adjusting WebView `cacheMode` or offline fallback behavior in `MainActivity.kt`.
- Adding offline caching for lyrics, album art, playlists, listening stats, or cloud tracks.

## Core Architectural Rules
- **Keep local audio files on-device.** Never copy or duplicate full local audio blobs into IndexedDB or upload them without explicit user action (such as clicking Save to Cloud).
- **Index metadata only** in `noappmusic_index_v1` (roots, folders, tracks, metadata, artwork).
- Rely on Android `MediaStore` as the authoritative index for device tracks inside the APK — do not persist redundant `MediaStore` copies into `FolderHandleStore`.
- Preserve offline playback for local files, offline synth mixes, and cached playlists when there is no internet connection.

## Project-Specific Implementation Guidelines

### 1. Storage Layers in NoAppMusic
| Layer | Store / Key | Contents |
| :--- | :--- | :--- |
| **`localStorage`** | `noappmusic_state_v1` | Playlists, queue, theme, EQ, playback speed, sleep prefs, listening stats |
| **`localStorage`** | `noappmusic_site_content_v1` | Cached initial site content |
| **`localStorage`** | `noappmusic_apk_*` | Dismiss flags for install prompt / version-scoped update prompt |
| **IndexedDB** | `noappmusic_index_v1` | Browser-scanned folders, tracks, metadata, artwork (no full audio blobs) |
| **Service Worker** | `public/sw.js` | App shell assets (`/engine/*.js`, icons, static UI) |
| **Android `MediaStore`** | OS SQLite DB | Instant authoritative index of device audio when inside the APK |

### 2. WebView Caching (`MainActivity.kt`)
- Use `WebSettings.LOAD_DEFAULT` while online so `/apk-version.json` (`cache: 'no-store'`) and engine updates stay fresh.
- Never force `LOAD_CACHE_ONLY` unconditionally — users would never receive new website features or APK update prompts.
- Keep `domStorageEnabled = true` so `localStorage` and IndexedDB persist across APK restarts.

### 3. Cloud Backup Integration
Cloud backup (`/api/cloud/check` → SHA-256 deduplication before R2 upload in `public/engine/script.js`) must remain strictly opt-in and require an authenticated user session.

## Security Requirements
- Never cache sensitive authentication cookies, API secrets, or private cloud stream responses in public/shared caches.
- Handle `QuotaExceededError` gracefully on every `localStorage.setItem` and IndexedDB `putBulk` call.
- Do not bypass HTTPS for Service Worker registration or offline fetches.

## Error Handling & Fallback Strategies
- Always wrap `localStorage` reads/writes in `try/catch` (handles restricted storage or full disk).
- If IndexedDB fails to open (`_disabled = true` in `MusicIndexDB`), degrade cleanly to in-memory indexing without crashing the player.
- When offline, Audius online discovery requests should fail cleanly with a non-blocking message while local tracks and offline mixes keep playing.
- When fetching `/apk-version.json`, swallow network errors silently so offline launches never show spurious errors or false update prompts.

## Android API Compatibility (`minSdk 24` – `targetSdk 35`)
- Service Worker and IndexedDB work out of the box in Android System WebView on API 24+.
- Check network state using `ConnectivityManager` + `NetworkCapabilities` (never deprecated `NetworkInfo`) if adding native connectivity awareness.
- `android:allowBackup="true"` is currently set in `AndroidManifest.xml`; audit backup rules before storing any sensitive tokens natively.

## Performance & Memory Optimization
- Batch IndexedDB writes with `putBulk` (`idbBulkSize`: 250 on mobile, 500 on desktop).
- Cache album art thumbnails with `Cache-Control: private, max-age=86400` in `MainActivity.serveAlbumArt` so scrolling track lists stays smooth.
- Bound `blob:` URLs via `ObjectUrlLRU` (`maxObjectUrls`: 24 on mobile) to avoid OOM crashes on large libraries.

## Testing & Verification Checklist
- [ ] Launching the APK in Airplane Mode still opens the cached UI and plays local `MediaStore` tracks + offline synth mixes.
- [ ] Playlists, EQ presets, theme, and listening stats survive force-stopping and reopening the APK.
- [ ] `/apk-version.json` is never served stale when online (`cache: 'no-store'`).
- [ ] Large local scans never store full audio file blobs in IndexedDB.
- [ ] `QuotaExceededError` does not break playback or crash the UI.

## Official Android Documentation References
- [Offline-first app architecture](https://developer.android.com/topic/architecture/data-layer/offline-first)
- [WebView offline loading / CacheMode](https://developer.android.com/reference/android/webkit/WebSettings#setCacheMode(int))
- [ConnectivityManager & network state](https://developer.android.com/training/basics/network-ops/reading-network-state)
- [Auto Backup for Apps](https://developer.android.com/identity/data/autobackup)
