---
name: noappmusic-native-bridge
description: >-
  Guidelines for secure, origin-restricted communication between the NoAppMusic
  website (public/engine/script.js) and Kotlin Android code (MainActivity.kt).
  Activate when adding, refactoring, or auditing JS-to-Kotlin bridge methods,
  WebViewCompat.addWebMessageListener migrations, callbacks, or payload schemas.
  Complements android-webview and android-security-hardened.
---

# NoAppMusic Native Bridge

Defines the contract and security model for Kotlin ↔ JavaScript communication between `android-app/` and `public/engine/script.js`.

> Complements installed skills: `android-webview`, `android-security-hardened`, and `android-privacy-compliance`.

## Activation Conditions
- Adding or modifying native methods exposed to JavaScript (`NoAppMusicNative` or `WebMessageListener`).
- Updating `window.__noAppMusicOn*` callbacks in `public/engine/script.js`.
- Migrating from `addJavascriptInterface` to `WebViewCompat.addWebMessageListener`.
- Reviewing payload validation, origin enforcement, or large-payload bottlenecks across the bridge.

## Core Architectural Rules
- **Prefer origin-restricted `WebViewCompat.addWebMessageListener`** with `WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)` feature detection.
  - Current repo note: `androidx.webkit:webkit` is not yet in `android-app/app/build.gradle.kts`. Add it only when migrating from `addJavascriptInterface`, and keep a guarded fallback for older WebView APKs that lack the feature flag.
- **Restrict native bridge access strictly to explicitly trusted HTTPS origins**:
  - `https://noappmusic.online`
  - `https://www.noappmusic.online`
- **Never transfer raw audio bytes (base64, ArrayBuffer, or full files) through the JS bridge.** Pass lightweight metadata + same-origin virtual URLs (`https://noappmusic.online/__native_media__/audio/<id>` and `/art/<albumId>`).
- Keep the existing `window.NoAppMusicNative` contract backward compatible while migrating so deployed web code never breaks.

## Project-Specific Implementation Guidelines

### 1. Preferred Origin-Restricted Listener Pattern (with `androidx.webkit:webkit`)
```kotlin
val trustedOrigins = setOf(
    "https://noappmusic.online",
    "https://www.noappmusic.online"
)

if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
    WebViewCompat.addWebMessageListener(
        webView,
        "NoAppMusicBridge",
        trustedOrigins
    ) { _, message, sourceOrigin, isMainFrame, replyProxy ->
        if (!isMainFrame || sourceOrigin.toString() !in trustedOrigins) return@addWebMessageListener
        val raw = message.data ?: return@addWebMessageListener
        // Parse JSON strictly with allowlisted action names
    }
}
```

### 2. Current Bridge Contract (`NoAppMusicNative` ↔ `public/engine/script.js`)
Keep method signatures explicit and strictly typed:
- JS → Kotlin:
  - `isNativeApp(): Boolean`
  - `hasAudioPermission(): Boolean`
  - `requestAudioPermission()`
  - `scanMediaStore()`
  - `updateNowPlaying(title, artist, album, coverUrl, isPlaying, positionSec, durationSec)`
  - `updatePlaybackPosition(isPlaying, positionSec, durationSec)`
- Kotlin → JS callbacks (always invoked on `mainHandler` with existence checks):
  - `window.__noAppMusicOnMediaStoreTracks(tracksArray)`
  - `window.__noAppMusicOnPermissionResult(grantedBoolean)`
  - `window.__noAppMusicOnMediaAction(action, seekSec)`

### 3. Safe Serialization for Kotlin → JS
- Always serialize structured data with `org.json.JSONObject` / `org.json.JSONArray` — never concatenate raw user strings (filenames, titles, artist names) into `evaluateJavascript`.
- Validate action strings against an explicit enum/allowlist (`play`, `pause`, `next`, `prev`, `seek`).
- Check `::webView.isInitialized` before calling `evaluateJavascript` from background executors or observers.

## Security Requirements
- Never register a bridge with wildcard origins (`"*"`) or HTTP origins.
- Verify `isMainFrame == true` so embedded third-party iframes (e.g., ads on `layout.tsx`) cannot invoke native methods.
- Reject negative IDs, non-finite numbers (`NaN`/`Infinity`), and unexpected URL schemes before acting on JS inputs.
- Never expose `ContentResolver` raw paths, arbitrary file read/write APIs, shell commands, or reflection helpers to JS.
- Avoid logging personal media metadata, filenames, or tokens in release builds.

## Error Handling & Fallback Strategies
- Always wrap JS calls to `window.NoAppMusicNative` in feature detection (`getNativeBridge()` in `public/engine/script.js`) and `try/catch` so the website works identically in desktop and mobile browsers.
- On Android devices with outdated System WebView lacking `WEB_MESSAGE_LISTENER`, gracefully fall back to the restricted `addJavascriptInterface` contract or web-only mode.
- Throttle frequent JS → Kotlin updates (e.g., `updatePlaybackPosition` at most ~1 Hz during playback).

## Android API Compatibility (`minSdk 24` – `targetSdk 35`)
- `WebViewCompat.addWebMessageListener` works down to API 24 provided the user's Android System WebView supports `WEB_MESSAGE_LISTENER` — always gate with `WebViewFeature.isFeatureSupported`.
- `@JavascriptInterface` requires API 17+ (always safe on `minSdk 24`).

## Performance & Memory Optimization
- Batch `MediaStore` results into a single JSON array payload rather than calling `evaluateJavascript` once per song.
- For very large libraries (10,000+ songs), consider chunking JSON batches (e.g., 500 tracks per batch) to prevent main-thread jank and V8 parse spikes.
- Do not pass large `data:` base64 album art strings repeatedly across `updatePlaybackPosition`; send `coverUrl` only in `updateNowPlaying` when the track changes.

## Testing & Verification Checklist
- [ ] Calling bridge methods from a non-trusted origin or iframe is blocked.
- [ ] Song titles containing quotes (`'`, `"`), backslashes (`\`), Unicode, or newlines serialize safely without breaking `evaluateJavascript`.
- [ ] Website runs with zero console errors when `window.NoAppMusicNative` is undefined.
- [ ] No raw audio bytes or base64 audio payloads cross the bridge.
- [ ] Background thread callbacks never crash after `Activity.onDestroy()`.

## Official Android Documentation References
- [WebViewCompat.addWebMessageListener](https://developer.android.com/reference/androidx/webkit/WebViewCompat#addWebMessageListener)
- [WebViewFeature](https://developer.android.com/reference/androidx/webkit/WebViewFeature)
- [Insecure WebView native bridges](https://developer.android.com/privacy-and-security/risks/insecure-webview-native-bridges)
- [Binding JavaScript code to Android code](https://developer.android.com/develop/ui/views/layout/webapps/webview#BindingJavaScript)
