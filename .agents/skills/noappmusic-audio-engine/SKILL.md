---
name: noappmusic-audio-engine
description: >-
  Guidelines for maintaining and evolving NoAppMusic's dual-mode audio playback
  architecture (Web Audio API engine in public/engine/audio.js vs optional
  native Media3 ExoPlayer in android-app/). Activate when changing playback
  routing, source selection (local, MediaStore, Audius, offline synth), seeking,
  playback speed, or ensuring a single authoritative audio output. Complements
  android-media3-exoplayer.
---

# NoAppMusic Audio Engine

Governs playback routing across `public/engine/audio.js` (`SpotifyAudioEngine`) and optional native Android playback (`Media3 ExoPlayer`).

> Complements installed skills: `android-media3-exoplayer` and `android-background-execution`.

## Activation Conditions
- Modifying `public/engine/audio.js` (`SpotifyAudioEngine`, `load`, `play`, `pause`, `seek`, `setPlaybackRate`).
- Adding or refactoring native playback via `Media3 ExoPlayer` inside `android-app/`.
- Debugging playback stuttering, CORS stream errors, seeking failures, or overlapping audio outputs.
- Changing how local, `MediaStore`, Audius online, or offline synth tracks are played.

## Core Architectural Rules
- **Maintain one authoritative playback engine per active track.** Never allow WebView `<audio>` / Web Audio and a native `ExoPlayer` instance to play simultaneously.
- **Do not break equalizer, volume boost, or visualizer features** when switching or introducing a native audio engine. Audit `noappmusic-audio-effects` before routing playback away from Web Audio.
- Keep `SpotifyAudioEngine` fully intact for desktop and mobile browsers outside the Android APK.
- Avoid introducing `Media3 ExoPlayer` unless native background playback, gapless playback, or decoding formats unsupported by WebView (e.g., WMA/ALAC/FLAC edge cases) justify the APK size increase.

## Project-Specific Implementation Guidelines

### 1. Current Web Audio Engine (`public/engine/audio.js`)
Three `sourceKind` values share one controller API:
- `local`: Browser `File`/Object URLs or APK `https://noappmusic.online/__native_media__/audio/<id>` streams.
- `online`: Audius streams (`audioEl` with `crossOrigin = 'anonymous'`, falling back to CORS-free `fallbackAudioEl` when a CDN omits CORS headers).
- `synth`: Offline procedural Web Audio synthesizer (drums, bass, pad, lead) using `keepAliveEl` silent 1s WAV in browsers.

Signal graph: `musicBus → EQ[0..4] (BiquadFilter) → compressor (normalize) → masterGain (volume × boost 1–3×) → safety limiter → analyser (FFT 256) → destination`.

### 2. Native Stream Serving (`MainActivity.kt`)
When playing `MediaStore` tracks inside the WebView, serve audio via `shouldInterceptRequest` on `https://noappmusic.online/__native_media__/audio/<id>`:
- Return exact MIME type from `contentResolver.getType(contentUri)`.
- Support `Range: bytes=start-end` with `206 Partial Content`, `Content-Range`, `Accept-Ranges: bytes`, and `Content-Length` so `<audio>` seeking is instant.
- Include `Access-Control-Allow-Origin: https://noappmusic.online` so Web Audio `createMediaElementSource` and `AnalyserNode` stay untainted.

### 3. Single-Engine Ownership Protocol (if adding ExoPlayer)
```kotlin
sealed interface ActiveAudioOwner {
    data object WebView : ActiveAudioOwner
    data object NativeExoPlayer : ActiveAudioOwner
}
```
Before starting playback on one owner, explicitly call `pause()` on the other owner and broadcast updated state through the state-sync channel.

### 4. Playback Controls Parity
Any engine change must preserve:
- Play / Pause / Next / Previous / Seek
- Queue order, Shuffle, Repeat (`off`, `all`, `one`)
- Playback speed (`0.5x` – `2.0x`)
- Sleep timer fade/stop behavior
- Error recovery (skipping corrupt/deleted tracks gracefully with a user-facing toast)

## Security Requirements
- Validate `mediaId` as a positive `Long` before appending to `MediaStore.Audio.Media.EXTERNAL_CONTENT_URI`.
- Check `hasAudioPermission()` before opening any `ContentResolver` stream; return `403 Forbidden` if revoked.
- Never load arbitrary `file://` URLs supplied by JavaScript.
- Keep online Audius requests strictly HTTPS.

## Error Handling & Fallback Strategies
- If `audioEl` fires `error` on an `online` Audius stream (CORS rejection), automatically switch to `fallbackAudioEl` preserving `currentTime`.
- If a `MediaStore` track returns `404` (file deleted externally), trigger `onError` and notify JS to refresh the library index.
- Guard `seek` clamping to `[0, duration]` and ignore `NaN`/`Infinity` durations.
- Resume suspended `AudioContext` on user gesture (`ensureContext()` / `resumeIfInterrupted()`).

## Android API Compatibility (`minSdk 24` – `targetSdk 35`)
- WebView `WebResourceResponse` 6-arg constructor (with status code `206` and headers) is available on API 21+ (safe on `minSdk 24`).
- `Media3 ExoPlayer` supports API 21+ and integrates with `MediaSessionService` on API 24–35.
- On Android 9+, audio codecs like MP3, M4A/AAC, OGG, Opus, WAV, and FLAC are natively supported.

## Performance & Memory Optimization
- Never read an entire audio file into a `ByteArray` in Kotlin; stream through `ContentResolver.openInputStream` wrapped in `BoundedInputStream`.
- Revoke unused `blob:` URLs via `ObjectUrlLRU` (`scanner.js`) on the web side.
- Stop `requestAnimationFrame` loops immediately when paused or hidden (`stopProgressLoop()`), relying on lightweight `500ms` interval only for synth clock ticks while hidden.
- Keep `AudioBuffer` allocations shared (single `noiseBuffer` and impulse buffer).

## Testing & Verification Checklist
- [ ] Local `MediaStore` track plays, seeks accurately to middle/end, and reports accurate duration.
- [ ] Audius online track plays even if the CDN omits CORS headers (`fallbackAudioEl`).
- [ ] Offline synth tracks play smoothly with zero network connectivity.
- [ ] Switching rapidly between tracks never produces overlapping audio.
- [ ] Playback speed (`0.5x`–`2.0x`) applies to both local and online tracks without pitch-crash errors.
- [ ] Revoking audio permission fails safely with `403` and no native crash.

## Official Android Documentation References
- [Media3 ExoPlayer overview](https://developer.android.com/media/media3/exoplayer)
- [Supported media formats](https://developer.android.com/media/platform/supported-formats)
- [WebResourceResponse](https://developer.android.com/reference/android/webkit/WebResourceResponse)
- [ContentResolver](https://developer.android.com/reference/android/content/ContentResolver)
