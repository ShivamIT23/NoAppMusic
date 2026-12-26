---
name: noappmusic-state-sync
description: >-
  Guidelines for maintaining a single authoritative playback and library state
  across the NoAppMusic website (public/engine/script.js), Android native layer
  (MainActivity.kt, MusicPlaybackService.kt), notifications, and UI panels.
  Activate when syncing track state, queues, shuffle, repeat, sleep timer,
  listening stats, permissions, or APK version/update prompts.
---

# NoAppMusic State Sync

Prevents split-brain playback, stale notifications, duplicate tracks, and out-of-sync controls between JavaScript and Kotlin.

> Complements installed skills: `android-coroutines-expert` and `android-process-lifecycle`.

## Activation Conditions
- Adding or modifying state fields shared between `public/engine/script.js` and `android-app/`.
- Fixing bugs where the web player shows "Playing" while the notification shows "Paused" (or vice versa).
- Synchronizing queue, shuffle, repeat, playback speed, sleep timer, listening stats, or `MediaStore` rescan results.
- Updating version comparison logic between `build.gradle.kts`, `public/apk-version.json`, and `src/components/ExtensionControls.tsx`.

## Core Architectural Rules
- **Maintain one authoritative playback state.**
  - Under the current architecture, `public/engine/script.js` + `audio.js` own the canonical track/queue/play-state; `MusicPlaybackService.kt` is a **projection/mirror** for OS notification & lock-screen surfaces and forwards user actions back to JS.
  - If playback moves to native `Media3 ExoPlayer` in the future, flip ownership so `ExoPlayer` / `MediaSessionService` is authoritative and the website UI mirrors native state snapshots.
- **Avoid ping-pong event loops.** Mirror updates from Kotlin → JS must never trigger redundant JS → Kotlin echoes if the state has not changed.

## Project-Specific Implementation Guidelines

### 1. State Ownership Matrix
| Domain | Authoritative Owner | Mirror / Consumer |
| :--- | :--- | :--- |
| Current track, queue, shuffle, repeat, sleep timer | `public/engine/script.js` | `MusicPlaybackService` (`MediaSession` metadata/state) |
| Play/Pause/Seek position | Active audio engine (`audio.js` today) | Notification scrubber, UI player bar |
| Device audio catalog (`MediaStore`) | Android `MediaStore` DB | `localTracks` / `localFolders` (`source: 'mediastore'`) |
| Browser folder/file catalog | IndexedDB (`noappmusic_index_v1`) | `localTracks` / `localFolders` |
| Playlists, EQ presets, theme, listening stats | `localStorage` (`noappmusic_state_v1`) | Cloud backup (when signed in) |
| Installed vs latest APK version | `build.gradle.kts` `versionName` vs `public/apk-version.json` | `ExtensionControls.tsx` prompt |

### 2. Idempotent Sync & Deduplication
- Track native `MediaStore` items by stable key `ms_<id>` and folders by `msfld_<fnv1a(folderPath)>`.
- Reconcile add/update/remove cleanly without wiping unrelated `handle`, `server`, `online`, or `cloud` tracks.
- For `updateNowPlaying`, pass `positionSec` and `durationSec` cleanly coerced to finite non-negative numbers.

### 3. Single Source of Truth for APK Version
Keep `versionName` in `android-app/app/build.gradle.kts` and `"version"` in `public/apk-version.json` synchronized on every release:
- `installed >= latest` inside APK → hide prompt completely.
- `installed < latest` inside APK → show **Update the NoAppMusic app? / Update APK** with per-version dismiss key (`noappmusic_apk_update_dismissed_<version>`).
- Outside APK on mobile browser → show **Install the NoAppMusic app? / Download APK**.

## Security Requirements
- Never trust incoming JS action strings or numeric values without allowlisting and clamping (`NaN`/`Infinity` checks, non-negative positions).
- Do not persist auth tokens or private metadata across unencrypted shared logs or intent extras unnecessarily.

## Error Handling & Fallback Strategies
- Guard against race conditions where a native `ContentObserver` scan fires before the WebView finishes loading the page (re-check/trigger scan in `restoreSavedFolders()` once JS is ready).
- On track switch race conditions in async `ensureTrackPlayableUrl`, continue using `activePlayRequestToken` so stale resolutions never overwrite the newly selected track.
- If a notification `seek` command arrives while metadata is still loading, clamp to `[0, duration]` safely.

## Android API Compatibility (`minSdk 24` – `targetSdk 35`)
- Ensure `Intent` extras used between `MainActivity` and `MusicPlaybackService` use primitive types (`String`, `Boolean`, `Long`) to avoid `Parcelable` API differences across Android 7–15.
- Handle `onSaveInstanceState` / `restoreState` cleanly so activity recreation preserves UI navigation state.

## Performance & Memory Optimization
- Throttle position syncs to ~1 Hz instead of every `requestAnimationFrame` tick.
- Only trigger full UI re-renders (`renderLibrary()`, `renderMainView()`) when `syncNativeMediaStoreTracks` actually detects changes or on initial load.
- Avoid deep-cloning the entire `localTracks` array during sync loops; use `libraryIndex` `Map`/`Set` O(1) lookups.

## Testing & Verification Checklist
- [ ] Play/Pause from UI updates notification immediately; Play/Pause from lock screen updates UI immediately.
- [ ] Seeking from notification moves the web UI scrubber and audio position to the same timestamp.
- [ ] Adding/deleting a song on the phone updates the app list without duplicating existing songs or wiping browser playlists.
- [ ] Bumping `public/apk-version.json` higher than `versionName` switches the in-app prompt to **Update APK**; matching versions hide it.
- [ ] No infinite feedback loops or excessive IPC calls appear in Logcat during playback.

## Official Android Documentation References
- [Guide to app architecture](https://developer.android.com/topic/architecture)
- [Save UI states](https://developer.android.com/topic/libraries/architecture/saving-states)
- [MediaSession PlaybackState](https://developer.android.com/reference/android/media/session/PlaybackState)
