# NoAppMusic Android App (WebView Wrapper)

Lightweight native Android wrapper that loads **`https://noappmusic.online`** as a full-screen app with audio playback and multi-file music selection support.

## How to Build the APK

1. Open the `android-app/` folder in **Android Studio** (or install JDK 17 + Android SDK).
2. Let Gradle sync.
3. Build the APK:
   - **Android Studio:** `Build` → `Build Bundle(s) / APK(s)` → `Build APK(s)`
   - **CLI (with Gradle):** `gradle assembleDebug` (or `assembleRelease` with your signing keystore)
4. Copy the generated APK to:
   ```
   public/noappmusic.apk
   ```
5. Redeploy the Next.js frontend — mobile visitors will automatically get the **Download APK** button pointing to `/noappmusic.apk`.

## Notes
- The WebView appends `NoAppMusicApp/1.0` to its User-Agent so the **Download APK** banner is automatically hidden when opened inside the Android app.
- External links open in the system browser; `noappmusic.online` stays inside the app.
