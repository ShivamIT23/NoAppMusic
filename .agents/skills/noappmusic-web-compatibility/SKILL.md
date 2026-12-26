---
name: noappmusic-web-compatibility
description: >-
  Guidelines ensuring the NoAppMusic website (Next.js + public/engine/*.js)
  continues to work identically across desktop browsers, mobile Chrome/Safari,
  PWAs, and the Android APK WebView without breaking non-Android users.
  Activate when adding native feature hooks, modifying responsive/safe-area CSS,
  updating APK install/update prompts, or editing Next.js layout/components.
---

# NoAppMusic Web Compatibility

Protects cross-platform parity so Android APK enhancements never regress desktop browsers, mobile browsers, or PWAs.

> Complements installed skills: `android-webview` and `android-api-compatibility`.

## Activation Conditions
- Editing `src/app/layout.tsx`, `src/components/NoAppMusicClient.tsx`, `src/components/ExtensionControls.tsx`, or `src/styles/*.css`.
- Adding calls to `window.NoAppMusicNative` or `window.__noAppMusicOn*` in `public/engine/script.js`.
- Changing mobile safe-area CSS (`env(safe-area-inset-*)`, `100dvh`), responsive breakpoints, or APK download/update links.

## Core Architectural Rules
- **Preserve full browser functionality outside Android.** Every native Android integration must be strictly feature-detected and degrade cleanly to standard web APIs.
- **Never hard-fail when `window.NoAppMusicNative` is missing.**
- **Never assume a mobile browser can detect whether a sideloaded APK is installed.** Only the APK's own User-Agent (`NoAppMusicApp/<version>`) reliably identifies in-app sessions.
- Keep Next.js SSR safe: guard all `window`, `navigator`, and `localStorage` access inside `useEffect` or after `mounted === true` to prevent React hydration mismatches.

## Project-Specific Implementation Guidelines

### 1. Feature Detection Pattern
Always access the Android bridge through the guarded helper in `public/engine/script.js`:
```javascript
function getNativeBridge() {
  try {
    const b = window.NoAppMusicNative;
    if (b && typeof b.isNativeApp === 'function' && b.isNativeApp()) return b;
  } catch (e) {}
  return null;
}
```
Outside the APK:
- Local scanning uses `showDirectoryPicker()` (where supported), `<input type="file" webkitdirectory>`, and `<input type="file" multiple>` via `public/engine/scanner.js`.
- Media controls use the standard browser `navigator.mediaSession` API.
- Background audio keeps working via `keepAliveEl` in `public/engine/audio.js`.

### 2. Safe-Area & Viewport Compatibility
- `src/app/layout.tsx` exports `viewportFit: 'cover'`.
- `src/styles/style.css` applies `padding-top/left/right: env(safe-area-inset-*, 0px)` and `height: 100vh; height: 100dvh;` on `.app-shell`.
- `src/styles/footer.css` applies `env(safe-area-inset-bottom, 0px)` on `.player-bar`.
- Inside the Android APK, `MainActivity.kt` consumes window insets natively (`WindowInsetsCompat.CONSUMED`) so `env(safe-area-inset-*)` evaluates to `0px` with zero double-padding.
- In desktop browsers, `env(safe-area-inset-*)` also evaluates to `0px` cleanly.

### 3. APK Download & Update Surfaces
- Footer link in `src/components/NoAppMusicClient.tsx` provides direct `/noappmusic.apk` download on all platforms.
- Floating prompt in `src/components/ExtensionControls.tsx`:
  - Desktop (`!isMobile`): shows browser extension prompt (never APK prompt).
  - Mobile browser (`isMobile && !isInsideAndroidApp`): shows **Install** prompt.
  - Android APK (`isInsideAndroidApp`): hidden when up to date; shows **Update APK** only when `installedApkVersion < latestApkVersion` from `/apk-version.json`.

### 4. Browser Quirks to Preserve
- Keep `playsinline` / `webkit-playsinline` on `<audio>` elements for iOS Safari.
- Keep `fallbackAudioEl` (no `crossOrigin` attribute) for Audius CDN tracks that omit CORS headers.
- Keep `public/manifest.webmanifest` and `public/sw.js` intact for PWA installation.

## Security Requirements
- Never expose native-only internal URLs (`/__native_media__/`) to non-APK browser sessions or share them in exported playlists/cloud backups.
- Escape all dynamic metadata with `esc(...)` before interpolating into HTML strings in `public/engine/script.js`.
- Keep external links using `target="_blank" rel="noopener noreferrer"`.

## Error Handling & Fallback Strategies
- Verify React components render cleanly during SSR with `typeof window === 'undefined'`.
- If `fetch('/apk-version.json')` fails (offline, 404, blocked), treat `latestApkVersion` as `null` and keep the APK prompt hidden inside the app.
- Avoid `100dvh`-only rules; always include `100vh` fallback immediately above for older WebViews/browsers.

## Android & Browser Compatibility Matrix
| Environment | Local Music Discovery | Media Controls | Safe-Area Insets |
| :--- | :--- | :--- | :--- |
| **Android APK (API 24–35)** | Native `MediaStore` + SAF fallback | Native `MediaSession` + `MediaStyle` | Native `WindowInsetsCompat` (`CONSUMED`) |
| **Android Chrome / PWA** | `showDirectoryPicker` / file input + IndexedDB | `navigator.mediaSession` | CSS `env(safe-area-inset-*)` |
| **iOS Safari / PWA** | File input + IndexedDB | `navigator.mediaSession` + silent WAV keep-alive | CSS `env(safe-area-inset-*)` |
| **Desktop Browsers** | `showDirectoryPicker` / drag-drop + local server | `navigator.mediaSession` + extension | `0px` (no visual change) |

## Performance & Memory Optimization
- Keep `public/engine/*.js` dependency-free vanilla JS (no runtime bundler bloat).
- Defer `ExtensionControls` checks until after mount so initial paint stays instant.
- Ensure CSS changes for mobile safe-areas do not trigger layout shifts on desktop.

## Testing & Verification Checklist
- [ ] `npx tsc --noEmit` and `node --check public/engine/*.js` pass with zero errors.
- [ ] Desktop browser shows zero console errors and keeps the extension prompt / footer APK link working.
- [ ] Mobile browser shows the Install APK prompt and clears iOS notch / Dynamic Island cleanly.
- [ ] Android APK hides Install prompt when up to date, shows Update prompt when `apk-version.json` is newer, and has no double top/bottom padding.
- [ ] Exporting playlists does not crash or leak unusable `/__native_media__/` paths silently.

## Official Android Documentation References
- [Responsive design & WebView](https://developer.android.com/develop/ui/views/layout/webapps/targeting)
- [Support display cutouts](https://developer.android.com/develop/ui/views/layout/display-cutout)
- [WebView User-Agent & feature detection](https://developer.android.com/develop/ui/views/layout/webapps/webview)
