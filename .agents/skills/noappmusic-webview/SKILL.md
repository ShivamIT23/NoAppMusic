---
name: noappmusic-webview
description: >-
  Project-specific guidelines for configuring, securing, and maintaining the
  lightweight Kotlin Android WebView wrapper for NoAppMusic
  (https://noappmusic.online and https://www.noappmusic.online). Activate when
  editing MainActivity.kt WebView settings, navigation allowlists, SSL handling,
  safe-area/display-cutout insets, file chooser intents, or User-Agent version
  injection. Complements the installed android-webview skill.
---

# NoAppMusic Android WebView

Project-specific wrapper architecture for `android-app/` (Kotlin `2.0.21`, AGP `8.7.3`, `minSdk 24`, `targetSdk 35`, `compileSdk 35`).

> Complements installed skills: `android-webview`, `android-security-hardened`, `android-api-compatibility`, and `android-process-lifecycle`. Follow those for generic WebView hardening and lifecycle fundamentals; apply the rules below for NoAppMusic.

## Activation Conditions
- Modifying `WebView` initialization, `WebSettings`, `WebViewClient`, or `WebChromeClient` in `android-app/app/src/main/java/online/noappmusic/app/MainActivity.kt`.
- Changing URL navigation allowlists, external link routing, or custom `/__native_media__/` request interception.
- Adjusting edge-to-edge, status bar, camera cutout/notch, or navigation bar padding (`targetSdk 35`).
- Updating `NoAppMusicApp/<version>` User-Agent tagging consumed by `src/components/ExtensionControls.tsx`.

## Core Architectural Rules
- **Preserve the existing website UI.** Never rewrite screens in Jetpack Compose or native layouts.
- Keep `android-app` minimal: `AppCompatActivity` + `FrameLayout` + single `WebView` instance. Do not add navigation frameworks or heavy UI libraries.
- Maintain `android:usesCleartextTraffic="false"` and `WebSettings.MIXED_CONTENT_NEVER_ALLOW`.
- Handle Android Back button via `OnBackPressedDispatcher`: call `webView.goBack()` if possible, otherwise `moveTaskToBack(true)` so audio playback is not killed.
- Keep `window.statusBarColor` / cutout wrapper background synced to `#0c0c0c` (dark shell) with `isAppearanceLightStatusBars = false` and `isAppearanceLightNavigationBars = false`.

## Project-Specific Implementation Guidelines

### 1. Trusted Origin Allowlist
Only keep navigation inside the WebView for HTTPS requests targeting exact trusted hosts:
- `noappmusic.online`
- `www.noappmusic.online`
- Subdomains explicitly ending in `.noappmusic.online` (verify `uri.scheme == "https"`).

All other URLs (Audius links, GitHub, OpnixLabs credits, payment checkouts) must open via `Intent(Intent.ACTION_VIEW, uri)`.

### 2. Display Cutout & Edge-to-Edge Insets (`targetSdk 35`)
Android 15 enforces edge-to-edge by default. Wrap the `WebView` in a `#0c0c0c` `FrameLayout` and consume system bar + display cutout insets natively so CSS `env(safe-area-inset-*)` does not double-pad:

```kotlin
ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, windowInsets ->
    val insets = windowInsets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
    )
    view.setPadding(insets.left, insets.top, insets.right, insets.bottom)
    WindowInsetsCompat.CONSUMED
}
```

### 3. Dynamic User-Agent Version Tag
Append `NoAppMusicApp/<versionName>` from `packageManager.getPackageInfo(...)` (never hardcode `1.0`). The website reads `/NoAppMusicApp\/([\d.]+)/i` in `src/components/ExtensionControls.tsx` to hide the install modal when up to date or show **Update APK** when `public/apk-version.json` is newer.

### 4. File Chooser Integration
`WebChromeClient.onShowFileChooser` handles `<input type="file" id="localFileInput" accept="audio/*" multiple>`:
- Always cancel any stale `filePathCallback?.onReceiveValue(null)` before storing a new one.
- Support both `data.clipData` (multi-select) and `data.data` (single select).
- Wrap `fileChooserLauncher.launch(...)` in `try/catch` and clear the callback on failure so future picker taps never freeze.

### 5. WebView Configuration Baseline
- Enable `javaScriptEnabled`, `domStorageEnabled`, and `mediaPlaybackRequiresUserGesture = false`.
- Avoid deprecated `settings.databaseEnabled` when cleaning up code; IndexedDB works automatically in modern WebView.
- Keep `allowFileAccess = true` only if required; prefer `shouldInterceptRequest` + `ContentResolver` URIs over raw `file://` paths.

## Security Requirements
- **Never override `onReceivedSslError` to call `handler.proceed()`.** Fail closed and let the system reject invalid certificates.
- Never disable Safe Browsing (`setSafeBrowsingEnabled(false)`).
- Never allow cleartext HTTP or mixed content.
- Validate `request.url.scheme == "https"` and exact host matching before treating any request as first-party.
- Export only the launcher `MainActivity`; keep services (`MusicPlaybackService`) `android:exported="false"`.

## Error Handling & Fallback Strategies
- Guard `startActivity(Intent(Intent.ACTION_VIEW, uri))` with `ActivityNotFoundException` handling if no browser app is available.
- On `onRenderProcessGone` (API 26+), destroy the dead WebView safely and recreate or prompt recovery instead of crashing the process.
- On network loss during initial load, rely on the website Service Worker (`public/sw.js`) and `WebSettings.LOAD_DEFAULT` caching; provide a clean reload option instead of leaving a blank white screen.

## Android API Compatibility (`minSdk 24` – `targetSdk 35`)
- **API 33+ (`TIRAMISU`)**: Use `PackageManager.PackageInfoFlags.of(0)` for `getPackageInfo`.
- **API 26+ (`O`)**: `onRenderProcessGone` and `safeBrowsingEnabled` are available.
- **API 24–25**: Guard API 26+ calls with `Build.VERSION.SDK_INT` checks.
- **API 35**: Edge-to-edge is mandatory; `WindowInsetsCompat.Type.displayCutout()` + `systemBars()` must be applied.

## Performance & Memory Optimization
- Reuse a single `WebView` instance across orientation changes (`android:configChanges="orientation|screenSize|keyboardHidden"`).
- Call `webView.saveState(outState)` / `webView.restoreState(outState)` to avoid redundant page reloads.
- In `onDestroy()`, clear `filePathCallback`, remove JS listeners/observers, and call `webView.destroy()`.
- Avoid allocating per-request buffers or decoding full images on the UI thread in `shouldInterceptRequest`.

## Testing & Verification Checklist
- [ ] Opens `https://noappmusic.online` cleanly with dark `#0c0c0c` background and zero white flash.
- [ ] External links (Audius, GitHub, OpnixLabs) open outside the WebView.
- [ ] Top header, buttons, and bottom player bar clear camera punch-holes, notches, status bar, and gesture navigation bar in portrait and landscape.
- [ ] Back button navigates WebView history first; on root page moves task to background without killing playback.
- [ ] Multi-file audio chooser works repeatedly (including cancelling the picker).
- [ ] User-Agent contains `NoAppMusicApp/<versionName>` matching `android-app/app/build.gradle.kts`.
- [ ] Invalid SSL certificates are strictly rejected.

## Official Android Documentation References
- [Build web apps in WebView](https://developer.android.com/develop/ui/views/layout/webapps/webview)
- [WebView security best practices](https://developer.android.com/privacy-and-security/risks/insecure-webview-native-bridges)
- [Display content edge-to-edge](https://developer.android.com/develop/ui/views/layout/edge-to-edge)
- [Support display cutouts](https://developer.android.com/develop/ui/views/layout/display-cutout)
