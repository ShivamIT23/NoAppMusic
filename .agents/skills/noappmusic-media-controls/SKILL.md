---
name: noappmusic-media-controls
description: >-
  Guidelines for synchronizing NoAppMusic playback controls across the Android
  notification shade, lock screen, Bluetooth headsets, and wired media buttons
  using MediaSession and Notification.MediaStyle. Activate when editing
  MusicPlaybackService.kt media actions, album art loading, lock-screen
  visibility, or syncMediaSession() in public/engine/script.js. Complements
  android-notifications and android-media3-exoplayer.
---

# NoAppMusic Media Controls

Governs native notification, lock-screen, Bluetooth, and headset control integration between `MusicPlaybackService.kt`, `MainActivity.kt`, and `public/engine/script.js`.

> Complements installed skills: `android-notifications` and `android-media3-exoplayer`.

## Activation Conditions
- Editing `MediaSession`, `PlaybackState`, `MediaMetadata`, or `Notification.MediaStyle` in `MusicPlaybackService.kt`.
- Updating `updateNowPlaying`, `updatePlaybackPosition`, or `__noAppMusicOnMediaAction` in `MainActivity.kt` / `public/engine/script.js`.
- Fixing missing album art, stale song title, broken seek bar, or unresponsive Bluetooth/lock-screen buttons.

## Core Architectural Rules
- **Keep notification, Bluetooth, and lock-screen controls synchronized with the website player** as one source of truth.
- Use Android's `MediaSession` + `Notification.MediaStyle` linked via `setMediaSession(mediaSession.sessionToken)` (no extra dependency needed for the lightweight wrapper; migrate to Media3 `MediaSessionService` if ExoPlayer is adopted).
- Always set `Notification.VISIBILITY_PUBLIC` on both the `NotificationChannel` and notification builder so controls and metadata appear on the lock screen.

## Project-Specific Implementation Guidelines

### 1. Metadata & Actions Contract
- **`MediaMetadata`**: `TITLE`, `ARTIST`, `ALBUM`, `DURATION` (ms), `ALBUM_ART`, `ART`.
- **`PlaybackState`**: `STATE_PLAYING` / `STATE_PAUSED`, current position (ms), playback speed (`1.0f` playing, `0.0f` paused), actions bitmask:
  - `ACTION_PLAY`, `ACTION_PAUSE`, `ACTION_PLAY_PAUSE`, `ACTION_SKIP_TO_NEXT`, `ACTION_SKIP_TO_PREVIOUS`, `ACTION_SEEK_TO`, `ACTION_STOP`.
- **Compact notification actions**: Previous (`0`), Play/Pause (`1`), Next (`2`) with `setShowActionsInCompactView(0, 1, 2)`.

### 2. Async Album Art Loading
Load cover art off the main thread in `artExecutor`, supporting all three URL shapes emitted by NoAppMusic:
1. Native `MediaStore` art: `/__native_media__/art/<albumId>` → `contentResolver.loadThumbnail(albumUri, Size(256, 256), null)` (API 29+) or `content://media/external/audio/albumart/<albumId>` (API 24–28).
2. Inline `data:image/...;base64,...` covers (e.g., generated SVG/raster covers).
3. Remote `https://` artwork (Audius tracks).

Verify `coverUrl == currentCoverUrl` before applying the decoded bitmap to avoid race conditions during rapid track skipping.

### 3. Handling Notification & Bluetooth Actions
Route every `MediaSession.Callback` and `PendingIntent` action (`ACTION_PLAY`, `ACTION_PAUSE`, `ACTION_NEXT`, `ACTION_PREV`, `ACTION_SEEK_TO`) through `mediaActionListener` → `window.__noAppMusicOnMediaAction(action, seekSec)` on the main thread, then immediately re-sync `syncMediaSession(curTrack)`.

### 4. Low-Noise Notification Channel
- `CHANNEL_ID = "noappmusic_playback"`
- `NotificationManager.IMPORTANCE_LOW`
- `setShowBadge(false)`
- `setOnlyAlertOnce(true)` so track changes and play/pause updates never chime or vibrate.

## Security Requirements
- Always use `PendingIntent.FLAG_IMMUTABLE` on all notification `PendingIntent`s.
- Keep `MusicPlaybackService` `android:exported="false"`.
- Enforce strict HTTPS on remote artwork fetches with short connect/read timeouts (`5000ms`).
- Never send sensitive user info in lock-screen metadata.

## Error Handling & Fallback Strategies
- If artwork download fails or times out, leave `currentArtBitmap = null` and still update title, artist, album, and controls immediately.
- If the user revokes `POST_NOTIFICATIONS` on Android 13+, keep playback working normally without crashing.
- Guard `mediaSession.release()` in `onDestroy()` with `try/catch`.

## Android API Compatibility (`minSdk 24` – `targetSdk 35`)
- `android.media.session.MediaSession` and `Notification.MediaStyle`: available since API 21 (safe on `minSdk 24`).
- **API 33+ (`TIRAMISU`)**: System media player widget automatically renders Play/Pause/Prev/Next/Scrubber from `MediaSession` metadata & `PlaybackState`.
- **API 29+ (`Q`)**: Use `contentResolver.loadThumbnail(...)` for album art.
- **API 26+ (`O`)**: Create `NotificationChannel` before posting notifications.

## Performance & Memory Optimization
- Decode artwork at thumbnail resolution (`256×256` max), never full-resolution images, to keep binder/notification IPC payloads small.
- Throttle `updatePlaybackPosition` calls from JS to ~1 Hz (`lastMediaPosTick >= 1000`); the OS interpolates smooth scrubber movement using `PlaybackState`'s speed and timestamp.
- Only call `refreshForegroundNotification()` on track/cover/play-state changes — not on every position tick.

## Testing & Verification Checklist
- [ ] Playing a song displays its real title, artist, album, and cover art in the notification shade and lock screen.
- [ ] Previous, Play/Pause, Next, and scrubber seek work from the lock screen and notification shade.
- [ ] Bluetooth headset / earbuds Play/Pause and Next/Prev trigger the corresponding track change in the website UI.
- [ ] Rapidly skipping 5 tracks leaves the final track's artwork and title accurate (no race condition).
- [ ] Switching tracks does not vibrate or play notification sounds.

## Official Android Documentation References
- [Implement a media app with MediaSession](https://developer.android.com/media/legacy/media-buttons)
- [Notification.MediaStyle](https://developer.android.com/reference/android/app/Notification.MediaStyle)
- [POST_NOTIFICATIONS runtime permission](https://developer.android.com/develop/ui/views/notifications/notification-permission)
- [MediaSession](https://developer.android.com/reference/android/media/session/MediaSession)
