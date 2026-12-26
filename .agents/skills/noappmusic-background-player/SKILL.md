---
name: noappmusic-background-player
description: >-
  Guidelines for reliable background, Recent Apps, and lock-screen audio
  playback in the NoAppMusic Android APK (MusicPlaybackService.kt and
  BackgroundWebView in MainActivity.kt), including foreground service lifecycle,
  WakeLock discipline, battery optimization policy, and Media3
  MediaSessionService migration rules. Complements android-background-execution
  and android-process-lifecycle.
---

# NoAppMusic Background Player

Governs background execution and screen-off playback in `android-app/app/src/main/java/online/noappmusic/app/MusicPlaybackService.kt` and `MainActivity.kt`.

> Complements installed skills: `android-background-execution`, `android-media3-exoplayer`, `android-notifications`, and `android-process-lifecycle`.

## Activation Conditions
- Editing `MusicPlaybackService.kt`, `BackgroundWebView`, `WAKE_LOCK` handling, or `AndroidManifest.xml` service declarations.
- Debugging audio pausing when the user presses Home, switches to Recent Apps, or locks the screen.
- Migrating background playback to Media3 `MediaSessionService`.
- Reviewing battery usage, Doze mode behavior, or Play Store foreground service compliance.

## Core Architectural Rules
- **Avoid unnecessary foreground services, wake locks, and battery drain.**
  - Run `MusicPlaybackService` in the foreground with `PARTIAL_WAKE_LOCK` **while playing**; release the `WakeLock` and allow the service to demote or stop when paused/idle.
- **Avoid aggressive `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` prompts** unless strictly needed; Play Store restricts this permission for apps that can use standard `mediaPlayback` foreground services.
- If migrating audio decoding out of WebView into native Android, use **`Media3 ExoPlayer` + `MediaSessionService`** instead of rolling a custom foreground service.
- Handle Home button, Recent Apps, Back button (`moveTaskToBack(true)`), activity recreation, process death, and screen locking gracefully.

## Project-Specific Implementation Guidelines

### 1. Current Foreground Service (`MusicPlaybackService.kt`)
- Declared in `AndroidManifest.xml` with:
  ```xml
  <service
      android:name=".MusicPlaybackService"
      android:enabled="true"
      android:exported="false"
      android:foregroundServiceType="mediaPlayback"
      android:stopWithTask="false" />
  ```
- Starts foreground with `ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK` on API 29+.
- Holds a non-reference-counted `PARTIAL_WAKE_LOCK` (`"NoAppMusic::PlaybackWakeLock"`).

### 2. `BackgroundWebView` Visibility Behavior
`MainActivity.BackgroundWebView` ignores `View.GONE` / `View.INVISIBLE` in `onWindowVisibilityChanged` and skips `webView.onPause()` / `pauseTimers()` so Chromium keeps playing audio when minimized or locked.
- Tradeoff: keeps JS timers/rendering slightly more active than a pure `MediaSessionService`. Pause heavy UI work (visualizer canvases, lyric RAF loops) inside `document.hidden` checks in `public/engine/script.js` and `audio.js`.

### 3. Proper WakeLock Discipline
Acquire the `WakeLock` only while `currentIsPlaying == true` (with a generous timeout if desired, or release explicitly on `pause` / `stop` / `onDestroy`):

```kotlin
if (currentIsPlaying) {
    acquireWakeLock()
} else {
    releaseWakeLock()
}
```

### 4. Process Death & Activity Recreation
- `MainActivity` uses `android:configChanges="orientation|screenSize|keyboardHidden"` and `launchMode="singleTask"` to avoid unnecessary WebView teardowns.
- Save WebView state in `onSaveInstanceState` and rely on `localStorage` (`noappmusic_state_v1`) + IndexedDB (`noappmusic_index_v1`) on the web side to restore queue/settings after process death.

## Security Requirements
- Keep `MusicPlaybackService` strictly `android:exported="false"`.
- Always use `PendingIntent.FLAG_IMMUTABLE` on notification and media actions.
- Never run hidden background tasks unrelated to user-initiated media playback inside the `mediaPlayback` foreground service.

## Error Handling & Fallback Strategies
- Wrap `ContextCompat.startForegroundService(...)` in `try/catch` for `ForegroundServiceStartNotAllowedException` (Android 12+) when starting from restricted background states.
- Always guard `wakeLock?.release()` in `try/catch` and null the reference in `finally`.
- On `ACTION_STOP`, send `pause` to the JS player, call `stopForeground(STOP_FOREGROUND_REMOVE)`, release the wake lock, and call `stopSelf()`.

## Android API Compatibility (`minSdk 24` – `targetSdk 35`)
- **API 34+ (`UPSIDE_DOWN_CAKE`)**: `FOREGROUND_SERVICE_MEDIA_PLAYBACK` permission and matching `foregroundServiceType="mediaPlayback"` are strictly enforced.
- **API 33+ (`TIRAMISU`)**: Request `POST_NOTIFICATIONS` so the foreground playback notification is visible.
- **API 31+ (`S`)**: Starting a foreground service from the background throws `ForegroundServiceStartNotAllowedException` unless exempt (e.g., active media action).
- **API 29+ (`Q`)**: Pass `ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK` to `startForeground`.
- **API 24–28**: Use 2-arg `startForeground(id, notification)`.

## Performance & Memory Optimization
- Release `PARTIAL_WAKE_LOCK` immediately when playback pauses — never hold it indefinitely when idle.
- Stop visualizer canvas and `requestAnimationFrame` loops whenever `document.hidden` is true.
- Do not start `MusicPlaybackService` on cold launch until the user actually begins playback (reduces idle battery and startup overhead).

## Testing & Verification Checklist
- [ ] Pressing Home keeps audio playing with uninterrupted notification controls.
- [ ] Locking the screen for 5+ minutes keeps both local `MediaStore` and online Audius tracks playing cleanly.
- [ ] Switching to Recent Apps keeps playback active.
- [ ] Pausing audio releases the wake lock and lets the notification be dismissed.
- [ ] Rotating the screen does not interrupt playback or reload the page.
- [ ] Swiping away or stopping from notification cleanly halts playback with no orphan process or ANR.

## Official Android Documentation References
- [Foreground service types: mediaPlayback](https://developer.android.com/about/versions/14/changes/fgs-types-required#media)
- [Media3 MediaSessionService](https://developer.android.com/media/media3/session/background-playback)
- [Optimize for Doze and App Standby](https://developer.android.com/training/monitoring-device-state/doze-standby)
- [PowerManager.WakeLock](https://developer.android.com/reference/android/os/PowerManager.WakeLock)
